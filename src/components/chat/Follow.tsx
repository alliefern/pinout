"use client";

import { createContext, useContext } from "react";
import { CheckIcon, PlusIcon } from "../Icons";

export interface FollowCtxT {
  meId: string;
  following: Set<string>;
  toggle: (userId: string) => void;
}

export const FollowContext = createContext<FollowCtxT | null>(null);
export const useFollow = () => useContext(FollowContext);

/** The little "+" next to a name. Turns into a check once you follow. */
export function FollowPlus({ userId, handle }: { userId: string; handle?: string | null }) {
  const ctx = useFollow();
  if (!ctx || userId === ctx.meId) return null;
  const on = ctx.following.has(userId);
  return (
    <button
      type="button"
      className="follow-plus"
      data-on={on ? "true" : undefined}
      onClick={(e) => {
        e.stopPropagation();
        ctx.toggle(userId);
      }}
      aria-pressed={on}
      aria-label={on ? `Unfollow ${handle ?? ""}` : `Follow ${handle ?? ""}`}
      data-tip={on ? "Following" : "Follow"}
    >
      {on ? <CheckIcon size={10} /> : <PlusIcon size={10} />}
    </button>
  );
}

/** Full button for hover cards and profile pages. */
export function FollowButton({ userId }: { userId: string }) {
  const ctx = useFollow();
  if (!ctx || userId === ctx.meId) return null;
  const on = ctx.following.has(userId);
  return (
    <button type="button" className="follow-btn" data-on={on ? "true" : undefined} onClick={() => ctx.toggle(userId)} aria-pressed={on}>
      <span className="follow-btn-idle">{on ? "Following" : "Follow"}</span>
      {on && <span className="follow-btn-hover">Unfollow</span>}
    </button>
  );
}
