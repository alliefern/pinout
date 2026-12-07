"use client";

import { memo, useEffect, useRef, useState } from "react";
import { clock } from "@/lib/time";
import { stripCode } from "@/lib/commands";
import type { FeedbackNote, FeedbackRating, Message, PollVote, Profile, Reaction, Stamp } from "@/lib/types";
import { FeedbackCard } from "./FeedbackCard";
import { BanIcon, LifebuoyIcon, ReplyIcon, SmileIcon, TrashIcon } from "../Icons";
import { isOpenStuck } from "./Stuck";
import { Avatar, Flag } from "../ui";
import { HoverName } from "./HoverName";
import { FollowPlus } from "./Follow";
import { AttachmentView, LinkCards, PollBody, PromptBody, StudioBody, MessageText, ShipBody, StampPicker, StampRow } from "./MessageParts";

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
  /** someone else tagged the person reading */
  tagged?: boolean;
  onReply: (m: Message) => void;
  /** false in #announcements for non-admins (they can't post there) */
  canReply?: boolean;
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
  /** plain chat rooms only */
  canStuck?: boolean;
  /** handles of the people who got this unstuck, joined */
  unstuckBy?: string;
  onStuck?: (m: Message) => void;
  onSolve?: (m: Message) => void;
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

/** The little smiley beside a bubble: click it, pick a stamp, done. */
function ReactButton({ mine, side, onPick }: { mine: Set<Stamp>; side: "mine" | "theirs"; onPick: (s: Stamp) => void }) {
  const [open, setOpen] = useState(false);
  const [below, setBelow] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <span ref={wrap} className="react-wrap" data-open={open ? "true" : undefined}>
      <button
        type="button"
        className="react-btn"
        aria-label="React"
        aria-expanded={open}
        onClick={() => {
          // near the top of the feed, open downward so the tray isn't clipped
          setBelow((wrap.current?.getBoundingClientRect().top ?? 999) < 170);
          setOpen((o) => !o);
        }}
      >
        <SmileIcon size={15} />
      </button>
      {open && (
        <span className="react-tray" data-side={side} data-below={below ? "true" : undefined} role="menu">
          <StampPicker
            mine={mine}
            onPick={(s) => {
              onPick(s);
              setOpen(false);
            }}
          />
        </span>
      )}
    </span>
  );
}

function MessageItemBase(p: MessageItemProps) {
  const { message: m, author } = p;
  const mineStamps = new Set(p.reactions.filter((r) => r.user_id === p.meId).map((r) => r.stamp));
  const isMine = m.user_id === p.meId;
  const deleted = Boolean(m.deleted_at);
  const showHeader = !p.compact || Boolean(m.reply_to) || m.kind !== "text";

  // only messages that arrive while you're watching get the pop-in
  const [fresh] = useState(() => Date.now() - new Date(m.created_at).getTime() < 4000);
  const isText = m.kind === "text" && !deleted;
  const canReact = !deleted && m.kind !== "feedback";
  const canDelete = !deleted && (isMine || p.isAdmin);
  const stuckOpen = isOpenStuck(m);
  const canFlag = isMine && m.kind === "text" && p.canStuck && !stuckOpen && !m.unstuck_at && Boolean(p.onStuck);
  const tools = deleted ? null : (
    <span className="msg-tools" data-side={isMine ? "mine" : "theirs"}>
      {canReact && <ReactButton mine={mineStamps} side={isMine ? "mine" : "theirs"} onPick={(s) => p.onReact(m, s, !mineStamps.has(s))} />}
      {m.kind !== "feedback" && p.canReply !== false && (
        <button type="button" className="tool-btn" data-tip="Reply" aria-label="Reply" onClick={() => p.onReply(m)}>
          <ReplyIcon size={14} />
        </button>
      )}
      {canFlag && (
        <button type="button" className="tool-btn" data-tip="I'm stuck" aria-label="Flag as stuck" onClick={() => p.onStuck?.(m)}>
          <LifebuoyIcon size={14} />
        </button>
      )}
      {canDelete && (
        <button type="button" className="tool-btn tool-danger" data-tip="Delete" aria-label="Delete message" onClick={() => p.onDelete(m)}>
          <TrashIcon size={14} />
        </button>
      )}
      {p.isAdmin && !isMine && (
        <button type="button" className="tool-btn tool-danger" data-tip="Ban" aria-label="Ban user" onClick={() => p.onBan(m.user_id)}>
          <BanIcon size={14} />
        </button>
      )}
    </span>
  );
  const stuckRow = deleted ? null : stuckOpen ? (
    <div className={`stuck-row ${isMine ? "justify-end" : ""}`}>
      <span className="stuck-tag">
        <LifebuoyIcon size={11} />
        STUCK
      </span>
      {isMine ? (
        <button type="button" className="stuck-act" onClick={() => p.onSolve?.(m)}>
          Solved?
        </button>
      ) : (
        p.canReply !== false && (
          <button type="button" className="stuck-act" onClick={() => p.onReply(m)}>
            Lend a hand
          </button>
        )
      )}
    </div>
  ) : m.unstuck_at ? (
    <div className={`stuck-row ${isMine ? "justify-end" : ""}`}>
      <span className="unstuck-stamp">UNSTUCK</span>
      {p.unstuckBy && <span className="text-[11.5px] text-ink-3">thanks to {p.unstuckBy}</span>}
    </div>
  ) : null;
  const rootRef = useRef<HTMLDivElement>(null);
  useSendBump(rootRef, fresh, p.bump ?? "soft", p.hitById, p.hitByAt, Boolean(p.hitHard));

  const body = deleted ? (
    <div className="mono text-[11.5px] italic text-ink-3">
      {(m.data as { self_deleted?: boolean })?.self_deleted ? "message deleted" : "message removed by a moderator"}
    </div>
  ) : m.kind === "ship" ? (
    <ShipBody message={m} author={author} reactions={p.reactions} isMine={isMine} />
  ) : m.kind === "prompt" ? (
    <PromptBody message={m} isMine={isMine} />
  ) : m.kind === "studio" ? (
    <StudioBody message={m} isMine={isMine} />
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
    <div ref={rootRef} tabIndex={-1} className={`msg ${isMine ? "msg-mine" : ""}`} id={`m-${m.id}`} data-flash={p.flash} data-tagged={p.tagged ? "true" : undefined} data-stuck={stuckOpen ? "true" : undefined} data-fresh={fresh ? "true" : undefined}>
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
          <div className={`msg-line msg-line-mine ${isText ? "max-w-[min(560px,85%)]" : "max-w-full"}`}>
            {tools}
            <div className="msg-body flex min-w-0 max-w-full flex-col items-end">{body}</div>
          </div>
          {stuckRow}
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
                <HoverName userId={m.user_id} className="name-text text-[12.5px] font-semibold">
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
            <div className={`msg-line ${isText ? "max-w-[min(560px,85%)]" : "max-w-full"}`}>
              <div className="msg-body flex min-w-0 max-w-full flex-col items-start">{body}</div>
              {tools}
            </div>
            {stuckRow}
            {!deleted && m.kind !== "feedback" && <StampRow reactions={p.reactions} meId={p.meId} onToggle={(s, on) => p.onReact(m, s, on)} />}
          </div>
        </div>
      )}

    </div>
  );
}

export const MessageItem = memo(MessageItemBase);
