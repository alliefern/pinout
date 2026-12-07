import "server-only";
import { PinoutError } from "@/lib/errors";
import { cleanText } from "../dna";
import { STORY_MODEL } from "../models";
import { aiMode } from "@/lib/ai/providers";
import { briefProblem, briefText, cleanBrief, emptyBrief, PITCH_MAX, storyRequest, type StoryBrief, type StoryNode } from "../story";
import { storyProvider } from "./providers";
import { checkPrompt } from "./check";
import type { Studio } from "./context";

/** Nodes as the database stores them: prompts get ids so one can be edited in place. */
export function toNodeRows(nodes: StoryNode[]) {
  return nodes.map((n) => ({ title: n.title, beat: n.beat, wardrobe: n.wardrobe, prompts: n.prompts.map((text) => ({ id: crypto.randomUUID().slice(0, 8), text, edited: false })) }));
}

/** Ask the story model for a plan. Throws bad_timeline (refunded by withCredits) if the reply doesn't validate. */
export async function planStory(s: Studio, name: string, rawPitch: string, maxNodes: number, rawBrief?: unknown) {
  const pitch = cleanText(rawPitch).slice(0, PITCH_MAX);
  const brief: StoryBrief = rawBrief === undefined ? emptyBrief() : cleanBrief(rawBrief);
  const why = briefProblem(brief);
  if (why) throw new PinoutError("bad_prompt", why);
  // the model check reads the pitch and the answers, minus "Keep out" (a list of
  // things to leave out reads like the things themselves)
  await checkPrompt([pitch, briefText({ ...brief, avoid: "" })].filter(Boolean).join("\n"), "pitch");
  const adapter = storyProvider();
  const plan = await adapter.generateStructured(storyRequest({ name, pitch, maxNodes, brief }));
  const mock = aiMode() === "mock";
  return { pitch, brief, plan, model: `${adapter.provider}:${adapter.modelKey}`, estCost: mock ? 0 : STORY_MODEL.estCostUsd };
}

export async function entitlements(s: Studio) {
  const { data, error } = await s.admin.rpc("entitlements_for", { p_user: s.user.id }).single<{ max_nodes: number; max_timelines_per_character: number | null }>();
  if (error || !data) throw error ?? new PinoutError("unknown");
  return data;
}
