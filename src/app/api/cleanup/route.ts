import { NextResponse } from "next/server";
import { getAdminSupabase, supabaseConfigured } from "@/lib/supabase/server";
import { sweepStorage } from "@/lib/storageCleanup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Storage sweep (see lib/storageCleanup.ts). Called by the app right after a
 * message is deleted, and once a day by Vercel Cron (vercel.json).
 *
 * No sign-in needed, on purpose: the database alone decides what gets removed
 * (deleted messages' files, day-old unsent uploads, hour-old quarantine
 * leftovers), so calling this can only clean up what should already be gone.
 * It's throttled, and the answer is just a count.
 */
async function handle() {
  if (!supabaseConfigured) return NextResponse.json({ ok: false }, { status: 503 });
  const admin = getAdminSupabase();
  if (!admin) return NextResponse.json({ ok: false }, { status: 503 });
  const r = await sweepStorage(admin, 5_000);
  return NextResponse.json({ ok: !r.error, removed: r.removed, skipped: Boolean(r.skipped) }, { headers: { "cache-control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
