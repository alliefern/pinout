import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/apps/server";
import { PinoutError } from "@/lib/errors";
import { cleanText, DNA_VERSION, parseDna } from "@/apps/characters/dna";
import { checkScenePrompt } from "@/apps/characters/prompt";
import { readJson, requireEdit, studioOpen, studioRequest, uuid } from "@/apps/characters/server/context";
import { removeAssets } from "@/apps/characters/server/storage";

export const runtime = "nodejs";

function validDna(raw: unknown) {
  const r = parseDna(raw);
  if (!r.ok) throw new PinoutError("bad_dna");
  if (r.dna.signature.extra && checkScenePrompt(r.dna.signature.extra)) throw new PinoutError("bad_prompt", checkScenePrompt(r.dna.signature.extra)!);
  return r.dna;
}

/** Create a character. The slot limit is enforced by create_character, not here. */
export async function POST(req: NextRequest) {
  if (!(await studioOpen())) return NextResponse.json({ code: "not_found" }, { status: 404 });
  try {
    const s = await studioRequest(req);
    const body = await readJson(req);
    const name = cleanText(String(body.name ?? "")).slice(0, 40);
    if (!name) throw new PinoutError("empty");
    if (checkScenePrompt(name, 40)) throw new PinoutError("bad_prompt", checkScenePrompt(name, 40)!);
    const dna = validDna(body.dna);
    const { data, error } = await s.admin.rpc("create_character", { p_user: s.user.id, p_name: name, p_dna: dna }).single();
    if (error) throw error;
    return NextResponse.json({ character: data });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Save the DNA. (Renames go through the rename_character RPC from the browser.) */
export async function PATCH(req: NextRequest) {
  if (!(await studioOpen())) return NextResponse.json({ code: "not_found" }, { status: 404 });
  try {
    const s = await studioRequest(req);
    const body = await readJson(req);
    const id = uuid(body.id);
    await requireEdit(s.admin, s.user.id, id);
    const dna = validDna(body.dna);
    const { data, error } = await s.admin
      .from("characters")
      .update({ dna, dna_version: DNA_VERSION, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", s.user.id)
      .select("*")
      .single();
    if (error) throw error;
    return NextResponse.json({ character: data });
  } catch (e) {
    return errorResponse(e);
  }
}

/**
 * Delete a character and everything it made: reference photos and generated
 * images (files and rows), timelines, nodes, pins. Files dropped into chat stay
 * in chat, since they're posts now; deleting the message removes those.
 * Allowed for view-only characters too: you can always delete your own stuff.
 */
export async function DELETE(req: NextRequest) {
  if (!(await studioOpen())) return NextResponse.json({ code: "not_found" }, { status: 404 });
  try {
    const s = await studioRequest(req);
    const id = uuid(new URL(req.url).searchParams.get("id"));
    const { data: ch } = await s.admin.from("characters").select("id").eq("id", id).eq("user_id", s.user.id).maybeSingle();
    if (!ch) throw new PinoutError("not_found");
    const open = await s.admin.from("generations").select("id", { count: "exact", head: true }).eq("character_id", id).in("status", ["queued", "running"]);
    if ((open.count ?? 0) > 0) throw new PinoutError("too_many_jobs");

    const [refs, gens] = await Promise.all([
      s.admin.from("character_refs").select("asset_id").eq("character_id", id),
      s.admin.from("generations").select("asset_id").eq("character_id", id).not("asset_id", "is", null),
    ]);
    if (refs.error || gens.error) throw refs.error ?? gens.error;
    await removeAssets(s.admin, s.user.id, [...(refs.data ?? []), ...(gens.data ?? [])].map((r) => r.asset_id as string));
    const del = await s.admin.from("characters").delete().eq("id", id).eq("user_id", s.user.id);
    if (del.error) throw del.error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
