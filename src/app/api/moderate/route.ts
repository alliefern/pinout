import { after, NextResponse, type NextRequest } from "next/server";
import { getAdminSupabase, supabaseConfigured } from "@/lib/supabase/server";
import { sweepStorage } from "@/lib/storageCleanup";
import { scanImage, scanVideo, sniff, videoScanReady } from "@/lib/moderation";
import { isTooLongError } from "@/lib/video";
import { MAX_VIDEO_BYTES } from "@/lib/constants";

export const runtime = "nodejs";
// a 50 MB video has to come down from quarantine, through the scanner and back up
export const maxDuration = 60;

const MAX = 10 * 1024 * 1024;
const MAX_AVATAR = 2 * 1024 * 1024;
// profile pictures: photo, header, page background, link-row tiles and About-box pictures
const PROFILE_TARGETS = new Set(["avatar", "header", "background", "tile", "page"]);

function fail(code: string, status = 422) {
  return NextResponse.json({ code }, { status });
}

/** The composer asks this before offering videos, so nobody uploads 50 MB just to hear "not yet". */
export async function GET() {
  return NextResponse.json({ video: supabaseConfigured && videoScanReady() }, { headers: { "cache-control": "no-store" } });
}

/**
 * Pre-publish moderation. The browser uploads into the private `quarantine`
 * bucket, then calls this. We verify the bytes, scan images, and only then
 * copy the file into a public bucket. Anything that fails is deleted.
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

  const { path, name, target } = (await req.json().catch(() => ({}))) as {
    path?: string;
    name?: string;
    target?: "attachment" | "avatar" | "header" | "background" | "tile" | "page";
  };
  if (!path || !path.startsWith(`${uid}/`) || path.includes("..")) return fail("bad_type", 400);
  const fileName = (name || "file").slice(0, 120).replace(/[^\w.\- ]+/g, "_");

  const { data: profile } = await admin.from("profiles").select("banned_at").eq("id", uid).maybeSingle();
  if (profile?.banned_at) return fail("banned", 403);

  // upload rate limit: 20 files per 10 minutes
  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const { count } = await admin.from("attachments").select("id", { count: "exact", head: true }).eq("user_id", uid).gte("created_at", since);
  if ((count ?? 0) >= 20) return fail("rate_limit", 429);

  const drop = () => admin.storage.from("quarantine").remove([path]);
  const log = (kind: string, detail: Record<string, unknown>) =>
    admin.from("moderation_log").insert({ user_id: uid, kind, detail: { path, name: fileName, ...detail } });

  const dl = await admin.storage.from("quarantine").download(path);
  if (dl.error || !dl.data) return fail("bad_type", 400);
  const buf = new Uint8Array(await dl.data.arrayBuffer());

  const profileImage = PROFILE_TARGETS.has(target ?? "");
  if (buf.byteLength > (profileImage ? MAX_AVATAR : MAX_VIDEO_BYTES)) {
    await drop();
    await log("too_large", { size: buf.byteLength });
    return fail("too_large");
  }

  const mime = sniff(buf, fileName);
  if (!mime || (profileImage && !mime.startsWith("image/"))) {
    await drop();
    await log("bad_type", {});
    return fail("bad_type");
  }
  const isVideo = mime.startsWith("video/");
  // only videos get the bigger allowance
  if (!isVideo && buf.byteLength > MAX) {
    await drop();
    await log("too_large", { size: buf.byteLength });
    return fail("too_large");
  }

  if (isVideo) {
    // no scanner, no videos: they never go out unchecked
    if (!videoScanReady()) {
      await drop();
      return fail("video_off", 403);
    }
    // each video costs a scan per sampled frame, so keep it to 5 an hour per person
    const hourAgo = new Date(Date.now() - 60 * 60_000).toISOString();
    const { count: videos } = await admin
      .from("attachments")
      .select("id", { count: "exact", head: true })
      .eq("user_id", uid)
      .like("mime", "video/%")
      .gte("created_at", hourAgo);
    if ((videos ?? 0) >= 5) {
      await drop();
      await log("rate_limit", { kind: "video" });
      return fail("video_limit", 429);
    }
    try {
      const scan = await scanVideo(buf, fileName, mime);
      if (scan.blocked) {
        await drop();
        await log("nsfw", { provider: scan.provider, scores: scan.scores, frames: scan.frames });
        return fail("nsfw");
      }
    } catch (e) {
      // fail closed, same as images
      await drop();
      await log("scan_error", { error: String(e).slice(0, 300), video: true });
      return isTooLongError(e) ? fail("too_long") : fail("unknown", 502);
    }
  }

  if (mime.startsWith("image/")) {
    try {
      const scan = await scanImage(buf, fileName, mime);
      if (scan.blocked) {
        await drop();
        await log("nsfw", { provider: scan.provider, scores: scan.scores });
        return fail("nsfw");
      }
    } catch (e) {
      // fail closed: if the scanner is down, the image doesn't go out
      await drop();
      await log("scan_error", { error: String(e) });
      return fail("unknown", 502);
    }
  }

  const bucket = profileImage ? "avatars" : "attachments";
  const up = await admin.storage.from(bucket).upload(path, buf, { contentType: mime, upsert: false });
  await drop();
  if (up.error) return fail("unknown", 500);
  const url = admin.storage.from(bucket).getPublicUrl(path).data.publicUrl;

  if (profileImage) return NextResponse.json({ id: path, url, name: fileName, mime, size: buf.byteLength });

  const { data: row, error } = await admin
    .from("attachments")
    .insert({ user_id: uid, path, url, name: fileName, mime, size: buf.byteLength })
    .select("id, url, name, mime, size")
    .single();
  if (error) return fail("unknown", 500);
  return NextResponse.json(row);
}
