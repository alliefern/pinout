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
 *
 * The schedule in vercel.json is daily because Vercel's Hobby plan refuses
 * anything more often. That's fine as a backstop: the status poll already
 * finalizes a job whenever its owner is looking. On Pro, every 10 minutes is better.
 */
export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ code: "not_found" }, { status: 404 });
  const admin = getAdminSupabase();
  if (!admin) return NextResponse.json({ code: "not_configured" }, { status: 503 });
  const before = new Date(Date.now() - 2 * 60_000).toISOString();
  const started = Date.now();
  const tally: Record<string, number> = {};
  let checked = 0;
  // page through by created_at so a once-a-day run still clears a backlog, and a job
  // that's honestly still running isn't picked up twice. Stop well inside maxDuration.
  let cursor: string | null = null;
  while (Date.now() - started < 45_000) {
    let q = admin.from("generations").select("*").in("status", ["queued", "running"]).lt("created_at", before).order("created_at").limit(BATCH);
    if (cursor) q = q.gt("created_at", cursor);
    const { data, error } = await q;
    if (error) return NextResponse.json({ code: "unknown", checked, ...tally }, { status: 500 });
    const rows = (data ?? []) as GenerationRow[];
    for (const row of rows) {
      checked++;
      try {
        const done = await finalize(admin, row);
        tally[done.status] = (tally[done.status] ?? 0) + 1;
      } catch (e) {
        tally.error = (tally.error ?? 0) + 1;
        console.error("[sweep]", row.id, e instanceof Error ? e.message : e);
      }
    }
    if (rows.length < BATCH) break;
    cursor = rows[rows.length - 1].created_at;
  }
  return NextResponse.json({ checked, ...tally });
}
