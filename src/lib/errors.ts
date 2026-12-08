import { COPY } from "./constants";

export type PinoutErrorCode =
  | "rate_limit"
  | "duplicate"
  | "link_spam"
  | "banned"
  | "nsfw"
  | "too_large"
  | "bad_type"
  | "handle_taken"
  | "bad_handle"
  | "sprint_running"
  | "not_signed_in"
  | "not_onboarded"
  | "bad_poll"
  | "empty"
  | "cards_only"
  | "wrong_room"
  | "bad_url"
  | "feedback_limit"
  | "bad_card"
  | "admin_only"
  | "ai_limit"
  | "stuck_limit"
  | "need_helper"
  | "already_solved"
  | "insufficient_credits"
  | "slot_limit"
  | "too_many_jobs"
  | "daily_cap"
  | "ai_unavailable"
  | "generation_failed"
  | "billing_off"
  | "wallet_off"
  | "bad_amount"
  | "too_many_refs"
  | "timeline_limit"
  | "node_limit"
  | "chat_limit"
  | "bad_asset"
  | "not_found"
  | "bad_timeline"
  | "bad_prompt"
  | "needs_consent"
  | "bad_dna"
  | "bad_idempotency_key"
  | "idempotency_conflict"
  | "unknown_action"
  | "not_a_spend"
  | "bad_reason"
  | "bad_user"
  | "bad_plan"
  | "bad_mode"
  | "unknown_subscription"
  | "bad_source"
  | "no_feed"
  | "video_off"
  | "too_long"
  | "video_limit"
  | "unknown";

export class PinoutError extends Error {
  code: PinoutErrorCode;
  constructor(code: PinoutErrorCode, message?: string) {
    super(message || messageFor(code));
    this.code = code;
  }
}

export function messageFor(code: PinoutErrorCode): string {
  switch (code) {
    case "rate_limit":
      return COPY.rateLimit;
    case "admin_only":
      return "That one's admin-only.";
    case "ai_limit":
      return "That's a lot of summing up for one day. Try again tomorrow.";
    case "duplicate":
      return COPY.duplicate;
    case "link_spam":
      return COPY.linkSpam;
    case "banned":
      return COPY.banned;
    case "nsfw":
      return COPY.nsfw;
    case "too_large":
      return COPY.tooLarge;
    case "video_off":
      return "Videos aren't switched on yet. They go live once every one can be checked before it posts.";
    case "too_long":
      return "Keep videos to 60 seconds or less.";
    case "video_limit":
      return "That's 5 videos this hour. Give it a bit before the next one.";
    case "bad_type":
      return COPY.badType;
    case "handle_taken":
      return "That name's already soldered to someone else.";
    case "bad_handle":
      return "2 to 24 characters. Letters, numbers, dots, dashes, underscores.";
    case "sprint_running":
      return "A sprint is already running in here.";
    case "bad_poll":
      return 'Format: /poll "Question" "Option A" "Option B"';
    case "empty":
      return "Nothing to send.";
    case "cards_only":
      return "This room is cards only. Type /feedback and your link.";
    case "wrong_room":
      return "Feedback cards live in #feedback-wanted.";
    case "bad_url":
      return "That link doesn't look right. Try /feedback https://your-thing.com";
    case "feedback_limit":
      return "Three cards a day max. Give the board time to weigh in.";
    case "bad_card":
      return "That card is gone.";
    case "stuck_limit":
      return "Three stuck posts open at once, max. Close one out first.";
    case "need_helper":
      return "Tag at least one person who helped.";
    case "already_solved":
      return "That one's already marked unstuck.";
    case "not_signed_in":
      return "Sign in first.";
    case "not_onboarded":
      return "Finish setting up your pin first.";
    case "insufficient_credits":
      return "Not enough credits for that one. Top up in your wallet.";
    case "slot_limit":
      return "Your plan's character slots are full. Retire one or upgrade.";
    case "too_many_jobs":
      return "Already cooking. Let that one finish first.";
    case "daily_cap":
      return "That's the daily limit. Fresh batch tomorrow.";
    case "ai_unavailable":
      return "The studio's resting. Back tomorrow.";
    case "generation_failed":
      return "That one didn't come out. Your credits are back in your wallet.";
    case "billing_off":
      return "Plans are coming soon. Nothing to buy yet.";
    case "wallet_off":
      return "The wallet isn't switched on yet. Check back soon.";
    case "bad_amount":
      return "Whole credits only, up to 10,000 either way.";
    case "too_many_refs":
      return "That's the reference cap for your plan. Remove one first.";
    case "node_limit":
      return "That timeline has as many milestones as your plan allows. Delete one to add another.";
    case "chat_limit":
      return "That's today's prompt-chat messages used up. The helper clocks back in tomorrow.";
    case "timeline_limit":
      return "Your plan gets one timeline per character. Upgrade for more.";
    case "bad_asset":
      return "That image isn't available. Upload it again.";
    case "not_found":
      return "Couldn't find that. It may have been deleted.";
    case "bad_timeline":
      return "The story came back garbled. Try again; no credits were taken.";
    case "bad_prompt":
      return "That prompt can't be shot here. Keep it clothed, adult and on the right side of the rules.";
    case "needs_consent":
      return "Tick the consent line before the first upload.";
    case "bad_dna":
      return "Some of those character settings didn't make sense. Give them another look.";
    case "bad_idempotency_key":
      return "That request was missing its receipt number. Try again.";
    case "idempotency_conflict":
      return "That request was already used for something else. Try again.";
    case "unknown_action":
      return "That action doesn't have a price yet.";
    case "not_a_spend":
      return "That charge can't be refunded.";
    // internal wallet and billing codes; nobody should ever see these
    case "bad_reason":
    case "bad_user":
    case "bad_plan":
    case "bad_mode":
    case "unknown_subscription":
    case "bad_source":
      return "That doesn't look like a YouTube channel, a video or a blog link.";
    case "no_feed":
      return "Couldn't find anything to show there. Try the channel's page, or your blog's RSS feed.";
    default:
      return "Something shorted out. Try again.";
  }
}

const KNOWN: PinoutErrorCode[] = [
  "video_off",
  "too_long",
  "video_limit",
  "rate_limit",
  "duplicate",
  "link_spam",
  "banned",
  "nsfw",
  "too_large",
  "bad_type",
  "sprint_running",
  "not_signed_in",
  "not_onboarded",
  "bad_poll",
  "empty",
  "cards_only",
  "wrong_room",
  "bad_url",
  "feedback_limit",
  "bad_card",
  "stuck_limit",
  "need_helper",
  "already_solved",
  "insufficient_credits",
  "slot_limit",
  "too_many_jobs",
  "daily_cap",
  "ai_unavailable",
  "generation_failed",
  "billing_off",
  "wallet_off",
  "bad_amount",
  "too_many_refs",
  "timeline_limit",
  "node_limit",
  "chat_limit",
  "bad_asset",
  "not_found",
  "bad_timeline",
  "bad_prompt",
  "needs_consent",
  "bad_dna",
  "bad_idempotency_key",
  "idempotency_conflict",
  "unknown_action",
  "not_a_spend",
  "bad_reason",
  "bad_user",
  "bad_plan",
  "bad_mode",
  "unknown_subscription",
];

/** Map a raw Supabase/Postgres error into a PinoutError. */
export function toPinoutError(err: unknown): PinoutError {
  if (err instanceof PinoutError) return err;
  const msg =
    typeof err === "object" && err && "message" in err
      ? String((err as { message: unknown }).message)
      : String(err);
  const code = KNOWN.find((c) => msg.includes(c));
  if (code) return new PinoutError(code);
  if (msg.includes("profiles_handle_lower") || msg.includes("duplicate key"))
    return new PinoutError("handle_taken");
  if (msg.includes("handle_format")) return new PinoutError("bad_handle");
  return new PinoutError("unknown");
}
