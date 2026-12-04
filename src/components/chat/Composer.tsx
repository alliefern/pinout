"use client";

import { useEffect, useRef, useState, type ClipboardEvent } from "react";
import { ALLOWED_FILES, COPY, MAX_FILE_BYTES } from "@/lib/constants";
import { insideOpenFence } from "@/lib/commands";
import type { Attachment, Message, Profile } from "@/lib/types";
import { CloseIcon, FileIcon, PaperclipIcon } from "../Icons";
import { FlipButton } from "../ui";

const FEEDBACK_HINTS = [{ cmd: "/feedback https://...", desc: "post a card for stars + notes" }];

const NOTE_HINT = { cmd: "/note", desc: "private note to your admin dashboard" };
const HINTS = [
  { cmd: "/ship", desc: "post a shipped card" },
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
  const [uploading, setUploading] = useState(false);
  const [drag, setDrag] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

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
    setUploading(true);
    const a = await onUpload(f);
    setUploading(false);
    if (a) setAtt(a);
  };

  /**
   * Ctrl+V / Cmd+V with an image on the clipboard (a screenshot, "Copy image")
   * attaches it like the Attach button would. If there's text on the clipboard
   * too (copying cells from a spreadsheet hands over both), the text wins and
   * pastes as normal.
   */
  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (mode === "feedback" || disabled || uploading) return;
    const cb = e.clipboardData;
    if (cb.getData("text/plain")) return;
    const img = [...cb.files].find((f) => f.type.startsWith("image/"));
    if (!img) return;
    e.preventDefault();
    // clipboard images all arrive as "image.png", so give it a name worth reading
    const stamp = new Date().toISOString().slice(0, 19).replace("T", " ").replace(/:/g, ".");
    const ext = ALLOWED_FILES[img.type] || img.name.split(".").pop() || "png";
    void pick(new File([img], `pasted image ${stamp}.${ext}`, { type: img.type }));
  };

  const submit = async () => {
    if (disabled || uploading) return;
    if (!text.trim() && !att) return;
    const ok = await onSend(text, att);
    if (ok) {
      setText("");
      setAtt(null);
    }
  };

  const showHints = text.startsWith("/") && !text.includes(" ");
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
        {(att || uploading) && (
          <div className="flex items-center gap-2 border-b px-3 py-1.5" style={{ borderColor: "var(--line)" }}>
            {uploading ? (
              <span className="mono text-[11px] text-ink-3">scanning file...</span>
            ) : att ? (
              <>
                {att.mime.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={att.url} alt="" className="h-9 w-9 rounded object-cover" style={{ boxShadow: "0 0 0 1px var(--line)" }} />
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
        <div className="flex items-end gap-2 p-2">
          <textarea
            ref={ta}
            rows={1}
            value={text}
            disabled={disabled}
            onChange={(e) => {
              setText(e.target.value);
              if (e.target.value) onTyping();
            }}
            onPaste={onPaste}
            onKeyDown={(e) => {
              // inside an open ``` fence, Enter adds a line instead of sending
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !insideOpenFence(text)) {
                e.preventDefault();
                void submit();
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
            accept="image/png,image/jpeg,image/gif,image/webp,application/json,.json,text/markdown,.md,application/pdf"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void pick(f);
            }}
          />
          {!feedbackMode && (
          <FlipButton
            variant="ghost"
            className="hidden sm:inline-flex"
            label="Attach"
            hoverLabel="Drop a file"
            onClick={() => fileRef.current?.click()}
            disabled={disabled || uploading}
            title={`Max ${MAX_FILE_BYTES / 1024 / 1024}MB. You can also drop a file here or paste an image.`}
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
          <FlipButton label="Send" hoverLabel="Transmit" onClick={submit} disabled={disabled || uploading || (!text.trim() && !att)} />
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
