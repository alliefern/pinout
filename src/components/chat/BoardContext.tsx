"use client";

import { createContext, useContext } from "react";
import type { PresenceState, Profile, Room } from "@/lib/types";

export interface BoardCtx {
  me: Profile;
  profiles: Map<string, Profile>;
  presence: Map<string, PresenceState>;
  rooms: Room[];
  roomId: string;
}

export const BoardContext = createContext<BoardCtx | null>(null);

export function useBoard() {
  const ctx = useContext(BoardContext);
  if (!ctx) throw new Error("useBoard outside BoardContext");
  return ctx;
}

export function presenceInfo(ctx: BoardCtx, userId: string) {
  const p = ctx.presence.get(userId);
  return {
    online: Boolean(p),
    idle: Boolean(p?.idle),
    roomSlug: p?.room_id ? ctx.rooms.find((r) => r.id === p.room_id)?.slug ?? null : null,
    /** shell tool they're in instead of chat ("characters", "prompts"...), or null */
    app: p?.app ?? null,
  };
}
