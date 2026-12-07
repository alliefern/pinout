import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/apps/server";
import { studioOpen, studioRequest } from "@/apps/characters/server/context";

export const runtime = "nodejs";

/** "This is me, or I have permission to use these photos." Stored once, with the time. */
export async function POST(req: NextRequest) {
  if (!(await studioOpen())) return NextResponse.json({ code: "not_found" }, { status: 404 });
  try {
    const s = await studioRequest(req);
    const { error } = await s.admin.from("app_consents").upsert({ user_id: s.user.id, consent: "reference_photos" }, { onConflict: "user_id,consent", ignoreDuplicates: true });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
