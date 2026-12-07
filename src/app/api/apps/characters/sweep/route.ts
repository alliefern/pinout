import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getAdminSupabase } from "@/lib/supabase/server";
import { finalize, type GenerationRow } from "@/apps/characters/server/finalize";

export const runtime = "nodejs";
export const maxDuration = 60;

const BATCH = 25;

function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/**
 * The stuck-job sweeper. Vercel cron calls it with `Authorization: Bearer
 * $CRON_SECRET`. Anything queued or running for more than two minutes gets a
 * finalize: stored if it's done, refunded if it failed or passed the timeout.
 * Without CRON_SECRET it doesn't exist.
 */
export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ code: "not_found" }, { status: 404 });
  const admin = getAdminSupabase();
  if (!admin) return NextResponse.json({ code: "not_configured" }, { status: 503 });
  const before = new Date(Date.now() - 2 * 60_000).toISOString();
  const { data, error } = await admin.from("generations").select("*").in("status", ["queued", "running"]).lt("created_at", before).order("created_at").limit(BATCH);
  if (error) return NextResponse.json({ code: "unknown" }, { status: 500 });
  const tally: Record<string, number> = {};
  for (const row of (data ?? []) as GenerationRow[]) {
    try {
      const done = await finalize(admin, row);
      tally[done.status] = (tally[done.status] ?? 0) + 1;
    } catch (e) {
      tally.error = (tally.error ?? 0) + 1;
      console.error("[sweep]", row.id, e instanceof Error ? e.message : e);
    }
  }
  return NextResponse.json({ checked: data?.length ?? 0, ...tally });
}
