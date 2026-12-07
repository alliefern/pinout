"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { backend } from "@/lib/backend";
import { PinoutError } from "@/lib/errors";
import { ABOUT_MAX } from "@/lib/aboutHtml";
import { AVATAR_ACCEPT } from "@/lib/image";
import type { FeedKind, ProfileFeed, ProfileLink } from "@/lib/types";
import { useToast } from "@/components/ui";
import { CameraIcon, CloseIcon, GlobeIcon, PlusIcon, YouTubeIcon } from "@/components/Icons";
import { AboutContent, aboutIsEmpty } from "./AboutBox";
import { FeaturedBox, hostOf, LinkTile } from "./ProfileBlocks";

const errText = (e: unknown, fallback: string) => (e instanceof PinoutError ? e.message : fallback);

/* =============================== About box =============================== */

function ToolBtn({ label, onClick, children, wide }: { label: string; onClick: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <button
      type="button"
      className="format-btn"
      style={wide ? { width: "auto", padding: "0 8px" } : undefined}
      aria-label={label}
      title={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function AboutEditor({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const toast = useToast();
  const ta = useRef<HTMLTextAreaElement>(null);
  const pic = useRef<HTMLInputElement>(null);
  const [picBusy, setPicBusy] = useState(false);

  /** Replace the selection, keeping undo working (execCommand), then select `sel` inside what was inserted. */
  const insert = (text: string, sel?: [number, number]) => {
    const el = ta.current;
    if (!el) return;
    const start = el.selectionStart;
    el.focus();
    const ok = document.execCommand?.("insertText", false, text);
    if (!ok) {
      el.setRangeText(text, start, el.selectionEnd, "end");
      onChange(el.value);
    }
    if (sel) requestAnimationFrame(() => el.setSelectionRange(start + sel[0], start + sel[1]));
  };
  const selected = () => {
    const el = ta.current;
    return el ? el.value.slice(el.selectionStart, el.selectionEnd) : "";
  };
  const wrap = (open: string, close: string, placeholder: string) => {
    const s = selected() || placeholder;
    insert(`${open}${s}${close}`, [open.length, open.length + s.length]);
  };
  const block = (open: string, close: string, placeholder: string) => {
    const s = selected() || placeholder;
    insert(`\n${open}${s}${close}\n`, [open.length + 1, open.length + 1 + s.length]);
  };

  return (
    <div>
      <div className="about-toolbar format-bar" role="toolbar" aria-label="About box formatting">
        <ToolBtn label="Bold" onClick={() => wrap("<b>", "</b>", "bold")}>
          <b>B</b>
        </ToolBtn>
        <ToolBtn label="Italic" onClick={() => wrap("<i>", "</i>", "italic")}>
          <i>I</i>
        </ToolBtn>
        <ToolBtn label="Underline" onClick={() => wrap("<u>", "</u>", "underlined")}>
          <u>U</u>
        </ToolBtn>
        <ToolBtn label="Strikethrough" onClick={() => wrap("<s>", "</s>", "struck")}>
          <s>S</s>
        </ToolBtn>
        <span className="format-sep" aria-hidden="true" />
        <ToolBtn label="Heading" onClick={() => block("<h3>", "</h3>", "A heading")}>
          <span className="text-[12px] font-bold">H</span>
        </ToolBtn>
        <ToolBtn label="Bulleted list" onClick={() => block("<ul>\n  <li>", "</li>\n  <li>another</li>\n</ul>", "first thing")}>
          <span className="text-[14px] leading-none">•≡</span>
        </ToolBtn>
        <ToolBtn label="Quote" onClick={() => block("<blockquote>", "</blockquote>", "Something worth repeating")}>
          <span className="text-[15px] leading-none">❝</span>
        </ToolBtn>
        <ToolBtn label="Center" onClick={() => block("<center>", "</center>", "centered")}>
          <span className="text-[13px] leading-none">≡</span>
        </ToolBtn>
        <ToolBtn label="Divider" onClick={() => insert("\n<hr>\n")}>
          <span className="text-[13px] leading-none">—</span>
        </ToolBtn>
        <span className="format-sep" aria-hidden="true" />
        <ToolBtn
          label="Link"
          onClick={() => {
            const s = selected() || "link text";
            const open = `<a href="https://">`;
            // caret lands right after https:// so you can paste the address
            insert(`${open}${s}</a>`, [open.length - 2, open.length - 2]);
          }}
        >
          <span className="text-[12px] underline">a</span>
        </ToolBtn>
        <label className="format-btn" title="Text color" aria-label="Text color" onMouseDown={(e) => e.preventDefault()}>
          <span className="about-color-dot" aria-hidden="true" />
          <input
            type="color"
            className="sr-only"
            defaultValue="#ff4f9a"
            onChange={(e) => {
              const hex = e.target.value;
              wrap(`<span style="color:${hex}">`, "</span>", "colorful");
            }}
          />
        </label>
        <ToolBtn label="Marquee (scrolling text)" wide onClick={() => block("<marquee>", "</marquee>", "✦ now playing ✦")}>
          <span className="mono text-[10px]">→marquee→</span>
        </ToolBtn>
        <ToolBtn label="Add a picture" onClick={() => pic.current?.click()}>
          <CameraIcon size={14} />
        </ToolBtn>
        <input
          ref={pic}
          type="file"
          hidden
          accept={AVATAR_ACCEPT}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setPicBusy(true);
            try {
              const url = await backend.uploadPageImage(f);
              insert(`\n<img src="${url}" alt="">\n`);
            } catch (err) {
              toast(errText(err, "Upload failed. Try a JPG or PNG."));
            } finally {
              setPicBusy(false);
            }
          }}
        />
      </div>
      <textarea
        ref={ta}
        className="field about-source mono"
        rows={10}
        maxLength={ABOUT_MAX}
        spellCheck
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={`<h3>hi, I'm…</h3>\n<p>What you're building, what you're into, what you're <i>weirdly</i> good at.</p>`}
        aria-label="About box HTML"
      />
      <div className="mono mt-1 flex justify-between text-[10px] text-ink-3">
        <span>{picBusy ? "Uploading picture…" : "Light HTML. Pictures get the same safety check as every upload."}</span>
        <span>
          {value.length}/{ABOUT_MAX}
        </span>
      </div>

      <div className="mt-3">
        <div className="label">Preview</div>
        <div className="about-preview">{aboutIsEmpty(value) ? <p className="text-[13px] text-ink-3">Your About box shows up here as you type.</p> : <AboutContent html={value} />}</div>
      </div>

      <details className="about-help mt-3">
        <summary>What works in here</summary>
        <ul>
          <li>
            <code>&lt;b&gt; &lt;i&gt; &lt;u&gt; &lt;s&gt; &lt;mark&gt; &lt;small&gt;</code>, headings <code>&lt;h2&gt;</code> to <code>&lt;h4&gt;</code>, lists, <code>&lt;blockquote&gt;</code>, <code>&lt;hr&gt;</code>,{" "}
            <code>&lt;center&gt;</code>, <code>&lt;marquee&gt;</code> (it holds still for anyone who turns motion off)
          </li>
          <li>
            Old-school <code>&lt;font color=&quot;hotpink&quot; face=&quot;Comic Sans MS&quot; size=&quot;5&quot;&gt;</code> works too
          </li>
          <li>
            <code>style=&quot;…&quot;</code> with <b>color</b>, <b>background</b>, <b>text-align</b>, <b>font-family</b> and <b>font-size</b>
          </li>
          <li>
            Links to <code>https://</code> and <code>mailto:</code>. Visitors always see where a link really goes.
          </li>
          <li>Pictures you upload with the camera button. Pictures from other sites don&apos;t load, so nobody can track who visits you.</li>
          <li>Scripts, embeds, forms and anything else get stripped. If it isn&apos;t on this list, it won&apos;t show.</li>
        </ul>
      </details>
    </div>
  );
}

/* ============================= Featured box ============================== */

function FeedSlot({ kind, feed, onChange }: { kind: FeedKind; feed: ProfileFeed | undefined; onChange: (f: ProfileFeed | null) => void }) {
  const toast = useToast();
  const [source, setSource] = useState(feed?.source ?? "");
  const [busy, setBusy] = useState(false);
  useEffect(() => setSource(feed?.source ?? ""), [feed?.source]);
  const yt = kind === "youtube";

  const connect = async () => {
    if (!source.trim()) return;
    setBusy(true);
    try {
      onChange(await backend.setProfileFeed(kind, source.trim()));
      toast(yt ? "Video box wired up." : "Blog box wired up.");
    } catch (e) {
      toast(errText(e, "Couldn't read that. Try again."));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await backend.clearProfileFeed(kind);
      onChange(null);
      setSource("");
    } catch (e) {
      toast(errText(e, "Couldn't remove it. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <label className="label flex items-center gap-1.5" htmlFor={`feed-${kind}`}>
        {yt ? <YouTubeIcon size={14} /> : <GlobeIcon size={14} />}
        {yt ? "YouTube" : "Blog or newsletter"}
      </label>
      <div className="flex gap-2">
        <input
          id={`feed-${kind}`}
          className="field"
          value={source}
          maxLength={500}
          onChange={(e) => setSource(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), connect())}
          placeholder={yt ? "@yourchannel, a channel link, or one video" : "yourblog.com, a Substack, or an RSS feed"}
        />
        <button type="button" className="page-btn flex-none" onClick={connect} disabled={busy || !source.trim() || source.trim() === feed?.source}>
          {busy ? "Reading…" : feed ? "Update" : "Connect"}
        </button>
      </div>
      <p className="mt-1 text-[11.5px] text-ink-3">
        {yt
          ? "A channel shows your newest upload and keeps itself current. A video link pins that one video."
          : "Shows your newest post with its picture, and keeps itself current."}
        {feed && (
          <>
            {" "}
            <button type="button" className="text-link" onClick={remove} disabled={busy}>
              Remove
            </button>
          </>
        )}
      </p>
    </div>
  );
}

export function FeaturedEditor({ userId }: { userId: string }) {
  const [feeds, setFeeds] = useState<ProfileFeed[] | null>(null);
  useEffect(() => {
    backend.listProfileFeeds(userId).then(setFeeds, () => setFeeds([]));
  }, [userId]);
  if (!feeds) return <div className="skeleton h-[120px] rounded-xl" />;
  const put = (kind: FeedKind) => (f: ProfileFeed | null) => setFeeds((prev) => [...(prev ?? []).filter((x) => x.kind !== kind), ...(f ? [f] : [])]);
  return (
    <div className="space-y-4">
      <FeedSlot kind="youtube" feed={feeds.find((f) => f.kind === "youtube")} onChange={put("youtube")} />
      <FeedSlot kind="blog" feed={feeds.find((f) => f.kind === "blog")} onChange={put("blog")} />
      {feeds.some((f) => f.item) && (
        <div>
          <div className="label">Preview</div>
          <FeaturedBox feeds={feeds} />
        </div>
      )}
    </div>
  );
}

/* ================================= Links ================================= */

type Draft = { key: string; id?: string; title: string; note: string; url: string; image_url: string | null };
const toDraft = (l: ProfileLink): Draft => ({ key: l.id, id: l.id, title: l.title, note: l.note ?? "", url: l.url, image_url: l.image_url });
const MAX_LINKS = 12;

function LinkEditorRow({
  d,
  saved,
  index,
  total,
  dragging,
  onPatch,
  onSave,
  onDelete,
  onMove,
  onDragStart,
}: {
  d: Draft;
  saved: Draft | undefined;
  index: number;
  total: number;
  dragging: boolean;
  onPatch: (p: Partial<Draft>) => void;
  onSave: () => Promise<void>;
  onDelete: () => void;
  onMove: (to: number) => void;
  onDragStart: (e: React.PointerEvent) => void;
}) {
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const dirty = !saved || saved.title !== d.title || saved.note !== d.note || saved.url !== d.url || saved.image_url !== d.image_url;

  return (
    <li className="link-edit" data-dragging={dragging ? "true" : undefined} data-key={d.key}>
      <button
        type="button"
        className="link-grip"
        aria-label={`Move “${d.title || "new link"}”. Drag, or use the arrow keys.`}
        title="Drag to reorder"
        onPointerDown={onDragStart}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" && index > 0) {
            e.preventDefault();
            onMove(index - 1);
          }
          if (e.key === "ArrowDown" && index < total - 1) {
            e.preventDefault();
            onMove(index + 1);
          }
        }}
      >
        <svg viewBox="0 0 10 16" width="10" height="16" fill="currentColor" aria-hidden="true">
          {[3, 8, 13].map((y) => (
            <g key={y}>
              <circle cx="2.5" cy={y} r="1.3" />
              <circle cx="7.5" cy={y} r="1.3" />
            </g>
          ))}
        </svg>
      </button>
      <button type="button" className="link-tile-pick" onClick={() => file.current?.click()} aria-label={d.image_url ? "Change picture" : "Add a picture"} data-busy={busy ? "true" : undefined}>
        <LinkTile title={d.title} image={d.image_url} />
        <span className="link-tile-overlay" aria-hidden="true">
          <CameraIcon size={14} />
        </span>
      </button>
      <input
        ref={file}
        type="file"
        hidden
        accept={AVATAR_ACCEPT}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setBusy(true);
          try {
            onPatch({ image_url: await backend.uploadLinkImage(f) });
          } catch (err) {
            toast(errText(err, "Upload failed. Try a JPG or PNG."));
          } finally {
            setBusy(false);
          }
        }}
      />
      <div className="grid min-w-0 flex-1 gap-1.5">
        <input className="field" value={d.title} maxLength={60} placeholder="Title" aria-label="Link title" onChange={(e) => onPatch({ title: e.target.value })} />
        <input className="field" value={d.note} maxLength={100} placeholder="A line about it (optional)" aria-label="Link description" onChange={(e) => onPatch({ note: e.target.value })} />
        <input className="field mono text-[12px]" value={d.url} maxLength={500} placeholder="https://" aria-label="Link address" onChange={(e) => onPatch({ url: e.target.value })} />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-ink-3">
            {d.image_url && (
              <button type="button" className="text-link" onClick={() => onPatch({ image_url: null })}>
                Remove picture
              </button>
            )}
          </span>
          {dirty && (
            <button
              type="button"
              className="page-btn page-btn-sm"
              disabled={busy || !d.title.trim() || !d.url.trim()}
              onClick={async () => {
                setBusy(true);
                try {
                  await onSave();
                } finally {
                  setBusy(false);
                }
              }}
            >
              {saved ? "Save link" : "Add link"}
            </button>
          )}
        </div>
      </div>
      <button type="button" className="icon-btn link-del" aria-label={`Delete “${d.title || "new link"}”`} title="Delete" onClick={onDelete}>
        <CloseIcon size={14} />
      </button>
    </li>
  );
}

export function LinksEditor({ userId }: { userId: string }) {
  const toast = useToast();
  const [saved, setSaved] = useState<ProfileLink[] | null>(null);
  const [rows, setRows] = useState<Draft[]>([]);
  const [drag, setDrag] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  useEffect(() => {
    backend.listProfileLinks(userId).then(
      (l) => {
        setSaved(l);
        setRows(l.map(toDraft));
      },
      () => setSaved([]),
    );
  }, [userId]);

  const persistOrder = async (next: Draft[]) => {
    const ids = next.flatMap((r) => (r.id ? [r.id] : []));
    try {
      await backend.reorderProfileLinks(ids);
    } catch (e) {
      toast(errText(e, "Couldn't save the new order. Try again."));
    }
  };

  const move = (from: number, to: number, persist = true) => {
    setRows((prev) => {
      const next = [...prev];
      const [r] = next.splice(from, 1);
      next.splice(to, 0, r);
      if (persist) void persistOrder(next);
      return next;
    });
  };

  // pointer drag: works with a mouse, a pen or a finger (the grip has touch-action: none)
  const startDrag = (key: string) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const grip = e.currentTarget as HTMLElement;
    grip.setPointerCapture(e.pointerId);
    setDrag(key);
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      const items = [...(list.current?.querySelectorAll<HTMLElement>("li[data-key]") ?? [])];
      const from = items.findIndex((el) => el.dataset.key === key);
      if (from < 0) return;
      let to = from;
      items.forEach((el, i) => {
        const r = el.getBoundingClientRect();
        const mid = r.top + r.height / 2;
        if (i < from && ev.clientY < mid) to = Math.min(to, i);
        if (i > from && ev.clientY > mid) to = Math.max(to, i);
      });
      if (to !== from) {
        moved = true;
        move(from, to, false);
      }
    };
    const onUp = () => {
      grip.removeEventListener("pointermove", onMove);
      grip.removeEventListener("pointerup", onUp);
      grip.removeEventListener("pointercancel", onUp);
      setDrag(null);
      if (moved) void persistOrder(rowsRef.current);
    };
    grip.addEventListener("pointermove", onMove);
    grip.addEventListener("pointerup", onUp);
    grip.addEventListener("pointercancel", onUp);
  };

  if (!saved) return <div className="skeleton h-[120px] rounded-xl" />;
  const savedById = new Map(saved.map((l) => [l.id, toDraft(l)]));

  return (
    <div>
      {rows.length > 0 && (
        <ul ref={list} className="space-y-2">
          {rows.map((d, i) => (
            <LinkEditorRow
              key={d.key}
              d={d}
              saved={d.id ? savedById.get(d.id) : undefined}
              index={i}
              total={rows.length}
              dragging={drag === d.key}
              onDragStart={startDrag(d.key)}
              onMove={(to) => move(i, to)}
              onPatch={(p) => setRows((prev) => prev.map((r) => (r.key === d.key ? { ...r, ...p } : r)))}
              onSave={async () => {
                try {
                  const l = await backend.saveProfileLink({ id: d.id, title: d.title, note: d.note, url: d.url, image_url: d.image_url });
                  setSaved((prev) => [...(prev ?? []).filter((x) => x.id !== l.id), l]);
                  setRows((prev) => {
                    const next = prev.map((r) => (r.key === d.key ? { ...toDraft(l), key: d.key } : r));
                    // a brand-new link lands at the end in the database; keep the order you see
                    if (!d.id) void persistOrder(next);
                    return next;
                  });
                  toast(d.id ? "Link saved." : "Link added.");
                } catch (e) {
                  toast(errText(e, "Couldn't save that link."));
                }
              }}
              onDelete={async () => {
                if (d.id) {
                  try {
                    await backend.deleteProfileLink(d.id);
                    setSaved((prev) => (prev ?? []).filter((x) => x.id !== d.id));
                  } catch (e) {
                    return toast(errText(e, "Couldn't delete that link."));
                  }
                }
                setRows((prev) => prev.filter((r) => r.key !== d.key));
              }}
            />
          ))}
        </ul>
      )}
      <div className="mt-3 flex items-center justify-between gap-3">
        <button
          type="button"
          className="page-btn page-btn-sm"
          disabled={rows.length >= MAX_LINKS}
          onClick={() => setRows((prev) => [...prev, { key: `new-${crypto.randomUUID()}`, title: "", note: "", url: "", image_url: null }])}
        >
          <PlusIcon size={14} />
          Add a link
        </button>
        <span className="mono text-[10px] text-ink-3">
          {rows.length}/{MAX_LINKS}
          {rows.some((r) => r.url && !r.id) ? " · unsaved rows don't show yet" : ""}
        </span>
      </div>
      {rows.length > 0 && rows.every((r) => r.url) && (
        <p className="mt-2 text-[11.5px] text-ink-3">Visitors see where each link goes ({[...new Set(rows.map((r) => hostOf(r.url)).filter(Boolean))].slice(0, 3).join(", ")}).</p>
      )}
    </div>
  );
}
