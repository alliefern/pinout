import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/apps/server";
import { PinoutError } from "@/lib/errors";
import { scanImage, sniff } from "@/lib/moderation";
import { readJson, requireEdit, studioOpen, studioRequest, uuid } from "@/apps/characters/server/context";
import { BUCKET, extFor, removeAssets } from "@/apps/characters/server/storage";

export const runtime = "nodejs";

const MAX_BYTES = 10 * 1024 * 1024;
const PHOTO = new Set(["image/png", "image/jpeg", "image/webp"]);

/**
 * Add a reference photo. Same road as every other upload: the browser puts the
 * file in the private quarantine bucket, we check the bytes and scan it (fail
 * closed), and only then copy it, here into the private studio bucket, never a
 * public one. The consent tick has to be on file first.
 */
export async function POST(req: NextRequest) {
  if (!(await studioOpen())) return NextResponse.json({ code: "not_found" }, { status: 404 });
  let quarantined: string | null = null;
  try {
    const s = await studioRequest(req);
    const drop = () => (quarantined ? s.admin.storage.from("quarantine").remove([quarantined]) : null);
    try {
      const body = await readJson(req);
      const characterId = uuid(body.characterId);
      const path = String(body.path ?? "");
      if (!path.startsWith(`${s.user.id}/`) || path.includes("..")) throw new PinoutError("bad_type");
      quarantined = path;
      const fileName = String(body.name ?? "photo").slice(0, 120).replace(/[^\w.\- ]+/g, "_");

      const { data: consent } = await s.admin.from("app_consents").select("user_id").eq("user_id", s.user.id).eq("consent", "reference_photos").maybeSingle();
      if (!consent) throw new PinoutError("needs_consent");
      await requireEdit(s.admin, s.user.id, characterId);

      const dl = await s.admin.storage.from("quarantine").download(path);
      if (dl.error || !dl.data) throw new PinoutError("bad_type");
      const buf = new Uint8Array(await dl.data.arrayBuffer());
      if (buf.byteLength > MAX_BYTES) throw new PinoutError("too_large");
      const mime = sniff(buf, "ref");
      if (!mime || !PHOTO.has(mime)) throw new PinoutError("bad_type");

      try {
        const scan = await scanImage(buf, fileName, mime);
        if (scan.blocked) {
          await s.admin.from("moderation_log").insert({ user_id: s.user.id, kind: "nsfw", detail: { path, app: "characters", provider: scan.provider, scores: scan.scores } });
          throw new PinoutError("nsfw");
        }
      } catch (e) {
        if (e instanceof PinoutError) throw e;
        await s.admin.from("moderation_log").insert({ user_id: s.user.id, kind: "scan_error", detail: { path, app: "characters", error: String(e) } });
        throw new PinoutError("unknown");
      }

      const dest = `${s.user.id}/refs/${crypto.randomUUID()}.${extFor(mime)}`;
      const up = await s.admin.storage.from(BUCKET).upload(dest, buf, { contentType: mime, upsert: false });
      if (up.error) throw up.error;
      const { data: asset, error: ae } = await s.admin
        .from("assets")
        .insert({ user_id: s.user.id, app_id: "characters", kind: "reference", storage_path: dest, mime, bytes: buf.byteLength, source: "upload" })
        .select("id")
        .single<{ id: string }>();
      if (ae || !asset) {
        await s.admin.storage.from(BUCKET).remove([dest]);
        throw ae ?? new PinoutError("unknown");
      }
      const { data: ref, error: re } = await s.admin.rpc("add_character_ref", { p_user: s.user.id, p_character: characterId, p_asset: asset.id }).single();
      if (re) {
        await removeAssets(s.admin, s.user.id, [asset.id]);
        throw re;
      }
      return NextResponse.json({ ref });
    } finally {
      await drop();
    }
  } catch (e) {
    return errorResponse(e);
  }
}

/**
 * Remove a reference: the link, the asset row and the file. The auto portrait is
 * a generated image that also lives in the Gallery, so only its link goes.
 */
export async function DELETE(req: NextRequest) {
  if (!(await studioOpen())) return NextResponse.json({ code: "not_found" }, { status: 404 });
  try {
    const s = await studioRequest(req);
    const id = uuid(new URL(req.url).searchParams.get("id"));
    const { data: ref } = await s.admin
      .from("character_refs")
      .select("id, asset_id, portrait, characters!inner(user_id)")
      .eq("id", id)
      .eq("characters.user_id", s.user.id)
      .maybeSingle<{ id: string; asset_id: string; portrait: boolean }>();
    if (!ref) throw new PinoutError("not_found");
    if (ref.portrait) {
      const { error } = await s.admin.from("character_refs").delete().eq("id", ref.id);
      if (error) throw error;
    } else {
      await removeAssets(s.admin, s.user.id, [ref.asset_id]); // the ref row cascades
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
