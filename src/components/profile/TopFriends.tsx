"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { backend } from "@/lib/backend";
import { PinoutError } from "@/lib/errors";
import type { Profile } from "@/lib/types";
import { Avatar, useToast } from "@/components/ui";
import { CloseIcon } from "@/components/Icons";

/* ---------------------------------------------------------------------------
   Top Friends: up to 8 people a member hand-picks for their profile.
   Follows stay private; this list only ever shows who someone chose to show.
   ------------------------------------------------------------------------- */

export const MAX_TOP_FRIENDS = 8;

const errText = (e: unknown, fallback: string) => (e instanceof PinoutError ? e.message : fallback);

/** The grid on a profile page: name on top, picture underneath, four across. */
export function TopFriendsGrid({ friends }: { friends: Profile[] }) {
  return (
    <ul className="tf-grid">
      {friends.map((p) => (
        <li key={p.id}>
          <Link href={`/u/${encodeURIComponent(p.handle ?? "")}`} className="tf-cell">
            <span className="tf-name">{p.handle}</span>
            {/* room above for the founder crown, on every cell so names stay in a line */}
            <span className="tf-av">
              <Avatar profile={p} size={64} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Grip() {
  return (
    <svg viewBox="0 0 10 16" width="10" height="16" fill="currentColor" aria-hidden="true">
      {[3, 8, 13].map((y) => (
        <g key={y}>
          <circle cx="2.5" cy={y} r="1.3" />
          <circle cx="7.5" cy={y} r="1.3" />
        </g>
      ))}
    </svg>
  );
}

/** Settings: pick, order and remove your top friends. Saves as you go. */
export function TopFriendsEditor({ userId }: { userId: string }) {
  const toast = useToast();
  const [picks, setPicks] = useState<Profile[] | null>(null);
  const [everyone, setEveryone] = useState<Profile[]>([]);
  const [following, setFollowing] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [drag, setDrag] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const picksRef = useRef(picks);
  picksRef.current = picks;

  useEffect(() => {
    backend.listTopFriends(userId).then(setPicks, () => setPicks([]));
    backend.listProfiles().then(setEveryone, () => {});
    backend.listFollowing().then((ids) => setFollowing(new Set(ids)), () => {});
  }, [userId]);

  const persist = async (next: Profile[]) => {
    try {
      await backend.setTopFriends(next.map((p) => p.id));
    } catch (e) {
      toast(errText(e, "Couldn't save your top friends. Try again."));
    }
  };

  const update = (next: Profile[]) => {
    setPicks(next);
    void persist(next);
  };

  const move = (from: number, to: number, save = true) => {
    setPicks((prev) => {
      if (!prev) return prev;
      const next = [...prev];
      const [p] = next.splice(from, 1);
      next.splice(to, 0, p);
      if (save) void persist(next);
      return next;
    });
  };

  // same pointer drag as the links editor: mouse, pen or finger on the grip
  const startDrag = (id: string) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const grip = e.currentTarget as HTMLElement;
    grip.setPointerCapture(e.pointerId);
    setDrag(id);
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      const items = [...(list.current?.querySelectorAll<HTMLElement>("li[data-key]") ?? [])];
      const from = items.findIndex((el) => el.dataset.key === id);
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
      if (moved && picksRef.current) void persist(picksRef.current);
    };
    grip.addEventListener("pointermove", onMove);
    grip.addEventListener("pointerup", onUp);
    grip.addEventListener("pointercancel", onUp);
  };

  const candidates = useMemo(() => {
    const picked = new Set((picks ?? []).map((p) => p.id));
    const term = q.trim().toLowerCase().replace(/^@/, "");
    return everyone
      .filter((p) => p.id !== userId && p.handle && !p.banned_at && !picked.has(p.id))
      .filter((p) => !term || p.handle!.toLowerCase().includes(term))
      .sort((a, b) => Number(following.has(b.id)) - Number(following.has(a.id)))
      .slice(0, term ? 12 : 8);
  }, [everyone, picks, q, following, userId]);

  if (!picks) return <div className="skeleton h-[120px] rounded-xl" />;
  const full = picks.length >= MAX_TOP_FRIENDS;

  return (
    <div className="space-y-3">
      {picks.length > 0 ? (
        <ul ref={list} className="space-y-1.5">
          {picks.map((p, i) => (
            <li key={p.id} data-key={p.id} className="tf-edit" data-dragging={drag === p.id ? "true" : undefined}>
              <button
                type="button"
                className="link-grip"
                aria-label={`Move ${p.handle}. Drag, or use the arrow keys.`}
                title="Drag to reorder"
                onPointerDown={startDrag(p.id)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowUp" && i > 0) {
                    e.preventDefault();
                    move(i, i - 1);
                  }
                  if (e.key === "ArrowDown" && i < picks.length - 1) {
                    e.preventDefault();
                    move(i, i + 1);
                  }
                }}
              >
                <Grip />
              </button>
              <span className="mono w-4 text-[11px] text-ink-3">{i + 1}</span>
              <Avatar profile={p} size={30} />
              <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">{p.handle}</span>
              <button type="button" className="icon-btn" aria-label={`Remove ${p.handle} from your top friends`} title="Remove" onClick={() => update(picks.filter((x) => x.id !== p.id))}>
                <CloseIcon size={14} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[12.5px] text-ink-3">Nobody yet. Your Friend Space stays hidden until you pick someone.</p>
      )}

      {full ? (
        <p className="text-[12.5px] text-ink-3">That&apos;s 8. Remove someone to make room. Yes, this is how friendships ended in 2006.</p>
      ) : (
        <div>
          <input
            className="field"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search members by handle"
            aria-label="Search members to add to your top friends"
          />
          {candidates.length > 0 && (
            <ul className="tf-pick mt-2">
              {candidates.map((p) => (
                <li key={p.id}>
                  <button type="button" className="tf-pick-btn" onClick={() => update([...picks, p])}>
                    <Avatar profile={p} size={24} />
                    <span className="min-w-0 flex-1 truncate">{p.handle}</span>
                    {following.has(p.id) && <span className="mono text-[10px] text-ink-3">you follow</span>}
                    <span className="mono text-[11px]" style={{ color: "var(--signal)" }}>
                      + add
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {q.trim() && candidates.length === 0 && <p className="mt-2 text-[12.5px] text-ink-3">No one by that handle.</p>}
        </div>
      )}
    </div>
  );
}
