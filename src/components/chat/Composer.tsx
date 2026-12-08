"use client";

import { useContext, useEffect, useMemo, useRef, useState, type ClipboardEvent } from "react";
import { ALLOWED_FILES, COPY, isVideoMime, MAX_FILE_BYTES, MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS } from "@/lib/constants";
import { extractUrls, insideOpenFence } from "@/lib/commands";
import { backend } from "@/lib/backend";
import { activeMention } from "@/lib/mentions";
import type { Attachment, Message, Profile } from "@/lib/types";
import { CloseIcon, FileIcon, PaperclipIcon } from "../Icons";
import { Avatar, FlipButton } from "../ui";
import { BoardContext } from "./BoardContext";
import { FormatBar, FormatToggle, type FormatAction } from "./FormatBar";
import { applyEdit, continueListEdit, lineEdit, linkEdit, wrapEdit, type Edit } from "@/lib/format";

const FEEDBACK_HINTS = [{ cmd: "/feedback https://...", desc: "post a card for stars + notes" }];

const NOTE_HINT = { cmd: "/note", desc: "private note to your admin dashboard" };
const HINTS = [
  { cmd: "/ship https://...", desc: "shipped card, with a featured image" },
  { cmd: "/prompt", desc: "prompt card, joins the library after a safety check" },
  { cmd: '/poll "Q" "A" "B"', desc: "dip-switch poll" },
  { cmd: "/sprint 25", desc: "shared focus timer" },
  { cmd: "```", desc: "code block with syntax colors" },
];

export function Composer({
  disabled,
  replyTo,
  replyAuthor,
  onCancelReply,
  onSend,
  onUpload,
  onTyping,
  mode = "chat",
  isAdmin = false,
  prefill,
  readOnlyNote,
}: {
  disabled?: boolean;
  replyTo: Message | null;
  replyAuthor: Profile | undefined;
  onCancelReply: () => void;
  onSend: (text: string, attachment: Attachment | null) => Promise<boolean>;
  onUpload: (file: File) => Promise<Attachment | null>;
  onTyping: () => void;
  /** "feedback" rooms only take /feedback cards: no attachments, card-only hint */
  mode?: "chat" | "feedback" | "announce";
  /** admins also get /note */
  isAdmin?: boolean;
  /** when set, show this note instead of the message box (e.g. #announcements for non-admins) */
  readOnlyNote?: string | null;
  /** drop starter text into the box (a new nonce re-applies it) */
  prefill?: { text: string; nonce: number } | null;
}) {
  const [text, setText] = useState("");
  useEffect(() => {
    if (!prefill) return;
    setText(prefill.text);
    requestAnimationFrame(() => {
      const el = ta.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill?.nonce]);
  const [att, setAtt] = useState<Attachment | null>(null);
  const [uploading, setUploading] = useState<false | "file" | "video">(false);
  // videos only show up in the picker once the server can scan them
  const [videoOn, setVideoOn] = useState(false);
  useEffect(() => {
    let live = true;
    backend
      .videoUploadsEnabled()
      .then((on) => live && setVideoOn(on))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const [drag, setDrag] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  /* ---------- formatting ---------- */
  const [fmtOpen, setFmtOpen] = useState(false);
  /** Applies an edit through the browser's own insert so Ctrl+Z still undoes it, falling back to setting the text. */
  const runEdit = (make: (value: string, start: number, end: number) => Edit | null) => {
    const el = ta.current;
    if (!el || disabled) return false;
    const before = el.value;
    const ed = make(before, el.selectionStart ?? before.length, el.selectionEnd ?? before.length);
    if (!ed) return false;
    const want = applyEdit(before, ed);
    el.focus();
    el.setSelectionRange(ed.from, ed.to);
    let ok = false;
    try {
      ok = ed.insert ? document.execCommand("insertText", false, ed.insert) : document.execCommand("delete");
    } catch {}
    if (!ok || el.value !== want) {
      el.value = want;
      setText(want);
    }
    el.setSelectionRange(ed.selStart, ed.selEnd);
    setCaret(ed.selEnd);
    return true;
  };
  const format = (a: FormatAction) =>
    runEdit((v, st, en) =>
      a === "link" ? linkEdit(v, st, en) : a === "bullet" || a === "number" || a === "quote" ? lineEdit(v, st, en, a) : wrapEdit(v, st, en, a),
    );

  /* ---------- @mention picker ---------- */
  const board = useContext(BoardContext);
  const [caret, setCaret] = useState(0);
  const [pickIdx, setPickIdx] = useState(0);
  // Escape closes the picker for the tag being typed, until the caret moves to a different one
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);
  const mention = mode === "feedback" ? null : activeMention(text, caret);
  const people = useMemo(() => {
    if (!mention || !board) return [];
    const q = mention.query.toLowerCase();
    const here = (id: string) => board.presence.get(id)?.room_id === board.roomId;
    return [...board.profiles.values()]
      .filter((p) => p.handle && p.id !== board.me.id && !p.banned_at)
      .map((p) => {
        const h = p.handle!.toLowerCase();
        return { p, rank: h.startsWith(q) ? 0 : h.includes(q) ? 1 : 2 };
      })
      .filter((x) => x.rank < 2)
      .sort(
        (a, b) =>
          a.rank - b.rank ||
          Number(here(b.p.id)) - Number(here(a.p.id)) ||
          Number(board.presence.has(b.p.id)) - Number(board.presence.has(a.p.id)) ||
          a.p.handle!.localeCompare(b.p.handle!),
      )
      .slice(0, 6)
      .map((x) => ({ ...x.p, here: here(x.p.id), online: board.presence.has(x.p.id) }));
  }, [mention?.query, board]); // eslint-disable-line react-hooks/exhaustive-deps
  const picking = Boolean(mention && people.length && dismissedAt !== mention.start);
  useEffect(() => setPickIdx(0), [mention?.query]);

  const pickMention = (handle: string) => {
    if (!mention) return;
    const insert = `@${handle} `;
    const next = text.slice(0, mention.start) + insert + text.slice(caret).replace(/^\S*\s?/, "");
    const at = mention.start + insert.length;
    setText(next);
    setCaret(at);
    requestAnimationFrame(() => {
      ta.current?.focus();
      ta.current?.setSelectionRange(at, at);
    });
  };

  useEffect(() => {
    if (replyTo) ta.current?.focus();
  }, [replyTo]);

  // auto-grow
  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = Math.min(insideOpenFence(el.value) ? 280 : 160, el.scrollHeight) + "px";
  }, [text]);

  const pick = async (f: File) => {
    setUploading(isVideoMime(f.type) ? "video" : "file");
    const a = await onUpload(f);
    setUploading(false);
    if (a) setAtt(a);
  };

  /**
   * Ctrl+V / Cmd+V with an image on the clipboard (a screenshot, right-click >
   * Copy image) attaches it like the Attach button would. If there's real text
   * on the clipboard too (copying spreadsheet cells hands over both), the text
   * wins and pastes as normal. A lone link doesn't count as text: some browsers
   * put the image's address next to the picture when you copy it.
   */
  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (mode === "feedback" || disabled || uploading) return;
    const cb = e.clipboardData;
    const plain = cb.getData("text/plain").trim();
    if (plain && !/^https?:\/\/\S+$/.test(plain)) return;
    const img = [...cb.files].find((f) => f.type.startsWith("image/"));
    if (!img) return;
    e.preventDefault();
    // clipboard images all arrive as "image.png", so give it a name worth reading
    const stamp = new Date().toISOString().slice(0, 19).replace("T", " ").replace(/:/g, ".");
    const ext = ALLOWED_FILES[img.type] || img.name.split(".").pop() || "png";
    void pick(new File([img], `pasted image ${stamp}.${ext}`, { type: img.type }));
  };

  /* ---------- /ship: Enter opens "add a featured image" before it posts ---------- */
  const isShip = mode !== "feedback" && /^\/ship(\s|$)/i.test(text.trim());
  const [shipStep, setShipStep] = useState(false);
  const [share, setShare] = useState<{ state: "grabbing" | "got" | "none" | "failed"; domain: string | null }>({ state: "none", domain: null });
  const shipRun = useRef(0);
  useEffect(() => {
    if (!isShip && shipStep) setShipStep(false);
  }, [isShip, shipStep]);
  const closeShip = () => {
    shipRun.current++;
    setShipStep(false);
  };

  /** Open the image step and, if the link has a social share image, grab a scanned copy of it. */
  const openShip = async () => {
    setShipStep(true);
    const run = ++shipRun.current;
    const url = extractUrls(text)[0];
    let domain: string | null = null;
    try {
      domain = url ? new URL(url).hostname.replace(/^www\./, "") : null;
    } catch {}
    if (!url) return setShare({ state: "none", domain: null });
    setShare({ state: "grabbing", domain });
    try {
      const p = await backend.getLinkPreview(url);
      if (run !== shipRun.current) return;
      if (!p?.image) return setShare({ state: "none", domain });
      const a = await backend.importShareImage(p.image);
      if (run !== shipRun.current) return;
      setAtt((mine) => mine ?? a); // never replace one they picked while this ran
      setShare({ state: "got", domain });
    } catch {
      if (run === shipRun.current) setShare({ state: "failed", domain });
    }
  };

  const busy = Boolean(uploading) || (shipStep && share.state === "grabbing");
  const send = async (withAtt: Attachment | null) => {
    if (disabled || busy) return;
    if (!text.trim() && !withAtt) return;
    const ok = await onSend(text, withAtt);
    if (ok) {
      setText("");
      setCaret(0);
      setDismissedAt(null);
      setAtt(null);
      closeShip();
    }
  };
  const submit = async () => {
    if (disabled || busy) return;
    if (isShip && !shipStep && !att) return void openShip();
    await send(att);
  };

  const showHints = !picking && text.startsWith("/") && !text.includes(" ");
  const prefix = text.split(" ")[0];
  const feedbackMode = mode === "feedback";
  const hints = feedbackMode
    ? FEEDBACK_HINTS.filter((h) => h.cmd.startsWith(prefix))
    : (isAdmin ? [...HINTS, NOTE_HINT] : HINTS).filter((h) => h.cmd.startsWith(prefix) || (prefix === "/" && h.cmd === "```"));

  if (readOnlyNote) {
    return (
      <div className="composer-readonly" role="note">
        <span aria-hidden="true">
          <MegaphoneDot />
        </span>
        {readOnlyNote}
      </div>
    );
  }

  return (
    <div
      className="relative px-3 pb-3 sm:px-4 sm:pb-4"
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        const f = e.dataTransfer.files?.[0];
        if (f) void pick(f);
      }}
    >
      {picking && (
        <div className="panel absolute bottom-full left-4 right-4 mb-1 overflow-hidden p-1 sm:right-auto sm:w-[300px]" role="listbox" id="mention-picker" aria-label="Tag someone">
          {people.map((p, i) => (
            <button
              key={p.id}
              id={`mention-opt-${i}`}
              type="button"
              role="option"
              aria-selected={i === pickIdx}
              data-active={i === pickIdx ? "true" : undefined}
              className="mention-pick"
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setPickIdx(i)}
              onClick={() => pickMention(p.handle!)}
            >
              <Avatar profile={p} size={20} />
              <span className="flex-1 truncate text-[13px] font-medium">{p.handle}</span>
              <span className="mono text-[10.5px] text-ink-3">{p.here ? "in here" : p.online ? "online" : ""}</span>
            </button>
          ))}
        </div>
      )}
      {showHints && hints.length > 0 && (
        <div className="panel absolute bottom-full left-4 right-4 mb-1 overflow-hidden p-1 sm:right-auto sm:w-[320px]">
          {hints.map((h) => (
            <button
              key={h.cmd}
              type="button"
              className="flex w-full items-baseline justify-between gap-3 rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
              onClick={() => {
                setText(h.cmd === "```" ? "```\n" : h.cmd.split(" ")[0] + " ");
                ta.current?.focus();
              }}
            >
              <span className="mono text-[12px]">{h.cmd}</span>
              <span className="text-[11.5px] text-ink-3">{h.desc}</span>
            </button>
          ))}
        </div>
      )}

      <div
        className="panel overflow-hidden transition-colors"
        style={drag ? { borderColor: "var(--ink-2)", background: "var(--surface-2)" } : undefined}
      >
        {replyTo && (
          <div className="flex items-center gap-2 border-b px-3 py-1.5 text-[12px] text-ink-3" style={{ borderColor: "var(--line)" }}>
            <span className="mono">↳</span>
            <span className="truncate">
              <span className="font-medium text-ink-2">{replyAuthor?.handle}</span> {replyTo.body || "attachment"}
            </span>
            <button className="icon-btn ml-auto h-6 w-6" onClick={onCancelReply} aria-label="Cancel reply">
              <CloseIcon size={12} />
            </button>
          </div>
        )}
        {shipStep && (
          <div className="ship-step" role="group" aria-label="Featured image for your ship card">
            <div className="ship-step-media">
              {uploading || share.state === "grabbing" ? (
                <span className="ship-step-empty mono">{uploading ? "scanning..." : "grabbing..."}</span>
              ) : att && att.mime.startsWith("image/") ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={att.url} alt="" />
                  <button type="button" className="ship-step-x" onClick={() => setAtt(null)} aria-label="Remove image">
                    <CloseIcon size={11} />
                  </button>
                </>
              ) : (
                <button type="button" className="ship-step-empty" onClick={() => fileRef.current?.click()}>
                  <span className="text-[20px] leading-none">+</span>
                  <span className="mono text-[10px]">add image</span>
                </button>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-semibold">Add a featured image to go with this</div>
              <div className="mt-0.5 text-[12px] leading-snug text-ink-3">
                {uploading
                  ? "Scanning your image..."
                  : share.state === "grabbing"
                    ? `Grabbing the share image from ${share.domain}...`
                    : att && share.state === "got" && att.name.startsWith("share-image-")
                      ? `Using ${share.domain}'s share image. Swap in your own if you like.`
                      : att
                        ? "Looking sharp. Hit Enter or Ship it."
                        : share.state === "failed"
                          ? "Couldn't grab that site's share image. Drop, paste or pick your own."
                          : "It goes on your ship card. Drop one here, paste it, or pick a file."}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <FlipButton size="sm" variant="ghost" label={att ? "Swap image" : "Choose image"} hoverLabel="Pick a file" onClick={() => fileRef.current?.click()} disabled={busy} />
                {!att && (
                  <FlipButton size="sm" variant="ghost" label="Ship without image" hoverLabel="Text only" onClick={() => void send(null)} disabled={busy} />
                )}
                <button type="button" className="text-link mono ml-1 text-[10.5px]" onClick={closeShip}>
                  back
                </button>
              </div>
            </div>
          </div>
        )}
        {(att || uploading) && !shipStep && (
          <div className="flex items-center gap-2 border-b px-3 py-1.5" style={{ borderColor: "var(--line)" }}>
            {uploading ? (
              <span className="mono text-[11px] text-ink-3" role="status">
                {uploading === "video" ? "uploading + scanning video... this can take up to a minute" : "scanning file..."}
              </span>
            ) : att ? (
              <>
                {att.mime.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={att.url} alt="" className="h-9 w-9 rounded object-cover" style={{ boxShadow: "0 0 0 1px var(--line)" }} />
                ) : isVideoMime(att.mime) ? (
                  <video
                    src={att.url}
                    muted
                    playsInline
                    preload="metadata"
                    aria-hidden
                    className="h-9 w-14 rounded bg-black object-cover"
                    style={{ boxShadow: "0 0 0 1px var(--line)" }}
                  />
                ) : (
                  <FileIcon />
                )}
                <span className="mono truncate text-[11.5px]">{att.name}</span>
                <button className="icon-btn ml-auto h-6 w-6" onClick={() => setAtt(null)} aria-label="Remove file">
                  <CloseIcon size={12} />
                </button>
              </>
            ) : null}
          </div>
        )}
        {fmtOpen && !feedbackMode && <FormatBar onAction={format} disabled={disabled} />}
        <div className="flex items-end gap-2 p-2">
          <textarea
            ref={ta}
            rows={1}
            value={text}
            disabled={disabled}
            onChange={(e) => {
              setText(e.target.value);
              setCaret(e.target.selectionStart ?? e.target.value.length);
              if (e.target.value) onTyping();
            }}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
            aria-autocomplete="list"
            aria-controls={picking ? "mention-picker" : undefined}
            aria-activedescendant={picking ? `mention-opt-${pickIdx}` : undefined}
            onPaste={onPaste}
            onKeyDown={(e) => {
              if (picking && mention) {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const d = e.key === "ArrowDown" ? 1 : -1;
                  setPickIdx((i) => (i + d + people.length) % people.length);
                  return;
                }
                if ((e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) || e.key === "Tab") {
                  e.preventDefault();
                  pickMention(people[pickIdx]?.handle ?? people[0].handle!);
                  return;
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setDismissedAt(mention.start);
                  return;
                }
              }
              const mod = (e.metaKey || e.ctrlKey) && !e.altKey;
              if (mod && !e.shiftKey && !feedbackMode && ["b", "i", "k"].includes(e.key.toLowerCase())) {
                e.preventDefault();
                format(({ b: "bold", i: "italic", k: "link" } as const)[e.key.toLowerCase() as "b" | "i" | "k"]);
                return;
              }
              if (e.key === "Enter" && e.shiftKey && !e.nativeEvent.isComposing && !insideOpenFence(text)) {
                if (runEdit((v, st, en) => (st === en ? continueListEdit(v, st) : null))) {
                  e.preventDefault();
                  return;
                }
              }
              // inside an open ``` fence, Enter adds a line instead of sending
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !insideOpenFence(text)) {
                e.preventDefault();
                void submit();
              }
              if (e.key === "Escape" && shipStep) {
                e.preventDefault();
                closeShip();
                return;
              }
              if (e.key === "Escape" && replyTo) onCancelReply();
            }}
            placeholder={feedbackMode ? "/feedback https://your-thing.com what should people look at?" : COPY.placeholder}
            className="max-h-[280px] min-h-[34px] flex-1 resize-none bg-transparent px-1.5 py-[6px] text-[16px] leading-[1.4] sm:py-[7px] sm:text-[14px] sm:leading-[1.45] outline-none placeholder:text-ink-3"
            aria-label="Message"
            maxLength={4000}
          />
          <input
            ref={fileRef}
            type="file"
            hidden
            accept={`image/png,image/jpeg,image/gif,image/webp,application/json,.json,text/markdown,.md,application/pdf${
              videoOn && !shipStep ? ",video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm" : ""
            }`}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void pick(f);
            }}
          />
          {!feedbackMode && <FormatToggle open={fmtOpen} onToggle={() => setFmtOpen((o) => !o)} disabled={disabled} />}
          {!feedbackMode && (
          <FlipButton
            variant="ghost"
            className="hidden sm:inline-flex"
            label="Attach"
            hoverLabel="Drop a file"
            onClick={() => fileRef.current?.click()}
            disabled={disabled || Boolean(uploading)}
            title={
              videoOn
                ? `Files up to ${MAX_FILE_BYTES / 1024 / 1024}MB, videos up to ${MAX_VIDEO_BYTES / 1024 / 1024}MB and ${MAX_VIDEO_SECONDS} sec. You can also drop a file here or paste an image.`
                : `Max ${MAX_FILE_BYTES / 1024 / 1024}MB. You can also drop a file here or paste an image.`
            }
          />
          )}
          {!feedbackMode && (
          <button
            type="button"
            className="icon-btn h-[34px] w-[34px] sm:hidden"
            onClick={() => fileRef.current?.click()}
            aria-label="Attach file"
          >
            <PaperclipIcon />
          </button>
          )}
          <FlipButton label={shipStep ? "Ship it" : "Send"} hoverLabel={shipStep ? "Stamp it" : "Transmit"} onClick={submit} disabled={disabled || busy || (!text.trim() && !att)} />
        </div>
      </div>
    </div>
  );
}

function MegaphoneDot() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.75 6.5v3h2l5 3V3.5l-5 3h-2Z" />
      <path d="M12.25 6.25c.65.45 1 1.05 1 1.75s-.35 1.3-1 1.75" />
    </svg>
  );
}
