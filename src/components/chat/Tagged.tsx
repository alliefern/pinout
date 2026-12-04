"use client";

import type { Message, Profile, Room } from "@/lib/types";
import { stripCode } from "@/lib/commands";
import { ago } from "@/lib/time";
import { Avatar } from "../ui";

/* ---------------------------------------------------------------------------
   "Tagged you": every message that @'s you from the last 7 days, across all
   rooms. Unread ones stay marked until you open them, so a tag can't get
   buried under everyone else's chatter. What you've opened is remembered in
   this browser (localStorage), nothing new is stored on the server.
   ------------------------------------------------------------------------- */

const MAX_SEEN = 400;
const seenKey = (uid: string) => `goneshipping-tags-seen-${uid}`;

export function readSeenTags(uid: string): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(seenKey(uid)) || "[]");
    return new Set(Array.isArray(raw) ? raw.map(String) : []);
  } catch {
    return new Set();
  }
}

export function writeSeenTags(uid: string, seen: Set<string>) {
  try {
    localStorage.setItem(seenKey(uid), JSON.stringify([...seen].slice(-MAX_SEEN)));
  } catch {}
}

export function TaggedYou({
  items,
  seen,
  profiles,
  rooms,
  onOpen,
  onMarkAll,
}: {
  items: Message[];
  seen: Set<string>;
  profiles: Map<string, Profile>;
  rooms: Room[];
  onOpen: (m: Message) => void;
  onMarkAll: () => void;
}) {
  if (!items.length) return null;
  const unread = items.filter((m) => !seen.has(m.id)).length;
  // unread first, then newest
  const shown = [...items]
    .sort((a, b) => Number(seen.has(a.id)) - Number(seen.has(b.id)) || b.created_at.localeCompare(a.created_at))
    .slice(0, 6);
  return (
    <section aria-label={`Tagged you${unread ? `, ${unread} unread` : ""}`}>
      <div className="mb-1.5 flex items-center justify-between px-0.5">
        <span className="micro flex items-center gap-1.5">
          <span className="mono text-[12px] leading-none" aria-hidden="true">
            @
          </span>
          Tagged you
          {unread > 0 && <span className="tag-count">{unread}</span>}
        </span>
        {unread > 0 && (
          <button type="button" className="text-link mono text-[10px]" onClick={onMarkAll}>
            mark all read
          </button>
        )}
      </div>
      <ul className="space-y-1">
        {shown.map((m) => {
          const who = profiles.get(m.user_id);
          const room = rooms.find((r) => r.id === m.room_id);
          const isNew = !seen.has(m.id);
          return (
            <li key={m.id}>
              <button type="button" className="needs-row" data-unread={isNew ? "true" : undefined} onClick={() => onOpen(m)}>
                <Avatar profile={who} size={22} />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-[12.5px] leading-snug ${isNew ? "font-semibold" : "text-ink-2"}`}>
                    {stripCode(m.body) || "code snippet"}
                  </span>
                  <span className="mono block truncate text-[10px] text-ink-3">
                    {who?.handle ?? "someone"} · #{room?.slug ?? "room"} · {ago(m.created_at)}
                  </span>
                </span>
                {isNew && <span className="release-dot flex-none" aria-label="Unread" />}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
