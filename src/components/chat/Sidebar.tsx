"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { backend } from "@/lib/backend";
import type { Room, Sponsor } from "@/lib/types";
import { ArrowRightIcon } from "../Icons";
import { RoomIcon } from "../RoomIcons";

export function RoomList({
  rooms,
  roomId,
  counts,
  pulses,
  onJoin,
}: {
  rooms: Room[];
  roomId: string;
  counts: Map<string, number>;
  pulses: Map<string, number>;
  onJoin: (id: string) => void;
}) {
  return (
    <nav className="space-y-px" aria-label="Rooms">
      {rooms.map((r) => {
        const active = r.id === roomId;
        const n = counts.get(r.id) ?? 0;
        return (
          <div
            key={r.id}
            role="button"
            tabIndex={0}
            onClick={() => !active && onJoin(r.id)}
            onKeyDown={(e) => e.key === "Enter" && !active && onJoin(r.id)}
            className={`room-row group relative flex h-[36px] cursor-pointer items-center gap-2.5 rounded-lg px-2.5 ${active ? "room-gold" : ""}`}
            style={active ? { background: "var(--surface)", boxShadow: "var(--shadow)" } : undefined}
            aria-current={active ? "true" : undefined}
            aria-label={`${r.slug}${n ? `, ${n} here` : ""}`}
          >
            <span className={active ? "text-[var(--gold)]" : "text-ink-3 group-hover:text-ink"}>
              <RoomIcon slug={r.slug} />
            </span>
            <span className={`flex-1 truncate text-[13.5px] ${active ? "font-semibold" : "text-ink-2 group-hover:text-ink"}`}>{r.slug}</span>
            <span className="flex items-center gap-1.5">
              <span className="mono text-[10.5px] tabular-nums text-ink-3">{n || ""}</span>
              <span className="led" data-on={n > 0} data-pulse={pulses.has(r.id) ? "true" : undefined} key={pulses.get(r.id)} />
            </span>
          </div>
        );
      })}
    </nav>
  );
}

export function VoteBoxButton({ onOpen, refreshKey }: { onOpen: () => void; refreshKey?: unknown }) {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    backend.listIdeas().then((l) => setCount(l.filter((i) => i.status === "open").length));
  }, [refreshKey]);
  return (
    <>
      <button
        type="button"
        onClick={onOpen}
        className="group flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-[border-color,box-shadow,transform] hover:-translate-y-px hover:border-[var(--ink-2)] active:translate-y-0"
        style={{ borderColor: "var(--line-strong)", background: "var(--surface)", boxShadow: "var(--shadow)" }}
        aria-haspopup="dialog"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="text-[13px] font-semibold">Vote Box</span>
            {count !== null && count > 0 && (
              <span className="mono rounded-[4px] border px-1 text-[9.5px] leading-[15px] text-ink-3" style={{ borderColor: "var(--line)" }}>
                {count}
              </span>
            )}
          </span>
          <span className="block text-[11.5px] text-ink-3">Pitch a room or feature. Vote on the rest.</span>
        </span>
        <span
          className="flex h-7 w-7 flex-none items-center justify-center rounded-md border transition-colors group-hover:border-[var(--ink)] group-hover:bg-[var(--ink)] group-hover:text-[var(--bg)]"
          style={{ borderColor: "var(--line-strong)" }}
        >
          <ArrowRightIcon size={13} />
        </span>
      </button>
    </>
  );
}

/* ---------------- "On the Board" sponsor widget ---------------- */
function SponsorIcon({ s }: { s: Sponsor }) {
  if (s.icon_url)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={s.icon_url} alt="" width={28} height={28} className="h-7 w-7 flex-none rounded-[7px] object-cover" />;
  return (
    <span
      className="display flex h-7 w-7 flex-none items-center justify-center rounded-[7px] text-[13px]"
      style={{ background: "var(--ink)", color: "var(--bg)" }}
      aria-hidden="true"
    >
      {s.name.slice(0, 1)}
    </span>
  );
}

export function SponsorWidget() {
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [idx, setIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const seen = useRef(new Set<string>());

  useEffect(() => {
    backend.listSponsors().then((s) => {
      setLoaded(true);
      setSponsors(s);
      setIdx(Math.floor(Math.random() * Math.max(1, s.length)));
    });
  }, []);

  useEffect(() => {
    if (sponsors.length < 2) return;
    const t = window.setInterval(() => {
      setIdx((i) => {
        if (sponsors.length < 2) return i;
        let n = i;
        while (n === i) n = Math.floor(Math.random() * sponsors.length);
        return n;
      });
    }, 90_000);
    return () => window.clearInterval(t);
  }, [sponsors.length]);

  const current = sponsors[idx];
  useEffect(() => {
    if (!current) return;
    const key = `${current.id}:${idx}:${Math.floor(Date.now() / 90_000)}`;
    if (seen.current.has(key)) return;
    seen.current.add(key);
    backend.trackSponsor(current.id, "impression");
  }, [current, idx]);

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between px-0.5">
        <span className="micro">Recommended</span>
        {current && (
          <span
            className="mono rounded-[4px] border px-1 text-[9px] leading-[14px] text-ink-3"
            style={{ borderColor: "var(--line)" }}
            title={current.house ? "Made by the Gone Shipping team. Not a paid ad." : "Paid placement"}
          >
            {current.house ? "OURS" : "AD"}
          </span>
        )}
      </div>
      {current ? (
        <a
          href={current.url}
          target="_blank"
          rel="noopener sponsored"
          onClick={() => backend.trackSponsor(current.id, "click")}
          className="flex items-center gap-2.5 rounded-lg border p-2.5 transition-colors hover:border-[var(--line-strong)]"
          style={{ borderColor: "var(--line)", background: "var(--surface)" }}
        >
          <SponsorIcon s={current} />
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-semibold">{current.name}</span>
            <span className="block text-[11.5px] leading-snug text-ink-3">{current.description.slice(0, 65)}</span>
          </span>
        </a>
      ) : loaded ? (
        // nobody's sponsoring right now: say so, and point at the page
        <Link
          href="/sponsor"
          className="flex items-center gap-2.5 rounded-lg border border-dashed p-2.5 transition-colors hover:border-[var(--line-strong)]"
          style={{ borderColor: "var(--line-strong)" }}
        >
          <span className="display flex h-7 w-7 flex-none items-center justify-center rounded-[7px] text-[13px] text-ink-3" style={{ border: "1px dashed var(--line-strong)" }} aria-hidden="true">
            +
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-semibold">Your tool here</span>
            <span className="block text-[11.5px] leading-snug text-ink-3">Reach people who build with AI.</span>
          </span>
        </Link>
      ) : (
        <div className="skeleton h-[54px]" />
      )}
      <Link href="/sponsor" className="text-link mono mt-1.5 inline-block px-0.5 text-[10.5px]">
        Sponsor this spot -&gt;
      </Link>
    </div>
  );
}


/** Sidebar link to the member-run prompt library. */
export function PromptLibraryLink() {
  return (
    <Link
      href="/prompts"
      className="group flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-[border-color,box-shadow,transform] hover:-translate-y-px hover:border-[var(--ink-2)] active:translate-y-0"
      style={{ borderColor: "var(--line-strong)", background: "var(--surface)", boxShadow: "var(--shadow)" }}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold">Prompt library</span>
        <span className="block text-[11.5px] text-ink-3">Steal the crew&apos;s best prompts.</span>
      </span>
      <span
        className="flex h-7 w-7 flex-none items-center justify-center rounded-md border transition-colors group-hover:border-[var(--ink)] group-hover:bg-[var(--ink)] group-hover:text-[var(--bg)]"
        style={{ borderColor: "var(--line-strong)" }}
      >
        <ArrowRightIcon size={13} />
      </span>
    </Link>
  );
}
