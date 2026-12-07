import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { scanImage } from "@/lib/moderation";
import { isTier } from "../models";
import type { ImageRequest } from "@/lib/ai/providers/types";
import { imageProviderByName } from "./providers";
import { BUCKET, extFor } from "./storage";

/** After this long a job is called stuck and refunded. */
export const TIMEOUT_MS = 10 * 60_000;

export type GenerationRow = {
  id: string;
  user_id: string;
  character_id: string | null;
  node_id: string | null;
  prompt: string;
  prompt_source: string;
  tier: string;
  model_key: string;
  status: "queued" | "running" | "succeeded" | "failed" | "refunded";
  provider: string;
  provider_request_id: string | null;
  asset_id: string | null;
  credits_spent: number;
  est_cost_usd: number;
  error: string | null;
  created_at: string;
  finished_at: string | null;
};

const finish = async (admin: SupabaseClient, id: string, ok: boolean, asset: string | null, error: string | null) => {
  const { data, error: e } = await admin.rpc("finish_generation", { p_generation: id, p_ok: ok, p_asset: asset, p_error: error }).single<GenerationRow>();
  if (e) throw e;
  return data;
};

/**
 * Move a job forward if it can be. Idempotent and safe to race: the status poll
 * and the sweeper can both call it, and finish_generation lets exactly one of
 * them store or refund. Fails closed: a scanner error refunds, it never stores.
 */
export async function finalize(admin: SupabaseClient, row: GenerationRow, now = Date.now()): Promise<GenerationRow> {
  if (row.status !== "queued" && row.status !== "running") return row;
  const age = now - new Date(row.created_at).getTime();
  if (!row.provider_request_id) {
    // never made it to the provider (the submit failed before it was recorded)
    return age > 60_000 ? finish(admin, row.id, false, null, "not_submitted") : row;
  }

  const { data: ch } = await admin.from("characters").select("name").eq("id", row.character_id ?? "").maybeSingle();
  const tier = isTier(row.tier) ? row.tier : "standard";
  // only the mock reads this back (to redraw); a live provider polls by request id
  const job: ImageRequest = { prompt: row.prompt, refUrls: [], mockTitle: (ch?.name as string) ?? "", mockCaption: row.prompt };

  let status;
  try {
    status = await imageProviderByName(row.provider, tier).status(row.provider_request_id, job);
  } catch (e) {
    console.error("[studio] status check failed for", row.id, e instanceof Error ? e.message : e);
    return age > TIMEOUT_MS ? finish(admin, row.id, false, null, "timeout") : row;
  }

  if (status.state === "running") return age > TIMEOUT_MS ? finish(admin, row.id, false, null, "timeout") : row;
  if (status.state === "failed") return finish(admin, row.id, false, null, status.error.slice(0, 200) || "generation_failed");

  // copy the output into our storage straight away; the vendor's URLs don't last
  const path = `${row.user_id}/gen/${row.id}.${extFor(status.mime)}`;
  try {
    const scan = await scanImage(status.bytes, path, status.mime);
    if (scan.blocked) {
      await admin.from("moderation_log").insert({ user_id: row.user_id, kind: "nsfw", detail: { generation: row.id, provider: scan.provider, scores: scan.scores } });
      return finish(admin, row.id, false, null, "nsfw");
    }
  } catch (e) {
    await admin.from("moderation_log").insert({ user_id: row.user_id, kind: "scan_error", detail: { generation: row.id, error: String(e) } });
    return finish(admin, row.id, false, null, "scan_error");
  }

  const up = await admin.storage.from(BUCKET).upload(path, status.bytes, { contentType: status.mime, upsert: false });
  if (up.error) {
    // most likely another finalizer stored it first; whoever wins finish_generation decides
    const { data } = await admin.from("generations").select("*").eq("id", row.id).single<GenerationRow>();
    return data ?? row;
  }
  const { data: asset, error: ae } = await admin
    .from("assets")
    .insert({ user_id: row.user_id, app_id: "characters", kind: "image", storage_path: path, mime: status.mime, bytes: status.bytes.byteLength, source: "generated", meta: { generation: row.id } })
    .select("id")
    .single<{ id: string }>();
  if (ae || !asset) {
    await admin.storage.from(BUCKET).remove([path]);
    return finish(admin, row.id, false, null, "store_failed");
  }
  const done = await finish(admin, row.id, true, asset.id, null);
  if (done.asset_id !== asset.id) {
    // lost the race: someone else already finished this job
    await admin.storage.from(BUCKET).remove([path]);
    await admin.from("assets").delete().eq("id", asset.id);
    return done;
  }
  if (done.prompt_source === "portrait") {
    // the new portrait replaces the old one in References. The image itself is a
    // normal gallery image either way, so a failure here costs nobody anything.
    const { error: pe } = await admin.rpc("set_portrait_ref", { p_user: row.user_id, p_generation: row.id });
    if (pe) console.error("[studio] couldn't file the portrait under references", pe.message);
  }
  return done;
}
