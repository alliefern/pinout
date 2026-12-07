import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/apps/server";
import { PinoutError } from "@/lib/errors";
import { aiMode } from "@/lib/ai/providers";
import { CHAT_DAILY_LIMIT, CHAT_EST_COST_USD, chatProblem, chatRequest, cleanMessages } from "@/apps/characters/chat";
import { checkBudget } from "@/apps/characters/server/generate";
import { readJson, requireEdit, studioOpen, studioRequest, uuid } from "@/apps/characters/server/context";
import { storyProvider } from "@/apps/characters/server/providers";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * The prompt chat. Free to the member, capped per day (bump_chat_usage). The
 * conversation lives in the browser and is sent fresh each turn; nothing typed
 * is stored here, only a count and an estimated cost for the daily AI budget.
 * Running a prompt it writes goes through /generate like any other shot.
 */
export async function POST(req: NextRequest) {
  if (!(await studioOpen())) return NextResponse.json({ code: "not_found" }, { status: 404 });
  try {
    const s = await studioRequest(req);
    const body = await readJson(req);
    const characterId = uuid(body.characterId);
    await requireEdit(s.admin, s.user.id, characterId);
    const messages = cleanMessages(body.messages);
    const why = chatProblem(messages);
    if (why) throw new PinoutError("bad_prompt", why);
    const { data: ch } = await s.admin.from("characters").select("name").eq("id", characterId).single<{ name: string }>();
    if (!ch) throw new PinoutError("not_found");

    const live = aiMode() === "live";
    await checkBudget(s, CHAT_EST_COST_USD);
    const { data: left, error } = await s.admin.rpc("bump_chat_usage", { p_user: s.user.id, p_limit: CHAT_DAILY_LIMIT, p_est_cost: live ? CHAT_EST_COST_USD : 0 });
    if (error) throw error;

    const reply = await storyProvider().generateStructured(chatRequest({ name: ch.name, messages }));
    return NextResponse.json({ ...reply, left: typeof left === "number" ? left : null });
  } catch (e) {
    return errorResponse(e);
  }
}
