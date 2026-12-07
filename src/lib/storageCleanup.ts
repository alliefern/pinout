import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/* ---------------------------------------------------------------------------
   Removes files that shouldn't be in storage any more. The database decides
   what qualifies (storage_cleanup_candidates in 0015_storage_cleanup.sql):
     - files from deleted messages
     - uploads never sent, after a 24-hour grace period
     - files stuck in quarantine for over an hour
   Storage files go first; the attachment row is only dropped once its file is
   gone, so a failed removal is simply retried on the next sweep.

   Sweeps run after uploads, after a message is deleted, and once a day. They're
   idempotent, so running one too often costs a query and nothing else.
   ------------------------------------------------------------------------- */

type Candidate = { bucket: string; path: string; attachment_id: string | null; reason: string };
export type SweepResult = { removed: number; byReason: Record<string, number>; skipped?: boolean; error?: string };

let lastRun = 0;
let running: Promise<SweepResult> | null = null;

export function sweepStorage(admin: SupabaseClient, minGapMs = 60_000): Promise<SweepResult> {
  if (running) return running;
  if (Date.now() - lastRun < minGapMs) return Promise.resolve({ removed: 0, byReason: {}, skipped: true });
  lastRun = Date.now();
  running = run(admin).finally(() => {
    running = null;
  });
  return running;
}

async function run(admin: SupabaseClient): Promise<SweepResult> {
  const { data, error } = await admin.rpc("storage_cleanup_candidates", { p_limit: 200 });
  if (error) return { removed: 0, byReason: {}, error: error.message };
  const list = (data ?? []) as Candidate[];
  const byReason: Record<string, number> = {};
  let removed = 0;

  for (const bucket of ["attachments", "quarantine"]) {
    const mine = list.filter((c) => c.bucket === bucket);
    for (let i = 0; i < mine.length; i += 100) {
      const chunk = mine.slice(i, i + 100);
      const rm = await admin.storage.from(bucket).remove(chunk.map((c) => c.path));
      if (rm.error) continue; // try again next sweep
      const ids = chunk.map((c) => c.attachment_id).filter((x): x is string => Boolean(x));
      if (ids.length) {
        // purge-queue rows go with them (on delete cascade)
        const del = await admin.from("attachments").delete().in("id", ids);
        if (del.error) continue;
      }
      for (const c of chunk) byReason[c.reason] = (byReason[c.reason] ?? 0) + 1;
      removed += chunk.length;
    }
  }
  if (removed) console.log("storage cleanup", JSON.stringify(byReason));
  return { removed, byReason };
}
