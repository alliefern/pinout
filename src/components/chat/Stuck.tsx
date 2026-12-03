"use client";

import { useMemo, useState } from "react";
import type { Message, Profile, Room } from "@/lib/types";
import { stripCode } from "@/lib/commands";
import { ago } from "@/lib/time";
import { Avatar, FlipButton, Modal } from "../ui";
import { CheckIcon, LifebuoyIcon } from "../Icons";

/* ---------------------------------------------------------------------------
   "I'm stuck": flag your own message, it sits in "Needs a hand" until you
   mark it solved, and solving means naming at least one person who helped.
   ------------------------------------------------------------------------- */

export const STUCK_DAYS = 7;
export const isOpenStuck = (m: Message) =>
  Boolean(m.stuck_at && !m.unstuck_at && !m.deleted_at && Date.now() - new Date(m.stuck_at).getTime() < STUCK_DAYS * 86_400_000);

/** Sidebar list of open stuck posts. Click one to jump to it. */
export function NeedsHand({
  items,
  profiles,
  rooms,
  meId,
  onOpen,
}: {
  items: Message[];
  profiles: Map<string, Profile>;
  rooms: Room[];
  meId: string;
  onOpen: (m: Message) => void;
}) {
  if (!items.length) return null;
  return (
    <section aria-label="Needs a hand">
      <div className="mb-1.5 flex items-center justify-between px-0.5">
        <span className="micro flex items-center gap-1.5">
          <LifebuoyIcon size={12} />
          Needs a hand
        </span>
        <span className="mono text-[10px] text-ink-3">{items.length}</span>
      </div>
      <ul className="space-y-1">
        {items.slice(0, 6).map((m) => {
          const who = profiles.get(m.user_id);
          const room = rooms.find((r) => r.id === m.room_id);
          return (
            <li key={m.id}>
              <button type="button" className="needs-row" onClick={() => onOpen(m)}>
                <Avatar profile={who} size={22} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] leading-snug">{stripCode(m.body) || "code snippet"}</span>
                  <span className="mono block truncate text-[10px] text-ink-3">
                    {m.user_id === meId ? "you" : who?.handle ?? "someone"} · #{room?.slug ?? "room"} · {ago(m.stuck_at!)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** "Who got you unstuck?" Repliers come pre-ticked; anyone else can be added. At least one is required. */
export function SolveModal({
  message,
  messages,
  profiles,
  meId,
  onSolve,
  onWithdraw,
  onClose,
}: {
  message: Message;
  messages: Message[];
  profiles: Map<string, Profile>;
  meId: string;
  onSolve: (ids: string[]) => Promise<void>;
  onWithdraw: () => Promise<void>;
  onClose: () => void;
}) {
  const repliers = useMemo(() => {
    const ids: string[] = [];
    messages.forEach((x) => {
      if (x.reply_to === message.id && x.user_id !== meId && !x.deleted_at && !ids.includes(x.user_id)) ids.push(x.user_id);
    });
    return ids;
  }, [messages, message.id, meId]);
  const [picked, setPicked] = useState<string[]>(repliers);
  const [extra, setExtra] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);

  const candidates = [...repliers, ...extra.filter((id) => !repliers.includes(id))];
  const matches = q.trim()
    ? [...profiles.values()]
        .filter((p) => p.handle && p.id !== meId && !candidates.includes(p.id) && !p.banned_at && p.handle.toLowerCase().includes(q.trim().toLowerCase()))
        .slice(0, 5)
    : [];
  const toggle = (id: string) => setPicked((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id].slice(0, 10)));
  const add = (id: string) => {
    setExtra((e) => [...e, id]);
    setPicked((s) => [...s, id].slice(0, 10));
    setQ("");
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} width={440} label="Who got you unstuck?">
      <div className="p-6">
        <h2 className="orient-title">Who got you unstuck?</h2>
        <p className="mt-1 line-clamp-2 text-[13px] text-ink-3">&ldquo;{stripCode(message.body) || "your post"}&rdquo;</p>

        <ul className="mt-4 space-y-1">
          {candidates.map((id) => {
            const p = profiles.get(id);
            const on = picked.includes(id);
            return (
              <li key={id}>
                <button type="button" className="helper-row" data-on={on ? "true" : undefined} onClick={() => toggle(id)} aria-pressed={on}>
                  <Avatar profile={p} size={26} />
                  <span className="flex-1 truncate text-left text-[13.5px] font-medium">{p?.handle ?? "someone"}</span>
                  <span className="helper-check" aria-hidden="true">
                    {on && <CheckIcon size={12} />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="relative mt-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={candidates.length ? "Add someone else" : "Search for who helped"}
            className="field w-full text-[16px] sm:text-[13.5px]"
            aria-label="Search people"
          />
          {matches.length > 0 && (
            <ul className="helper-results">
              {matches.map((p) => (
                <li key={p.id}>
                  <button type="button" className="helper-row" onClick={() => add(p.id)}>
                    <Avatar profile={p} size={22} />
                    <span className="flex-1 truncate text-left text-[13px]">{p.handle}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-6 flex items-center justify-between gap-3">
          <button type="button" className="text-[12.5px] text-ink-3 hover:text-ink-2 disabled:opacity-50" disabled={busy} onClick={() => run(onWithdraw)}>
            Sorted it myself
          </button>
          <FlipButton
            variant="primary"
            label={picked.length ? `Unstuck by ${picked.length}` : "Pick who helped"}
            hoverLabel="Send the thanks"
            disabled={!picked.length || busy}
            onClick={() => run(() => onSolve(picked))}
          />
        </div>
      </div>
    </Modal>
  );
}
