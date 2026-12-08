"use client";

import { useContext, useEffect, useMemo, useState } from "react";
import { backend } from "@/lib/backend";
import { extractUrls, linkify, parseBlocks, stripCode } from "@/lib/commands";
import { CodeBlock, InlineCode } from "./CodeBlock";
import { STAMPS } from "@/lib/constants";
import { splitMentions } from "@/lib/mentions";
import { parseInline, parseLines, type Inline } from "@/lib/format";
import { BoardContext } from "./BoardContext";
import { exportElementToPng } from "@/lib/exportPng";
import { playClick } from "@/lib/sound";
import type { Attachment, LinkPreview, Message, PollVote, Profile, Reaction, Stamp } from "@/lib/types";
import { ShipShareCard } from "../cards";
import { FileIcon, STAMP_ICONS } from "../Icons";
import { FlipButton, Lightbox, Modal, useToast } from "../ui";
import { toPinoutError } from "@/lib/errors";

/* ---------------- text with links + `inline code` ---------------- */
function Links({ text }: { text: string }) {
  return (
    <>
      {linkify(text).map((seg, i) =>
        seg.href ? (
          <a key={i} href={seg.href} target="_blank" rel="noopener noreferrer nofollow ugc" className="underline decoration-[var(--line-strong)] underline-offset-2 hover:decoration-[var(--ink)]">
            {seg.text}
          </a>
        ) : (
          <Mentions key={i} text={seg.text} />
        ),
      )}
    </>
  );
}

/** @handles of real members get a highlight, and a stronger one when it's you. */
function Mentions({ text }: { text: string }) {
  const board = useContext(BoardContext);
  if (!board || !text.includes("@")) return <span>{text}</span>;
  const known = (h: string) => [...board.profiles.values()].find((p) => p.handle?.toLowerCase() === h.toLowerCase());
  return (
    <span>
      {splitMentions(text).map((seg, i) => {
        const who = seg.handle ? known(seg.handle) : undefined;
        if (!who) return seg.text;
        const isMe = who.id === board.me.id;
        return (
          <span key={i} className="mention" data-me={isMe ? "true" : undefined} title={isMe ? "That's you" : undefined}>
            @{who.handle}
          </span>
        );
      })}
    </span>
  );
}

function hostOf(href: string) {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function textOf(nodes: Inline[]): string {
  return nodes.map((n) => (n.t === "text" ? n.text : textOf(n.children))).join("");
}

/** **bold**, *italic*, ~~strike~~ and [text](https://...) links, as React elements. Plain runs still get autolinks and @mentions. */
function Formatted({ nodes, inLink = false }: { nodes: Inline[]; inLink?: boolean }) {
  return (
    <>
      {nodes.map((n, i) => {
        // inside a link's label, text is just text: no nested links or mention chips
        if (n.t === "text") return inLink ? <span key={i}>{n.text}</span> : <Links key={i} text={n.text} />;
        if (n.t === "bold") return <strong key={i} className="font-semibold"><Formatted nodes={n.children} inLink={inLink} /></strong>;
        if (n.t === "italic") return <em key={i}><Formatted nodes={n.children} inLink={inLink} /></em>;
        if (n.t === "strike") return <s key={i} className="msg-strike"><Formatted nodes={n.children} inLink={inLink} /></s>;
        // a link's text can say anything, so the real destination is always shown next to it
        const host = hostOf(n.href);
        const label = textOf(n.children);
        const showHost = host && !label.toLowerCase().includes(host.toLowerCase());
        return (
          <span key={i}>
            <a
              href={n.href}
              title={n.href}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
              className="underline decoration-[var(--line-strong)] underline-offset-2 hover:decoration-[var(--ink)]"
            >
              <Formatted nodes={n.children} inLink />
            </a>
            {showHost && <span className="link-host">{host}</span>}
          </span>
        );
      })}
    </>
  );
}

/** One line's worth of inline text. `code` wins over everything, so ** inside backticks stays literal. */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/(`[^`\n]+`)/g);
  return (
    <>
      {parts.map((part, i) =>
        part.length > 2 && part.startsWith("`") && part.endsWith("`") ? (
          <InlineCode key={i}>{part.slice(1, -1)}</InlineCode>
        ) : (
          <Formatted key={i} nodes={parseInline(part)} />
        ),
      )}
    </>
  );
}

/** A text block: paragraphs, - bullet and 1. numbered lists, and > quotes. */
function TextBlock({ text }: { text: string }) {
  const lines = useMemo(() => parseLines(text), [text]);
  return (
    <>
      {lines.map((l, i) =>
        l.t === "ul" ? (
          <ul key={i} className="msg-list">
            {l.items.map((it, j) => (
              <li key={j}><RichText text={it} /></li>
            ))}
          </ul>
        ) : l.t === "ol" ? (
          <ol key={i} className="msg-list" start={l.start}>
            {l.items.map((it, j) => (
              <li key={j}><RichText text={it} /></li>
            ))}
          </ol>
        ) : l.t === "quote" ? (
          <blockquote key={i} className="msg-quote"><RichText text={l.text} /></blockquote>
        ) : (
          <div key={i}><RichText text={l.text} /></div>
        ),
      )}
    </>
  );
}

/** Full message body: paragraphs of rich text with fenced code blocks in between. */
export function MessageText({ text, className = "" }: { text: string; className?: string }) {
  const blocks = useMemo(() => parseBlocks(text), [text]);
  return (
    <>
      {blocks.map((b, i) =>
        b.type === "code" ? (
          <CodeBlock key={i} code={b.code} lang={b.lang} />
        ) : b.text.trim() ? (
          <div key={i} className={`whitespace-pre-wrap break-words ${className}`}>
            <TextBlock text={b.text.replace(/^\n+|\n+$/g, "")} />
          </div>
        ) : null,
      )}
    </>
  );
}

/* ---------------- spec-sheet link cards ---------------- */
const previewCache = new Map<string, Promise<LinkPreview | null>>();
function usePreview(url: string | null) {
  const [p, setP] = useState<LinkPreview | null>(null);
  useEffect(() => {
    let alive = true;
    if (!url) return;
    if (!previewCache.has(url)) previewCache.set(url, backend.getLinkPreview(url).catch(() => null));
    previewCache.get(url)!.then((v) => alive && setP(v));
    return () => {
      alive = false;
    };
  }, [url]);
  return p;
}

function SpecCard({ url }: { url: string }) {
  const p = usePreview(url);
  if (!p) return null;
  return (
    <a className="spec" href={url} target="_blank" rel="noopener noreferrer nofollow ugc">
      <div className="truncate font-semibold">{p.title || p.domain}</div>
      <div className="flex items-center gap-1.5 text-[10.5px] text-ink-3">
        <span className="inline-block h-[5px] w-[5px] rounded-full" style={{ background: "var(--ink-3)" }} />
        {p.domain}
      </div>
      {p.description && <div className="truncate text-ink-2">{p.description}</div>}
    </a>
  );
}

export function LinkCards({ text }: { text: string }) {
  const urls = useMemo(() => extractUrls(stripCode(text)).slice(0, 2), [text]);
  return (
    <>
      {urls.map((u) => (
        <SpecCard key={u} url={u} />
      ))}
    </>
  );
}

/* ---------------- attachments ---------------- */
function ImageAttachment({ a }: { a: Attachment }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="img-open mt-1.5 block w-fit" onClick={() => setOpen(true)} aria-label={`Open ${a.name}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={a.url}
          alt={a.name}
          className="max-h-[280px] max-w-[min(420px,100%)] rounded-lg object-contain"
          style={{ boxShadow: "0 0 0 1px var(--line)" }}
          loading="lazy"
        />
      </button>
      {open && <Lightbox src={a.url} alt={a.name} onClose={() => setOpen(false)} />}
    </>
  );
}

function VideoAttachment({ a }: { a: Attachment }) {
  // no autoplay, no surprise sound: it waits for a click
  return (
    <figure className="mt-1.5 w-fit max-w-full">
      <video
        src={a.url}
        controls
        playsInline
        preload="metadata"
        aria-label={a.name}
        className="max-h-[320px] max-w-[min(480px,100%)] rounded-lg bg-black"
        style={{ boxShadow: "0 0 0 1px var(--line)" }}
      />
      <figcaption className="mono mt-1 flex items-center gap-2 text-[10.5px] opacity-70">
        <span className="truncate">{a.name}</span>
        {a.size > 0 && <span>{a.size < 1024 * 1024 ? `${Math.max(1, Math.round(a.size / 1024))} KB` : `${(a.size / 1024 / 1024).toFixed(1)} MB`}</span>}
      </figcaption>
    </figure>
  );
}

export function AttachmentView({ a }: { a: Attachment }) {
  if (a.mime.startsWith("image/")) return <ImageAttachment a={a} />;
  if (a.mime.startsWith("video/")) return <VideoAttachment a={a} />;
  return (
    <a
      href={a.url}
      target="_blank"
      rel="noopener noreferrer"
      download={a.name}
      className="mono mt-1.5 inline-flex max-w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-[11.5px]"
      style={{ borderColor: "var(--line)", background: "var(--surface)" }}
    >
      <FileIcon size={14} />
      <span className="truncate">{a.name}</span>
      <span className="text-ink-3">{(a.size / 1024).toFixed(0)} KB</span>
    </a>
  );
}

/* ---------------- hardware stamp reactions ---------------- */
export function StampRow({
  reactions,
  meId,
  onToggle,
}: {
  reactions: Reaction[];
  meId: string;
  onToggle: (s: Stamp, on: boolean) => void;
}) {
  const counts = STAMPS.map((s) => ({
    ...s,
    n: reactions.filter((r) => r.stamp === s.id).length,
    mine: reactions.some((r) => r.stamp === s.id && r.user_id === meId),
  })).filter((s) => s.n > 0);
  if (!counts.length) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1">
      {counts.map((s) => {
        const Icon = STAMP_ICONS[s.id];
        return (
          <button
            key={s.id}
            type="button"
            className="stamp-chip"
            data-stamp={s.id}
            data-mine={s.mine}
            data-tip={s.label}
            aria-label={`${s.label} ${s.n}`}
            onClick={() => onToggle(s.id, !s.mine)}
          >
            <Icon size={13} />
            {s.n}
          </button>
        );
      })}
    </div>
  );
}

export function StampPicker({ onPick, mine }: { onPick: (s: Stamp) => void; mine: Set<Stamp> }) {
  return (
    <>
      {STAMPS.map((s) => {
        const Icon = STAMP_ICONS[s.id];
        return (
          <button
            key={s.id}
            type="button"
            data-tip={s.label}
            data-stamp={s.id}
            data-on={mine.has(s.id) ? "true" : undefined}
            aria-label={s.label}
            onClick={() => onPick(s.id)}
          >
            <Icon size={14} />
          </button>
        );
      })}
    </>
  );
}

/* ---------------- /ship ---------------- */
export function ShipBody({
  message,
  author,
  reactions,
  isMine,
}: {
  message: Message;
  author: Profile | undefined;
  reactions: Reaction[];
  isMine: boolean;
}) {
  const fresh = Date.now() - new Date(message.created_at).getTime() < 8000;
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const sparks = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2;
        return { dx: `${Math.cos(a) * 46}px`, dy: `${Math.sin(a) * 30}px`, delay: `${i * 18}ms` };
      }),
    [],
  );
  const link = useMemo(() => extractUrls(stripCode(message.body))[0] ?? null, [message.body]);
  const pitch = (link ? message.body.replace(link, "") : message.body).trim();
  const preview = usePreview(link);
  const hero = message.attachment?.mime.startsWith("image/") ? message.attachment : null;
  const [zoom, setZoom] = useState(false);
  let domain = preview?.domain ?? "";
  try {
    if (!domain && link) domain = new URL(link).hostname.replace(/^www\./, "");
  } catch {}
  return (
    <div className="ship" data-fresh={fresh} data-hero={hero ? "true" : undefined}>
      {hero && (
        <button type="button" className="ship-hero" onClick={() => setZoom(true)} aria-label={`Open ${hero.name}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={hero.url} alt="" loading="lazy" />
        </button>
      )}
      {zoom && hero && <Lightbox src={hero.url} alt={hero.name} onClose={() => setZoom(false)} />}
      <span className="ship-stamp">SHIPPED</span>
      {fresh &&
        sparks.map((s, i) => (
          <span key={i} className="spark" style={{ ["--dx" as string]: s.dx, ["--dy" as string]: s.dy, animationDelay: s.delay }} />
        ))}
      <div className="ship-text">
        {preview?.title && <div className="ship-title">{preview.title}</div>}
        {pitch ? (
          <div className="text-[14px] leading-snug">
            <MessageText text={pitch} />
          </div>
        ) : !preview?.title ? (
          <span className="text-[14px] text-ink-3">Shipped.</span>
        ) : preview.description ? (
          <div className="text-[13px] leading-snug text-ink-2">{preview.description}</div>
        ) : null}
        {link && (
          <a className="ship-link" href={link} target="_blank" rel="noopener noreferrer nofollow ugc">
            {domain || link} <span aria-hidden="true">-&gt;</span>
          </a>
        )}
      </div>
      {message.attachment && !hero && <AttachmentView a={message.attachment} />}
      {isMine && author && (
        <div className="ship-share">
          <FlipButton
            size="sm"
            variant="ghost"
            label="Share Card"
            hoverLabel="Export PNG"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await exportElementToPng(
                  <ShipShareCard message={message} profile={author} reactions={reactions} title={preview?.title ?? null} />,
                  `goneshipping-ship-${message.id.slice(0, 8)}.png`,
                  { width: 1200, height: 675, pixelRatio: 2, theme: "paper" },
                );
              } catch {
                toast("Export failed. Try again.");
              } finally {
                setBusy(false);
              }
            }}
          />
        </div>
      )}
    </div>
  );
}

/* ---------------- /prompt ---------------- */
export function PromptBody({ message, isMine }: { message: Message; isMine: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.body);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = message.body;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    if (!isMine) void backend.recordPromptCopy(message.id);
    window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className="prompt-card">
      <pre>{message.body}</pre>
      <div className="prompt-foot flex justify-end px-2 py-1.5">
        <FlipButton size="sm" variant="ghost" label="Copy" hoverLabel="Copied!" hover={false} flipped={copied} onClick={copy} />
      </div>
    </div>
  );
}

/* ---------------- studio: a Character Builder image dropped into chat ---------------- */
/** Where "Make your own" goes: the studio with the prompt loaded. */
export const studioHref = (prompt?: string) => (prompt ? `/apps/characters?prompt=${encodeURIComponent(prompt.slice(0, 600))}` : "/apps/characters");

export function StudioBody({ message, isMine }: { message: Message; isMine: boolean }) {
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [sent, setSent] = useState(false);
  const label = String(message.data.label ?? "Studio shot");
  const prompt = typeof message.data.prompt === "string" ? message.data.prompt : undefined;
  const ask = async () => {
    try {
      await backend.requestRemoval(message.id, reason);
      setSent(true);
      setAsking(false);
      toast("Sent to the admins. Thanks for flagging it.");
    } catch (e) {
      toast(toPinoutError(e).message);
    }
  };
  return (
    <div className="studio-card">
      {message.attachment && <AttachmentView a={message.attachment} />}
      <div className="px-3 pb-2.5 pt-2">
        <div className="micro">Character Builder</div>
        <div className="mt-0.5 text-[13.5px] font-semibold">{label}</div>
        {prompt && <p className="mt-1 line-clamp-3 text-[12.5px] text-ink-2">{prompt}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <a className="key-btn" href={studioHref(prompt)}>
            Make your own
          </a>
          {!isMine && !sent && (
            <button type="button" className="mono text-[10.5px] text-ink-3 underline" onClick={() => setAsking(true)}>
              I want this removed
            </button>
          )}
        </div>
      </div>
      <Modal open={asking} onClose={() => setAsking(false)} width={380} label="Ask to remove this image">
        <h2 className="text-[17px]">Ask to remove this image</h2>
        <p className="mt-1.5 text-[13px] text-ink-2">An admin looks at every request. If it&apos;s your face or your work, say so.</p>
        <textarea className="field mt-3 w-full text-[16px] sm:text-[13.5px]" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What's wrong with it? (optional)" />
        <div className="mt-3 flex justify-end">
          <button type="button" className="key-btn" onClick={ask}>
            Send to the admins
          </button>
        </div>
      </Modal>
    </div>
  );
}

/* ---------------- /poll: dip switches ---------------- */
export function PollBody({
  message,
  votes,
  meId,
}: {
  message: Message;
  votes: PollVote[];
  meId: string;
}) {
  const options = (message.data.options as string[]) || [];
  const mine = votes.find((v) => v.user_id === meId)?.option_index ?? null;
  const total = votes.length;
  const toast = useToast();
  const vote = async (i: number) => {
    playClick();
    try {
      await backend.votePoll(message.id, mine === i ? null : i);
    } catch {
      toast("Vote didn't land. Try again.");
    }
  };
  return (
    <div className="mt-1 max-w-[440px] rounded-[10px] border p-3" style={{ borderColor: "var(--line)", background: "var(--surface)" }}>
      <div className="text-[14px] font-medium">{(message.data.question as string) || message.body}</div>
      <div className="mt-2.5 space-y-1.5">
        {options.map((o, i) => {
          const n = votes.filter((v) => v.option_index === i).length;
          const pct = total ? Math.round((n / total) * 100) : 0;
          return (
            <button
              key={i}
              type="button"
              onClick={() => vote(i)}
              className="relative flex w-full items-center gap-2.5 overflow-hidden rounded-md px-2 py-1.5 text-left transition-colors hover:bg-[var(--surface-2)]"
            >
              <span
                className="absolute inset-y-0 left-0 transition-[width] duration-500"
                style={{ width: `${pct}%`, background: "color-mix(in srgb, var(--signal) 9%, transparent)" }}
              />
              <span role="switch" aria-checked={mine === i} className="dip relative" />
              <span className="relative flex-1 text-[13px]">{o}</span>
              <span className="mono relative text-[11px] tabular-nums text-ink-3">{String(n).padStart(2, "0")}</span>
            </button>
          );
        })}
      </div>
      <div className="mono mt-2 text-right text-[10px] text-ink-3">{total} {total === 1 ? "vote" : "votes"}</div>
    </div>
  );
}
