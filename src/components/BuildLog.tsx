"use client";

import { useState } from "react";
import type { BuildLogEntry, FeedbackData, Reaction } from "@/lib/types";
import { STAMPS } from "@/lib/constants";
import { CloseIcon, STAMP_ICONS } from "./Icons";
import { MessageText } from "./chat/MessageParts";

const KIND_LABEL = { ship: "SHIPPED", feedback: "FEEDBACK", checkin: "WIRING" } as const;
const PAGE = 12;

function day(at: string) {
  const d = new Date(at);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}

/**
 * A profile's public timeline: ships, feedback cards and daily check-ins,
 * newest first, drawn as one trace with a pad per entry.
 */
export function BuildLog({
  entries,
  reactions,
  isOwner,
  onDeleteCheckin,
}: {
  entries: BuildLogEntry[];
  reactions: Reaction[];
  isOwner: boolean;
  onDeleteCheckin: (id: string) => void;
}) {
  const [shown, setShown] = useState(PAGE);

  if (entries.length === 0) {
    return <p className="mono py-6 text-center text-[11.5px] text-ink-3">Nothing logged yet. Ships, feedback cards and check-ins land here.</p>;
  }

  return (
    <>
      <ol className="buildlog">
        {entries.slice(0, shown).map((e) => {
          const key = e.kind === "checkin" ? `c-${e.id}` : e.message.id;
          return (
            <li key={key} className="buildlog-item" data-kind={e.kind}>
              <span className="buildlog-pad" aria-hidden="true" />
              <div className="flex items-baseline gap-2">
                <span className="buildlog-kind mono">{KIND_LABEL[e.kind]}</span>
                <time className="mono text-[10.5px] text-ink-3" dateTime={e.at}>
                  {day(e.at)}
                </time>
                {isOwner && e.kind === "checkin" && (
                  <button
                    type="button"
                    className="buildlog-del icon-btn ml-auto h-6 w-6"
                    onClick={() => onDeleteCheckin(e.id)}
                    aria-label="Remove this check-in from your log"
                    title="Remove from log"
                  >
                    <CloseIcon size={12} />
                  </button>
                )}
              </div>
              <div className="mt-1 text-[14px] leading-snug" style={{ color: "var(--ink)" }}>
                {e.kind === "checkin" ? (
                  e.note
                ) : e.kind === "feedback" ? (
                  <FeedbackLine data={e.message.data as FeedbackData} body={e.message.body} />
                ) : e.message.body ? (
                  <MessageText text={e.message.body} />
                ) : (
                  "Shipped."
                )}
              </div>
              {e.kind !== "checkin" && <Stamps reactions={reactions.filter((r) => r.message_id === e.message.id)} />}
            </li>
          );
        })}
      </ol>
      {entries.length > shown && (
        <button type="button" className="mono mt-2 w-full py-2 text-[11.5px] text-ink-3 hover:text-ink-2" onClick={() => setShown((n) => n + PAGE)}>
          Show more
        </button>
      )}
    </>
  );
}

function FeedbackLine({ data, body }: { data: FeedbackData; body: string }) {
  let host = data?.domain;
  try {
    host ||= new URL(data.url).host.replace(/^www\./, "");
  } catch {}
  return (
    <>
      <a href={data?.url} target="_blank" rel="noopener noreferrer nofollow" className="font-medium underline decoration-[var(--line)] underline-offset-2 hover:decoration-current">
        {data?.title || host || "A project"}
      </a>
      {host && data?.title && <span className="mono ml-1.5 text-[11px] text-ink-3">{host}</span>}
      {body && <p className="mt-0.5 text-[13px] text-ink-2">{body}</p>}
    </>
  );
}

function Stamps({ reactions }: { reactions: Reaction[] }) {
  const chips = STAMPS.map((s) => ({ s, n: reactions.filter((r) => r.stamp === s.id).length })).filter((x) => x.n > 0);
  if (!chips.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1">
      {chips.map(({ s, n }) => {
        const Icon = STAMP_ICONS[s.id];
        return (
          <span key={s.id} className="stamp-chip" data-tip={s.label}>
            <Icon size={13} />
            {n}
          </span>
        );
      })}
    </div>
  );
}
