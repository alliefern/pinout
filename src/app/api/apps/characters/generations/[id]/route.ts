import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/apps/server";
import { PinoutError } from "@/lib/errors";
import { studioOpen, studioRequest, uuid } from "@/apps/characters/server/context";
import { finalize, type GenerationRow } from "@/apps/characters/server/finalize";
import { removeAssets } from "@/apps/characters/server/storage";

export const runtime = "nodejs";
export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

/** Status poll. Moves the job forward if it's ready (finalize is idempotent). */
export async function GET(req: NextRequest, ctx: Ctx) {
  if (!(await studioOpen())) return NextResponse.json({ code: "not_found" }, { status: 404 });
  try {
    const s = await studioRequest(req);
    const id = uuid((await ctx.params).id);
    const { data: row } = await s.admin.from("generations").select("*").eq("id", id).eq("user_id", s.user.id).maybeSingle<GenerationRow>();
    if (!row) throw new PinoutError("not_found");
    return NextResponse.json({ generation: await finalize(s.admin, row) });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Delete a finished image: its file, its asset row, its pins and the generation row. The ledger keeps the spend. */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  if (!(await studioOpen())) return NextResponse.json({ code: "not_found" }, { status: 404 });
  try {
    const s = await studioRequest(req);
    const id = uuid((await ctx.params).id);
    const { data: row } = await s.admin.from("generations").select("id, status, asset_id").eq("id", id).eq("user_id", s.user.id).maybeSingle<Pick<GenerationRow, "id" | "status" | "asset_id">>();
    if (!row) throw new PinoutError("not_found");
    if (row.status === "queued" || row.status === "running") throw new PinoutError("too_many_jobs");
    if (row.asset_id) await removeAssets(s.admin, s.user.id, [row.asset_id]);
    const del = await s.admin.from("generations").delete().eq("id", id).eq("user_id", s.user.id);
    if (del.error) throw del.error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
