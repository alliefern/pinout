import { after, NextResponse, type NextRequest } from "next/server";
import { getAdminSupabase, supabaseConfigured } from "@/lib/supabase/server";
import { sweepStorage } from "@/lib/storageCleanup";
import { scanImage, sniff } from "@/lib/moderation";
import { fetchBytes, safeUrl } from "@/lib/safeFetch";

export const runtime = "nodejs";

const MAX = 10 * 1024 * 1024;
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };

function fail(code: string, status = 422) {
  return NextResponse.json({ code }, { status });
}

/**
 * /ship's featured image, taken from the shipped page's social share image.
 * We never hotlink it: the server downloads it (SSRF-checked, 10MB cap),
 * checks the bytes really are an image, runs the same nudity scan as an
 * upload, and stores a copy. Same rate limit and ban check as /api/moderate.
 */
export async function POST(req: NextRequest) {
  if (!supabaseConfigured) return fail("not_configured", 503);
  const admin = getAdminSupabase();
  if (!admin) return fail("not_configured", 503);
  // tidy storage once the response is out (throttled; see lib/storageCleanup.ts)
  after(() => sweepStorage(admin).then(() => undefined, () => undefined));

  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return fail("not_signed_in", 401);
  const { data: auth } = await admin.auth.getUser(token);
  const uid = auth.user?.id;
  if (!uid) return fail("not_signed_in", 401);

  const { image } = (await req.json().catch(() => ({}))) as { image?: string };
  const src = typeof image === "string" ? await safeUrl(image) : null;
  if (!src) return fail("bad_url", 400);

  const { data: profile } = await admin.from("profiles").select("banned_at").eq("id", uid).maybeSingle();
  if (profile?.banned_at) return fail("banned", 403);

  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const { count } = await admin.from("attachments").select("id", { count: "exact", head: true }).eq("user_id", uid).gte("created_at", since);
  if ((count ?? 0) >= 20) return fail("rate_limit", 429);

  const got = await fetchBytes(src, MAX, "image/*");
  if (got === "too_large") return fail("too_large");
  if (!got) return fail("bad_url");
  const name = `share-image-${src.hostname.replace(/^www\./, "")}`.slice(0, 100);
  const mime = sniff(got.buf, name);
  const ext = mime ? EXT[mime] : undefined;
  if (!mime || !ext) return fail("bad_type");

  const log = (kind: string, detail: Record<string, unknown>) =>
    admin.from("moderation_log").insert({ user_id: uid, kind, detail: { source: src.toString().slice(0, 300), ...detail } });
  try {
    const scan = await scanImage(got.buf, `${name}.${ext}`, mime);
    if (scan.blocked) {
      await log("nsfw", { provider: scan.provider, scores: scan.scores });
      return fail("nsfw");
    }
  } catch (e) {
    await log("scan_error", { error: String(e) });
    return fail("unknown", 502);
  }

  const path = `${uid}/${crypto.randomUUID()}.${ext}`;
  const up = await admin.storage.from("attachments").upload(path, got.buf, { contentType: mime, upsert: false });
  if (up.error) return fail("unknown", 500);
  const url = admin.storage.from("attachments").getPublicUrl(path).data.publicUrl;
  const { data: row, error } = await admin
    .from("attachments")
    .insert({ user_id: uid, path, url, name: `${name}.${ext}`, mime, size: got.buf.byteLength })
    .select("id, url, name, mime, size")
    .single();
  if (error) return fail("unknown", 500);
  return NextResponse.json(row);
}
