"use client";

import { useMemo, useState } from "react";
import { clock } from "@/lib/time";
import type { FeedbackNote, FeedbackRating, Message, Profile } from "@/lib/types";
import { LinkIcon } from "../Icons";
import { Avatar, FlipButton } from "../ui";
import { HoverName } from "./HoverName";
import { useBoard } from "./BoardContext";

const SHOW_NOTES = 3;

function Star({ filled, half }: { filled: boolean; half?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true">
      <defs>
        <linearGradient id="fb-half">
          <stop offset="50%" stopColor="var(--gold-hot)" />
          <stop offset="50%" stopColor="transparent" />
        </linearGradient>
      </defs>
      <path
        d="M8 1.6 9.9 5.6l4.35.55-3.2 3 .82 4.3L8 11.35l-3.87 2.1.82-4.3-3.2-3L6.1 5.6 8 1.6Z"
        fill={filled ? "var(--gold-hot)" : half ? "url(#fb-half)" : "transparent"}
        stroke={filled || half ? "var(--gold)" : "var(--line-strong)"}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Stars({
  mine,
  avg,
  readOnly,
  onRate,
}: {
  mine: number | null;
  avg: number;
  readOnly: boolean;
  onRate: (n: number) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  // your own rating wins; otherwise show the room average
  const shown = hover ?? mine ?? avg;
  return (
    <div
      className="flex items-center"
      role={readOnly ? "img" : "radiogroup"}
      aria-label={readOnly ? `Rated ${avg.toFixed(1)} out of 5` : "Rate this"}
      onMouseLeave={() => setHover(null)}
    >
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = shown >= n - 0.25;
        // half stars only when showing the average, not a picked rating
        const half = !filled && hover === null && (readOnly || mine === null) && shown >= n - 0.75;
        if (readOnly) return <Star key={n} filled={filled} half={half} />;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={mine === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            className="fb-star"
            onMouseEnter={() => setHover(n)}
            onFocus={() => setHover(n)}
            onBlur={() => setHover(null)}
            onClick={() => onRate(n)}
          >
            <Star filled={filled} half={half} />
          </button>
        );
      })}
    </div>
  );
}

/** Generated stand-in when a site has no social share image (or it fails to load). */
function FallbackArt({ title, domain }: { title?: string; domain: string }) {
  return (
    <div className="fb-fallback">
      <div className="fb-fallback-dots" aria-hidden="true" />
      <div className="relative">
        <div className="mono text-[10.5px] tracking-[0.16em] opacity-70">{domain.toUpperCase()}</div>
        <div className="display mt-1.5 line-clamp-2 text-[22px] leading-tight">{title || domain}</div>
      </div>
    </div>
  );
}

export function FeedbackCard({
  message,
  author,
  ratings,
  notes,
  meId,
  onRate,
  onNote,
}: {
  message: Message;
  author: Profile | undefined;
  ratings: FeedbackRating[];
  notes: FeedbackNote[];
  meId: string;
  onRate: (m: Message, stars: number) => void;
  onNote: (m: Message, body: string) => Promise<boolean>;
}) {
  const board = useBoard();
  const d = message.data;
  const url = d.url ?? "";
  const domain = d.domain || (() => {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return url;
    }
  })();
  const [imgOk, setImgOk] = useState(Boolean(d.image));
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const isMine = message.user_id === meId;
  const mine = ratings.find((r) => r.user_id === meId)?.stars ?? null;
  const avg = useMemo(() => (ratings.length ? ratings.reduce((a, r) => a + r.stars, 0) / ratings.length : 0), [ratings]);
  const visible = showAll ? notes : notes.slice(-SHOW_NOTES);

  const send = async () => {
    if (!draft.trim() || busy) return;
    setBusy(true);
    const ok = await onNote(message, draft.trim());
    setBusy(false);
    if (ok) {
      setDraft("");
      setWriting(false);
      setShowAll(true);
    }
  };

  return (
    <div className="fb-card">
      <a href={url} target="_blank" rel="noopener noreferrer nofollow ugc" className="fb-image" aria-label={`Open ${domain}`}>
        {d.image && imgOk ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={d.image} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setImgOk(false)} />
        ) : (
          <FallbackArt title={d.title} domain={domain} />
        )}
      </a>

      <div className="px-4 pb-3.5 pt-3">
        <a href={url} target="_blank" rel="noopener noreferrer nofollow ugc" className="group block">
          <div className="text-[15px] font-semibold leading-snug group-hover:underline">{d.title || domain}</div>
          <div className="mono mt-0.5 flex items-center gap-1 text-[11px] text-ink-3">
            <LinkIcon size={11} />
            {domain}
          </div>
        </a>
        {message.body && <p className="fb-ask">{message.body}</p>}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Stars mine={isMine ? null : mine} avg={avg} readOnly={isMine} onRate={(n) => onRate(message, n)} />
          <span className="mono text-[11px] text-ink-3">
            {ratings.length ? `${avg.toFixed(1)} · ${ratings.length} ${ratings.length === 1 ? "rating" : "ratings"}` : "no ratings yet"}
            {isMine ? " · your card" : mine ? ` · you gave ${mine}` : ""}
          </span>
        </div>
      </div>

      {(notes.length > 0 || writing) && (
        <div className="fb-notes">
          {notes.length > SHOW_NOTES && !showAll && (
            <button type="button" className="text-link mono mb-2 text-[10.5px]" onClick={() => setShowAll(true)}>
              Show all {notes.length} notes
            </button>
          )}
          <ul className="space-y-2.5">
            {visible.map((n) => {
              const p = board.profiles.get(n.user_id);
              return (
                <li key={n.id} className="flex gap-2.5">
                  <HoverName userId={n.user_id}>
                    <Avatar profile={p} size={22} />
                  </HoverName>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5">
                      <HoverName userId={n.user_id} className="text-[12.5px] font-semibold hover:underline">
                        {p?.handle ?? "someone"}
                      </HoverName>
                      {n.user_id === message.user_id && <span className="mono text-[9.5px] tracking-wider text-ink-3">AUTHOR</span>}
                      <span className="mono text-[10px] text-ink-3">{clock(n.created_at)}</span>
                    </div>
                    <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink-2">{n.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="fb-foot">
        {writing ? (
          <div className="w-full">
            <textarea
              autoFocus
              rows={3}
              value={draft}
              maxLength={1000}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send();
                if (e.key === "Escape") setWriting(false);
              }}
              placeholder={isMine ? "Reply to the feedback..." : `What would you tell ${author?.handle ?? "them"}? Be kind, be specific.`}
              className="field resize-none"
              aria-label="Your feedback"
            />
            <div className="mt-2 flex items-center justify-between">
              <span className="mono text-[10px] text-ink-3">{draft.length}/1000</span>
              <span className="flex gap-2">
                <button type="button" className="text-link text-[12.5px]" onClick={() => setWriting(false)}>
                  Cancel
                </button>
                <FlipButton size="sm" label="Send" hoverLabel="Transmit" onClick={send} disabled={busy || !draft.trim()} />
              </span>
            </div>
          </div>
        ) : (
          <FlipButton
            size="sm"
            variant="ghost"
            label={isMine ? "Reply" : "Leave feedback"}
            hoverLabel={isMine ? "Write it" : "Write it"}
            onClick={() => setWriting(true)}
          />
        )}
        {!writing && notes.length > 0 && (
          <span className="mono text-[10.5px] text-ink-3">
            {notes.length} {notes.length === 1 ? "note" : "notes"}
          </span>
        )}
      </div>
    </div>
  );
}
