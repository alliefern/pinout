"use client";

import { toolLabel } from "@/apps/registry";
import type { Profile } from "@/lib/types";
import { Avatar, Flag } from "../ui";
import { HoverName } from "./HoverName";
import { useBoard } from "./BoardContext";

function Row({ p, dim, elsewhere }: { p: Profile; dim?: boolean; elsewhere?: boolean }) {
  const board = useBoard();
  const idle = board.presence.get(p.id)?.idle;
  // in an app but still counted in their room: say where they are
  const away = dim ? null : toolLabel(board.presence.get(p.id)?.app);
  return (
    <HoverName userId={p.id} className="block w-full">
      <span
        className="flex items-center gap-2.5 rounded-lg px-2 py-1.5"
        style={dim ? { opacity: 0.55 } : undefined}
      >
        <span className="relative">
          <Avatar profile={p} size={24} />
          {!dim && (
            <span
              className="absolute -bottom-0.5 -right-0.5 h-[9px] w-[9px] rounded-full"
              style={{
                background: idle ? "var(--led-off)" : "var(--led-on)",
                boxShadow: "0 0 0 2px var(--bg)",
              }}
            />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="name-text truncate text-[13px] font-medium">{p.handle}</span>
            <Flag code={p.country} size={9} />
          </span>
          {away ? (
            <span className="mono block truncate text-[10px] text-ink-3" title={p.status ?? undefined}>
              <span className="roster-away">in {away}</span>
              {p.status ? ` · ${p.status}` : ""}
            </span>
          ) : (
            <span className="mono block truncate text-[10px] text-ink-3">{p.status}</span>
          )}
        </span>
        {elsewhere && <span className="led" data-on="true" title="Online in another room" />}
      </span>
    </HoverName>
  );
}

export function Roster() {
  const board = useBoard();
  const all = [...board.profiles.values()].filter((p) => p.handle && !p.banned_at);
  const here = all.filter((p) => board.presence.get(p.id)?.room_id === board.roomId);
  const rest = all
    .filter((p) => board.presence.get(p.id)?.room_id !== board.roomId)
    .sort((a, b) => Number(Boolean(board.presence.get(b.id))) - Number(Boolean(board.presence.get(a.id))));

  return (
    <div className="space-y-5">
      <section>
        <div className="micro mb-1.5 px-2">Online · {here.length}</div>
        <div className="space-y-px">
          {here.map((p) => (
            <Row key={p.id} p={p} />
          ))}
        </div>
      </section>
      <section>
        <div className="micro mb-1.5 px-2">Offline · {rest.length}</div>
        <div className="space-y-px">
          {rest.slice(0, 60).map((p) => (
            <Row key={p.id} p={p} dim elsewhere={Boolean(board.presence.get(p.id))} />
          ))}
        </div>
      </section>
    </div>
  );
}
