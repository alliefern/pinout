"use client";

import { memo, useEffect, useRef, useState } from "react";
import { clock } from "@/lib/time";
import { stripCode } from "@/lib/commands";
import type { FeedbackNote, FeedbackRating, Message, PollVote, Profile, Reaction, Stamp } from "@/lib/types";
import { FeedbackCard } from "./FeedbackCard";
import { BanIcon, ReplyIcon, StampIcon, TrashIcon } from "../Icons";
import { Avatar, Flag } from "../ui";
import { HoverName } from "./HoverName";
import { FollowPlus } from "./Follow";
import { AttachmentView, LinkCards, PollBody, PromptBody, MessageText, ShipBody, StampPicker, StampRow } from "./MessageParts";

export interface MessageItemProps {
  message: Message;
  author: Profile | undefined;
  replyTarget: Message | null;
  replyAuthor: Profile | undefined;
  reactions: Reaction[];
  votes: PollVote[];
  fbRatings: FeedbackRating[];
  fbNotes: FeedbackNote[];
  onRate: (m: Message, stars: number) => void;
  onNote: (m: Message, body: string) => Promise<boolean>;
  meId: string;
  isAdmin: boolean;
  compact: boolean;
  flash: boolean;
  onReply: (m: Message) => void;
  onReact: (m: Message, s: Stamp, on: boolean) => void;
  onJump: (id: string) => void;
  onDelete: (m: Message) => void;
  onBan: (userId: string) => void;
  /** how hard this message lands when it arrives */
  bump?: "soft" | "hard";
  /** the message right below; when it lands, this one gets nudged */
  hitById?: string;
  hitByAt?: string;
  hitHard?: boolean;
}

const EASE = "cubic-bezier(0.25, 0.8, 0.3, 1)";
// Micro motion only: a few pixels, under half a second.
const LAND = {
  soft: [
    { opacity: 0, transform: "translateY(9px) scale(0.97)" },
    { opacity: 1, transform: "translateY(-1.5px) scale(1)", offset: 0.55 },
    { opacity: 1, transform: "none" },
  ],
  hard: [
    { opacity: 0, transform: "translateY(12px) scale(0.96)" },
    { opacity: 1, transform: "translateY(-3.5px) scaleY(1.015)", offset: 0.42 },
    { opacity: 1, transform: "translateY(0.75px) scaleY(0.995)", offset: 0.72 },
    { opacity: 1, transform: "none" },
  ],
};
const HIT = {
  soft: [{ transform: "none" }, { transform: "translateY(-1.5px)", offset: 0.4 }, { transform: "none" }],
  hard: [
    { transform: "none" },
    { transform: "translateY(-3.5px) scaleY(0.985)", offset: 0.35 },
    { transform: "translateY(0.75px)", offset: 0.7 },
    { transform: "none" },
  ],
};

function useSendBump(
  root: React.RefObject<HTMLDivElement | null>,
  fresh: boolean,
  bump: "soft" | "hard",
  hitById: string | undefined,
  hitByAt: string | undefined,
  hitHard: boolean,
) {
  const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const body = () => root.current?.querySelector<HTMLElement>(".msg-body");
  // landing
  const landed = useRef(false);
  useEffect(() => {
    if (!fresh || landed.current || reduced()) return;
    landed.current = true;
    body()?.animate(LAND[bump], { duration: bump === "hard" ? 440 : 360, easing: EASE });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // getting bumped by the bubble below
  const lastHit = useRef(hitById);
  useEffect(() => {
    if (hitById === lastHit.current) return;
    lastHit.current = hitById;
    if (!hitById || !hitByAt || Date.now() - new Date(hitByAt).getTime() > 4000 || reduced()) return;
    body()?.animate(HIT[hitHard ? "hard" : "soft"], {
      duration: hitHard ? 420 : 300,
      delay: hitHard ? 95 : 120, // waits for the new bubble to make contact
      easing: EASE,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hitById]);
}

function MessageItemBase(p: MessageItemProps) {
  const { message: m, author } = p;
  const [picker, setPicker] = useState(false);
  const mineStamps = new Set(p.reactions.filter((r) => r.user_id === p.meId).map((r) => r.stamp));
  const isMine = m.user_id === p.meId;
  const deleted = Boolean(m.deleted_at);
  const showHeader = !p.compact || Boolean(m.reply_to) || m.kind !== "text";

  // only messages that arrive while you're watching get the pop-in
  const [fresh] = useState(() => Date.now() - new Date(m.created_at).getTime() < 4000);
  const isText = m.kind === "text" && !deleted;
  const rootRef = useRef<HTMLDivElement>(null);
  useSendBump(rootRef, fresh, p.bump ?? "soft", p.hitById, p.hitByAt, Boolean(p.hitHard));

  const body = deleted ? (
    <div className="mono text-[11.5px] italic text-ink-3">message removed by a moderator</div>
  ) : m.kind === "ship" ? (
    <ShipBody message={m} author={author} reactions={p.reactions} isMine={isMine} />
  ) : m.kind === "prompt" ? (
    <PromptBody message={m} isMine={isMine} />
  ) : m.kind === "poll" ? (
    <PollBody message={m} votes={p.votes} meId={p.meId} />
  ) : m.kind === "feedback" ? (
    <FeedbackCard message={m} author={author} ratings={p.fbRatings} notes={p.fbNotes} meId={p.meId} onRate={p.onRate} onNote={p.onNote} />
  ) : (
    <>
      {(m.body || m.attachment) && (
        <div className={`bubble ${isMine ? "bubble-mine" : ""}`} data-cont={p.compact && !m.reply_to ? "true" : undefined}>
          {m.body && <MessageText text={m.body} className="text-[14px] leading-[1.45]" />}
          {m.attachment && <AttachmentView a={m.attachment} />}
        </div>
      )}
      <LinkCards text={m.body} />
    </>
  );

  return (
    <div ref={rootRef} className={`msg ${isMine ? "msg-mine" : ""}`} id={`m-${m.id}`} data-flash={p.flash} data-fresh={fresh ? "true" : undefined}>
      {m.reply_to && (
        <div
          className={`trace-ref ${isMine ? "trace-ref-mine" : ""}`}
          onClick={() => p.onJump(m.reply_to!)}
          onKeyDown={(e) => e.key === "Enter" && p.onJump(m.reply_to!)}
          role="button"
          tabIndex={0}
          title="Jump to message"
        >
          {p.replyTarget ? (
            <>
              <span className="who">{p.replyAuthor?.handle ?? "someone"}</span>
              <span className="what">{p.replyTarget.deleted_at ? "message removed" : stripCode(p.replyTarget.body) || (p.replyTarget.body ? "code snippet" : "attachment")}</span>
            </>
          ) : (
            <span className="what">earlier message</span>
          )}
        </div>
      )}

      {isMine ? (
        // your messages: right side, no avatar or name, like texting
        <div className="flex flex-col items-end">
          {showHeader && <span className="mono mb-1 mr-1 text-[10px] text-ink-3">{clock(m.created_at)}</span>}
          <div className={`msg-body flex max-w-full flex-col items-end ${isText ? "max-w-[min(560px,85%)]" : ""}`}>{body}</div>
          {!deleted && m.kind !== "feedback" && (
            <div className="flex justify-end">
              <StampRow reactions={p.reactions} meId={p.meId} onToggle={(s, on) => p.onReact(m, s, on)} />
            </div>
          )}
        </div>
      ) : (
        <div className="flex gap-2.5">
          <div className="w-[30px] flex-none self-start">
            {showHeader && (
              <HoverName userId={m.user_id}>
                <Avatar profile={author} size={30} />
              </HoverName>
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col items-start">
            {showHeader && (
              <div className="mb-1 ml-1 flex items-baseline gap-1.5">
                <HoverName userId={m.user_id} className="text-[12.5px] font-semibold hover:underline">
                  {author?.handle ?? "unknown"}
                </HoverName>
                <span className="self-center">
                  <Flag code={author?.country} size={9} />
                </span>
                <span className="mono text-[10px] text-ink-3">{clock(m.created_at)}</span>
                <span className="self-center">
                  <FollowPlus userId={m.user_id} handle={author?.handle} />
                </span>
              </div>
            )}
            <div className={`msg-body flex max-w-full flex-col items-start ${isText ? "max-w-[min(560px,85%)]" : ""}`}>{body}</div>
            {!deleted && m.kind !== "feedback" && <StampRow reactions={p.reactions} meId={p.meId} onToggle={(s, on) => p.onReact(m, s, on)} />}
          </div>
        </div>
      )}

      {!deleted && (m.kind !== "feedback" || p.isAdmin) && (
        <div className="msg-actions" onMouseLeave={() => setPicker(false)}>
          {picker ? (
            <StampPicker
              mine={mineStamps}
              onPick={(s) => {
                p.onReact(m, s, !mineStamps.has(s));
                setPicker(false);
              }}
            />
          ) : (
            <>
              {m.kind !== "feedback" && (
                <>
                  <button type="button" data-tip="Stamp" aria-label="Add stamp" onClick={() => setPicker(true)}>
                    <StampIcon size={14} />
                  </button>
                  <button type="button" data-tip="Reply" aria-label="Reply" onClick={() => p.onReply(m)}>
                    <ReplyIcon size={14} />
                  </button>
                </>
              )}
              {p.isAdmin && (
                <button type="button" data-tip="Delete" aria-label="Delete message" onClick={() => p.onDelete(m)}>
                  <TrashIcon size={14} />
                </button>
              )}
              {p.isAdmin && !isMine && (
                <button type="button" data-tip="Ban" aria-label="Ban user" onClick={() => p.onBan(m.user_id)}>
                  <BanIcon size={14} />
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export const MessageItem = memo(MessageItemBase);
