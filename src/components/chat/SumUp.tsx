"use client";

import { useEffect, useState } from "react";
import { backend } from "@/lib/backend";
import { toPinoutError } from "@/lib/errors";
import type { Profile, SumUpResult } from "@/lib/types";
import { Avatar, Modal, useToast } from "../ui";

/** Glowing pill. Glows only when there's something to read. */
export function SumUpPill({ posts, people, onClick }: { posts: number; people: number; onClick: () => void }) {
  const quiet = posts === 0;
  return (
    <button
      type="button"
      className="sumup"
      data-quiet={quiet ? "true" : undefined}
      onClick={onClick}
      aria-label={quiet ? "Sum up: nothing new from people you follow" : `Sum up ${posts} posts from ${people} people you follow`}
    >
      <span>Sum up</span>
      {!quiet && <span className="sumup-count">{posts > 99 ? "99+" : posts}</span>}
    </button>
  );
}

export function SumUpModal({ open, onClose, profiles }: { open: boolean; onClose: () => void; profiles: Map<string, Profile> }) {
  const toast = useToast();
  const [data, setData] = useState<SumUpResult | null>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setData(null);
    backend
      .sumUp()
      .then((r) => live && setData(r))
      .catch((e) => {
        if (!live) return;
        toast(toPinoutError(e).message);
        onClose();
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const byHandle = new Map([...profiles.values()].filter((p) => p.handle).map((p) => [p.handle!.toLowerCase(), p]));

  return (
    <Modal open={open} onClose={onClose} width={520} label="Sum up">
      <div className="p-6">
        <h2 className="pr-8 text-[19px] leading-snug">
          No, there is too much.
          <br />
          <span className="text-ink-3">Let me sum up.</span>
        </h2>

        {!data ? (
          <div className="mt-6 space-y-4" aria-busy="true" aria-label="Summing up">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex gap-3">
                <div className="skeleton h-[28px] w-[28px] flex-none rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <div className="skeleton h-3 w-20" />
                  <div className="skeleton h-3" style={{ width: `${88 - i * 14}%` }} />
                </div>
              </div>
            ))}
          </div>
        ) : data.empty ? (
          <p className="mt-5 text-[14px] text-ink-2">Quiet day. Nobody you follow posted in the last 24 hours.</p>
        ) : (
          <>
            {data.headline && <p className="mt-4 text-[14px] text-ink-2">{data.headline}</p>}
            <ul className="mt-5 space-y-4">
              {data.people.map((p) => {
                const prof = byHandle.get(p.handle.toLowerCase());
                return (
                  <li key={p.handle} className="flex gap-3">
                    <Avatar profile={prof ?? { handle: p.handle, avatar_url: null, pin: 0 }} size={28} />
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold">{p.handle}</div>
                      <p className="mt-0.5 text-[13.5px] leading-[1.5] text-ink-2">{p.summary}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="mono mt-6 text-[10.5px] text-ink-3">
              {data.count} {data.count === 1 ? "post" : "posts"} · last 24 hours ·{" "}
              {data.ai ? "summarized by Claude" : "AI summary unavailable, so here’s the raw rundown"}
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}
