import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/apps/server";
import { PinoutError } from "@/lib/errors";
import { scanImage } from "@/lib/moderation";
import { fallbackTitle } from "@/lib/promptLibrary";
import { asUser, readJson, studioOpen, studioPrivate, studioRequest, uuid } from "@/apps/characters/server/context";
import type { GenerationRow } from "@/apps/characters/server/finalize";
import { BUCKET, extFor } from "@/apps/characters/server/storage";

export const runtime = "nodejs";

const DEFAULT_ROOM = "artwork";

/**
 * Drop to Chat: the one way a studio image becomes public.
 * 1. Fresh scan with scanImage, fail closed. "We made it" is not a pass.
 * 2. Copy into the public attachments bucket with an attachments row you own.
 * 3. post_message as you (your token, so every chat rule applies), kind 'studio',
 *    labeled with the milestone or the prompt; the prompt only if you share it.
 * Anything that fails after the copy deletes the copy, so nothing public is left behind.
 */
export async function POST(req: NextRequest) {
  // while the studio is private, nothing it makes goes anywhere near chat
  if (studioPrivate() || !(await studioOpen())) return NextResponse.json({ code: "not_found" }, { status: 404 });
  try {
    const s = await studioRequest(req);
    const b = await readJson(req);
    const id = uuid(b.generationId);
    const share = b.sharePrompt !== false;
    const roomSlug = typeof b.room === "string" && /^[a-z0-9-]{1,40}$/.test(b.room) ? b.room : DEFAULT_ROOM;

    const { data: gen } = await s.admin.from("generations").select("*").eq("id", id).eq("user_id", s.user.id).maybeSingle<GenerationRow>();
    if (!gen || gen.status !== "succeeded" || !gen.asset_id) throw new PinoutError("not_found");
    const { data: asset } = await s.admin.from("assets").select("storage_path, mime").eq("id", gen.asset_id).eq("user_id", s.user.id).is("deleted_at", null).maybeSingle<{ storage_path: string; mime: string }>();
    if (!asset) throw new PinoutError("not_found");
    const { data: room } = await s.admin.from("rooms").select("id").eq("slug", roomSlug).maybeSingle<{ id: string }>();
    if (!room) throw new PinoutError("not_found");

    let label = fallbackTitle(gen.prompt).slice(0, 80);
    if (gen.node_id) {
      const { data: node } = await s.admin.from("timeline_nodes").select("title").eq("id", gen.node_id).maybeSingle<{ title: string }>();
      if (node?.title) label = node.title.slice(0, 80);
    }

    const dl = await s.admin.storage.from(BUCKET).download(asset.storage_path);
    if (dl.error || !dl.data) throw new PinoutError("not_found");
    const buf = new Uint8Array(await dl.data.arrayBuffer());
    try {
      const scan = await scanImage(buf, asset.storage_path, asset.mime);
      if (scan.blocked) {
        await s.admin.from("moderation_log").insert({ user_id: s.user.id, kind: "nsfw", detail: { generation: id, stage: "drop", provider: scan.provider, scores: scan.scores } });
        throw new PinoutError("nsfw");
      }
    } catch (e) {
      if (e instanceof PinoutError) throw e;
      await s.admin.from("moderation_log").insert({ user_id: s.user.id, kind: "scan_error", detail: { generation: id, stage: "drop", error: String(e) } });
      throw new PinoutError("unknown");
    }

    const path = `${s.user.id}/studio/${id}-${crypto.randomUUID().slice(0, 8)}.${extFor(asset.mime)}`;
    const up = await s.admin.storage.from("attachments").upload(path, buf, { contentType: asset.mime, upsert: false });
    if (up.error) throw up.error;
    const url = s.admin.storage.from("attachments").getPublicUrl(path).data.publicUrl;
    const cleanup = async (attId?: string) => {
      if (attId) await s.admin.from("attachments").delete().eq("id", attId);
      await s.admin.storage.from("attachments").remove([path]);
    };

    const { data: att, error: ae } = await s.admin
      .from("attachments")
      .insert({ user_id: s.user.id, path, url, name: `${label}.${extFor(asset.mime)}`.slice(0, 120), mime: asset.mime, size: buf.byteLength })
      .select("id")
      .single<{ id: string }>();
    if (ae || !att) {
      await cleanup();
      throw ae ?? new PinoutError("unknown");
    }

    const { data: message, error: pe } = await asUser(s.token)
      .rpc("post_message", { p_room_id: room.id, p_kind: "studio", p_body: "", p_data: { label, ...(share ? { prompt: gen.prompt } : {}) }, p_attachment_id: att.id })
      .single();
    if (pe) {
      await cleanup(att.id);
      throw pe;
    }
    return NextResponse.json({ message, room: roomSlug, roomId: room.id });
  } catch (e) {
    return errorResponse(e);
  }
}
