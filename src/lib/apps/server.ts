import "server-only";
import { NextResponse } from "next/server";
import { messageFor, toPinoutError, type PinoutErrorCode } from "../errors";
import { getAdminSupabase, supabaseConfigured } from "../supabase/server";

export type RequestUser = { id: string; demo: boolean };

/** The user behind an app API request, from its bearer token. Demo mode has one anonymous local user. */
export async function getRequestUser(req: Request): Promise<RequestUser | null> {
  if (!supabaseConfigured) return { id: "demo", demo: true };
  const admin = getAdminSupabase();
  if (!admin) return null;
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data.user ? { id: data.user.id, demo: false } : null;
}

const STATUS: Partial<Record<PinoutErrorCode, number>> = {
  not_signed_in: 401,
  not_onboarded: 403,
  banned: 403,
  admin_only: 403,
  insufficient_credits: 402,
  billing_off: 404,
  duplicate: 409,
  rate_limit: 429,
  too_many_jobs: 429,
  daily_cap: 429,
  ai_unavailable: 503,
  generation_failed: 502,
  not_found: 404,
  slot_limit: 403,
  timeline_limit: 403,
  node_limit: 403,
  chat_limit: 429,
  needs_consent: 403,
  too_many_refs: 409,
  bad_prompt: 422,
};

/** Codes whose message is written for people (a rules-check reason), so it's safe to pass along. */
const SAFE_DETAIL: PinoutErrorCode[] = ["bad_prompt"];

/** Turn anything an app route throws into `{ code }` JSON the client maps back to copy. Never leaks the raw message. */
export function errorResponse(e: unknown): NextResponse {
  const err = toPinoutError(e);
  if (err.code === "unknown") console.error("[apps]", e instanceof Error ? e.message : e);
  const detail = SAFE_DETAIL.includes(err.code) && err.message !== messageFor(err.code) ? err.message : undefined;
  return NextResponse.json(detail ? { code: err.code, message: detail } : { code: err.code }, { status: STATUS[err.code] ?? (err.code === "unknown" ? 500 : 400) });
}
