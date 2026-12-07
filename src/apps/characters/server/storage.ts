import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export const BUCKET = "studio";
export const SIGNED_URL_SECONDS = 10 * 60;

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg" };
export const extFor = (mime: string) => EXT[mime] ?? "bin";

/**
 * Delete assets: storage objects first, then the rows. A row without a file is
 * harmless; a file without a row is an orphan nobody can find to delete, so the
 * file goes first and a failed storage delete stops the row delete.
 */
export async function removeAssets(admin: SupabaseClient, userId: string, assetIds: string[]) {
  const ids = [...new Set(assetIds.filter(Boolean))];
  if (!ids.length) return;
  const { data, error } = await admin.from("assets").select("id, storage_path").in("id", ids).eq("user_id", userId);
  if (error) throw error;
  const paths = (data ?? []).map((a) => a.storage_path as string);
  for (let i = 0; i < paths.length; i += 100) {
    const rm = await admin.storage.from(BUCKET).remove(paths.slice(i, i + 100));
    if (rm.error) throw rm.error;
  }
  const del = await admin.from("assets").delete().in("id", ids).eq("user_id", userId);
  if (del.error) throw del.error;
}
