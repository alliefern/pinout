"use client";

import { memo, useState } from "react";
import { clock } from "@/lib/time";
import { stripCode } from "@/lib/commands";
import type { FeedbackNote, FeedbackRating, Message, PollVote, Profile, Reaction, Stamp } from "@/lib/types";
import { FeedbackCard } from "./FeedbackCard";
import { BanIcon, ReplyIcon, StampIcon, TrashIcon } from "../Icons";
import { Avatar, Flag } from "../ui";
import { HoverName } from "./HoverName";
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
}

function MessageItemBase(p: MessageItemProps) {
  const { message: m, author } = p;
  const [picker, setPicker] = useState(false);
  const mineStamps = new Set(p.reactions.filter((r) => r.user_id === p.meId).map((r) => r.stamp));
  const isMine = m.user_id === p.meId;
  const deleted = Boolean(m.deleted_at);
  const showHeader = !p.compact || Boolean(m.reply_to) || m.kind !== "text";

  return (
    <div className="msg" id={`m-${m.id}`} data-flash={p.flash}>
      {m.reply_to && (
        <div
          className="trace-ref"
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

      <div className="flex gap-3">
        <div className="w-[30px] flex-none">
          {showHeader ? (
            <HoverName userId={m.user_id}>
              <Avatar profile={author} size={30} />
            </HoverName>
          ) : (
            <span className="mono hidden pt-[3px] text-[9.5px] text-ink-3 group-hover:inline" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          {showHeader && (
            <div className="flex items-baseline gap-1.5">
              <HoverName userId={m.user_id} className="text-[13.5px] font-semibold hover:underline">
                {author?.handle ?? "unknown"}
              </HoverName>
              <span className="self-center">
                <Flag code={author?.country} size={10} />
              </span>
              <span className="mono text-[10.5px] text-ink-3">{clock(m.created_at)}</span>
            </div>
          )}

          {deleted ? (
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
              {m.body && <MessageText text={m.body} className="text-[14px] leading-[1.5]" />}
              {m.attachment && <AttachmentView a={m.attachment} />}
              <LinkCards text={m.body} />
            </>
          )}

          {!deleted && m.kind !== "feedback" && <StampRow reactions={p.reactions} meId={p.meId} onToggle={(s, on) => p.onReact(m, s, on)} />}
        </div>
      </div>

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
