"use client";

import { useEffect, useRef, useState } from "react";
import { COPY } from "@/lib/constants";
import { countdown } from "@/lib/time";
import type { Profile, Sprint } from "@/lib/types";
import { CloseIcon } from "../Icons";
import { Avatar, FlipButton } from "../ui";
import { HoverName } from "./HoverName";

/** Shared /sprint countdown pinned to the top of the room. */
export function SprintBar({
  sprint,
  meId,
  profiles,
  onJoin,
  onComplete,
}: {
  sprint: Sprint;
  meId: string;
  profiles: Map<string, Profile>;
  onJoin: () => void;
  onComplete: (s: Sprint) => void;
}) {
  const [now, setNow] = useState(Date.now());
  const done = useRef(false);
  const end = new Date(sprint.ends_at).getTime();
  const left = end - now;
  const total = sprint.minutes * 60_000;

  useEffect(() => {
    done.current = false;
  }, [sprint.id]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (left <= 0 && !done.current) {
      done.current = true;
      onComplete(sprint);
    }
  }, [left, onComplete, sprint]);

  if (left <= 0) return null;
  const joined = sprint.participants.includes(meId);

  return (
    <div className="relative flex items-center gap-3 overflow-hidden border-b px-4 py-2 sm:px-5" style={{ borderColor: "var(--line)", background: "var(--surface-2)" }}>
      <span
        className="absolute bottom-0 left-0 h-px"
        style={{ width: `${Math.max(0, Math.min(100, (left / total) * 100))}%`, background: "var(--copper)" }}
      />
      <span className="mono text-[10px] tracking-[0.14em] text-ink-3">SPRINT</span>
      <span className="mono text-[15px] font-semibold tabular-nums">{countdown(left)}</span>
      <span className="flex -space-x-1.5">
        {sprint.participants.slice(0, 8).map((id) => (
          <HoverName key={id} userId={id}>
            <span className="block rounded-full" style={{ boxShadow: "0 0 0 2px var(--surface-2)" }}>
              <Avatar profile={profiles.get(id)} size={20} />
            </span>
          </HoverName>
        ))}
      </span>
      {sprint.participants.length > 8 && <span className="mono text-[10.5px] text-ink-3">+{sprint.participants.length - 8}</span>}
      <span className="ml-auto">
        {joined ? (
          <span className="mono text-[10.5px] text-ink-3">locked in</span>
        ) : (
          <FlipButton size="sm" label="Join" hoverLabel="Lock in" onClick={onJoin} />
        )}
      </span>
    </div>
  );
}

/** Daily "Currently wiring" check-in, top of the default room (#lounge). */
export function CheckInBar({ onSubmit, onDismiss }: { onSubmit: (note: string) => void; onDismiss: () => void }) {
  const [v, setV] = useState("");
  return (
    <div className="checkin-bar flex items-center gap-2 border-b px-4 py-2 sm:px-5">
      <form
        className="flex flex-1 items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (v.trim()) onSubmit(v.trim());
        }}
      >
        <span className="led flex-none" data-on="true" aria-hidden="true" />
        <label htmlFor="checkin" className="flex-none text-[13px] font-semibold max-[420px]:hidden">
          {COPY.checkin}
        </label>
        <input
          id="checkin"
          value={v}
          onChange={(e) => setV(e.target.value)}
          maxLength={80}
          placeholder={typeof window !== "undefined" && window.innerWidth <= 420 ? COPY.checkin : "one line"}
          className="checkin-input min-w-0 flex-1 bg-transparent text-[16px] outline-none sm:text-[13px]"
          autoComplete="off"
        />
      </form>
      <button className="checkin-close icon-btn h-6 w-6" onClick={onDismiss} aria-label="Dismiss">
        <CloseIcon size={12} />
      </button>
    </div>
  );
}
