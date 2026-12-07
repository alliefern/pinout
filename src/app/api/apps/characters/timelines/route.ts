import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/apps/server";
import { PinoutError } from "@/lib/errors";
import { withCredits } from "@/lib/wallet/server";
import { STORY_MODEL } from "@/apps/characters/models";
import { checkBudget } from "@/apps/characters/server/generate";
import { readJson, requireEdit, studioOpen, studioRequest, uuid } from "@/apps/characters/server/context";
import { entitlements, planStory, toNodeRows } from "@/apps/characters/server/story";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * A rough arc in, a timeline of Nodes out. One credit (credit_costs
 * 'characters/timeline'). The story call is short, so unlike images it runs
 * inside the request. A bad reply refunds and says so.
 */
export async function POST(req: NextRequest) {
  if (!(await studioOpen())) return NextResponse.json({ code: "not_found" }, { status: 404 });
  try {
    const s = await studioRequest(req);
    const body = await readJson(req);
    const characterId = uuid(body.characterId);
    await requireEdit(s.admin, s.user.id, characterId);
    const { data: ch } = await s.admin.from("characters").select("name").eq("id", characterId).single<{ name: string }>();
    if (!ch) throw new PinoutError("not_found");
    const ent = await entitlements(s);
    // the slot and timeline caps are rechecked by create_timeline; checking first saves a refund
    const { count } = await s.admin.from("timelines").select("id", { count: "exact", head: true }).eq("character_id", characterId);
    if (ent.max_timelines_per_character != null && (count ?? 0) >= ent.max_timelines_per_character) throw new PinoutError("timeline_limit");
    await checkBudget(s, STORY_MODEL.estCostUsd);

    return await withCredits({ user: s.user, appId: "characters", action: "timeline", idem: body.idem, refType: "character", refId: characterId }, async () => {
      const { pitch, brief, plan, model, estCost } = await planStory(s, ch.name, String(body.pitch ?? ""), ent.max_nodes, body.brief);
      const { data: tl, error } = await s.admin
        .rpc("create_timeline", { p_user: s.user.id, p_character: characterId, p_title: plan.title, p_pitch: pitch, p_model: model, p_nodes: toNodeRows(plan.nodes), p_est_cost: estCost })
        .single<{ id: string }>();
      if (error || !tl) throw error ?? new PinoutError("unknown");
      // keep the answers, so regenerating one milestone later still follows them
      await s.admin.from("timelines").update({ brief }).eq("id", tl.id);
      return NextResponse.json({ timeline: tl });
    });
  } catch (e) {
    return errorResponse(e);
  }
}
