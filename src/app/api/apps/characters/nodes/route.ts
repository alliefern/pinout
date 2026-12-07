import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/apps/server";
import { PinoutError } from "@/lib/errors";
import { withCredits } from "@/lib/wallet/server";
import { STORY_MODEL } from "@/apps/characters/models";
import { checkBudget } from "@/apps/characters/server/generate";
import { readJson, requireEdit, studioOpen, studioRequest, uuid } from "@/apps/characters/server/context";
import { planStory, toNodeRows } from "@/apps/characters/server/story";

export const runtime = "nodejs";
export const maxDuration = 60;

type NodeRow = { id: string; position: number; title: string; timelines: { id: string; pitch: string; brief: Record<string, unknown> | null; character_id: string; user_id: string } };

/**
 * Regenerate one Node: a fresh beat, wardrobe and prompts for the same spot in
 * the story, keeping its title. Charged at the timeline price, since it's the
 * same story-model call.
 */
export async function POST(req: NextRequest) {
  if (!(await studioOpen())) return NextResponse.json({ code: "not_found" }, { status: 404 });
  try {
    const s = await studioRequest(req);
    const body = await readJson(req);
    const nodeId = uuid(body.nodeId);
    const { data: node } = await s.admin
      .from("timeline_nodes")
      .select("id, position, title, timelines!inner(id, pitch, brief, character_id, user_id)")
      .eq("id", nodeId)
      .eq("timelines.user_id", s.user.id)
      .maybeSingle<NodeRow>();
    if (!node) throw new PinoutError("not_found");
    const tl = node.timelines;
    await requireEdit(s.admin, s.user.id, tl.character_id);
    const { data: ch } = await s.admin.from("characters").select("name").eq("id", tl.character_id).single<{ name: string }>();

    await checkBudget(s, STORY_MODEL.estCostUsd);

    return await withCredits({ user: s.user, appId: "characters", action: "timeline", idem: body.idem, refType: "node", refId: nodeId }, async () => {
      const focus = `${tl.pitch.slice(0, 450)}\n\nOnly the milestone called "${node.title.slice(0, 80)}" (step ${node.position + 1}) needs new scenes.`;
      const { plan } = await planStory(s, ch?.name ?? "", focus, 6, { ...(tl.brief ?? {}), milestones: null });
      const fresh = toNodeRows([plan.nodes[Math.min(node.position, plan.nodes.length - 1)]])[0];
      const { data, error } = await s.admin
        .from("timeline_nodes")
        .update({ beat: fresh.beat, wardrobe: fresh.wardrobe, prompts: fresh.prompts })
        .eq("id", nodeId)
        .select("*")
        .single();
      if (error) throw error;
      return NextResponse.json({ node: data });
    });
  } catch (e) {
    return errorResponse(e);
  }
}
