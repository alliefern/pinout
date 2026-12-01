"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { backend } from "@/lib/backend";
import type { Room, Sponsor } from "@/lib/types";
import { FlipButton, Modal, useToast } from "../ui";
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
            className={`room-row group relative flex h-[36px] cursor-pointer items-center gap-2.5 rounded-lg px-2.5 transition-colors ${active ? "room-gold" : ""}`}
            style={active ? { background: "var(--surface)", boxShadow: "var(--shadow)" } : undefined}
            aria-current={active ? "true" : undefined}
            aria-label={`${r.slug}${n ? `, ${n} here` : ""}`}
          >
            <span className={active ? "text-[var(--gold)]" : "text-ink-3 group-hover:text-ink"}>
              <RoomIcon slug={r.slug} />
            </span>
            <span className={`flex-1 truncate text-[13.5px] ${active ? "font-semibold" : "text-ink-2 group-hover:text-ink"}`}>{r.slug}</span>
            {!active && (
              <span className="hidden group-hover:inline-flex">
                <FlipButton size="sm" variant="ghost" label="Join" hoverLabel="Plug in" tabIndex={-1} />
              </span>
            )}
            <span className={`flex items-center gap-1.5 ${!active ? "group-hover:hidden" : ""}`}>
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
  const [modal, setModal] = useState(false);
  const seen = useRef(new Set<string>());

  useEffect(() => {
    backend.listSponsors().then((s) => {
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
        <span className="mono rounded-[4px] border px-1 text-[9px] leading-[14px] text-ink-3" style={{ borderColor: "var(--line)" }}>
          AD
        </span>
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
      ) : (
        <div className="skeleton h-[54px]" />
      )}
      <button type="button" onClick={() => setModal(true)} className="text-link mono mt-1.5 px-0.5 text-[10.5px]">
        Sponsor this spot -&gt;
      </button>
      {modal && <SponsorModal onClose={() => setModal(false)} />}
    </div>
  );
}

function SponsorModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({ tool_name: "", url: "", pitch: "", email: "" });
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const valid = useMemo(
    () => form.tool_name.trim() && /^https?:\/\/\S+\.\S+/.test(form.url) && form.pitch.trim() && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email),
    [form],
  );
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <Modal open onClose={onClose} label="Sponsor this spot">
      <div className="p-6">
        <h2 className="pr-8 text-[19px]">Put your tool on the board.</h2>
        <p className="mt-1.5 text-[13px] text-ink-2">
          Get in front of AI builders shipping daily. One clean, text-first card in the sidebar. No ugly banners, no popups.
        </p>
        {done ? (
          <p className="mono mt-6 text-[12px]">Got it. We&apos;ll be in touch.</p>
        ) : (
          <form
            className="mt-5 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!valid) return;
              setBusy(true);
              try {
                await backend.createSponsorInquiry(form);
                setDone(true);
              } catch {
                toast("Couldn't send. Try again.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <div>
              <label className="label" htmlFor="sp-name">Tool name</label>
              <input id="sp-name" className="field" value={form.tool_name} onChange={set("tool_name")} maxLength={60} />
            </div>
            <div>
              <label className="label" htmlFor="sp-url">URL</label>
              <input id="sp-url" className="field" value={form.url} onChange={set("url")} placeholder="https://" maxLength={300} />
            </div>
            <div>
              <label className="label" htmlFor="sp-pitch">1-line pitch</label>
              <input id="sp-pitch" className="field" value={form.pitch} onChange={set("pitch")} maxLength={65} />
              <div className="mono mt-1 text-right text-[10px] text-ink-3">{form.pitch.length}/65</div>
            </div>
            <div>
              <label className="label" htmlFor="sp-email">Contact email</label>
              <input id="sp-email" type="email" className="field" value={form.email} onChange={set("email")} />
            </div>
            <div className="flex justify-end pt-2">
              <FlipButton type="submit" label="Request a slot" hoverLabel="Let's talk ->" disabled={!valid || busy} />
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
