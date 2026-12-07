import "server-only";
import { PinoutError } from "@/lib/errors";
import { withCredits } from "@/lib/wallet/server";
import { IMAGE_MODELS, MOCK_MODEL_KEY, type Tier } from "../models";
import { buildImagePrompt, PORTRAIT_SCENE, SCENE_MAX } from "../prompt";
import { aiMode } from "@/lib/ai/providers";
import { imageProviderFor } from "./providers";
import { cleanText, parseDna } from "../dna";
import { checkPrompt } from "./check";
import { requireEdit, type Studio } from "./context";
import type { GenerationRow } from "./finalize";
import { BUCKET, SIGNED_URL_SECONDS } from "./storage";

export type GenerateInput = {
  characterId: string;
  scene: string;
  tier: Tier;
  source: "node" | "library" | "custom" | "chat" | "portrait";
  nodeId: string | null;
  libraryPromptId: string | null;
  idem: unknown;
};

/** AI_DAILY_BUDGET_USD as a number. Live mode refuses without one; mock costs nothing. */
export function dailyBudget(env: Record<string, string | undefined> = process.env): number | null {
  const raw = env.AI_DAILY_BUDGET_USD?.trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** The global kill switch: live mode refuses once today's estimated spend would pass AI_DAILY_BUDGET_USD, or if it's unset. */
export async function checkBudget(s: Studio, estCost: number) {
  if (aiMode() !== "live") return;
  const { data, error } = await s.admin.rpc("generation_load", { p_user: s.user.id }).single<{ global_cost_today: number | string }>();
  if (error || !data) throw error ?? new PinoutError("unknown");
  const budget = dailyBudget();
  if (budget === null || Number(data.global_cost_today) + estCost > budget) {
    console.warn("[studio] daily AI budget reached or unset; refusing");
    throw new PinoutError("ai_unavailable");
  }
}

/**
 * The caps, in the order a person would want to hear about them: too many jobs
 * right now, then today's personal cap, then the global kill switch.
 */
export async function checkLoad(s: Studio, estCost: number) {
  const [{ data: ent, error: e1 }, { data: load, error: e2 }] = await Promise.all([
    s.admin.rpc("entitlements_for", { p_user: s.user.id }).single<{ concurrent_jobs: number; daily_generations: number }>(),
    s.admin.rpc("generation_load", { p_user: s.user.id }).single<{ open_jobs: number; today: number }>(),
  ]);
  if (e1 || e2 || !ent || !load) throw e1 ?? e2 ?? new PinoutError("unknown");
  if (load.open_jobs >= ent.concurrent_jobs) throw new PinoutError("too_many_jobs");
  if (load.today >= ent.daily_generations) throw new PinoutError("daily_cap");
  await checkBudget(s, estCost);
}

/**
 * Spend, queue, return. Never waits for the image: the client polls the status
 * route, which calls finalize(). If the submit fails the job is finished as
 * failed right here, which refunds through finish_generation (once).
 */
export async function startGeneration(s: Studio, input: GenerateInput): Promise<GenerationRow> {
  const portrait = input.source === "portrait";
  if (portrait) input = { ...input, tier: "standard", nodeId: null, libraryPromptId: null };
  const scene = portrait ? PORTRAIT_SCENE : cleanText(input.scene).slice(0, SCENE_MAX);
  await requireEdit(s.admin, s.user.id, input.characterId);
  if (!portrait) await checkPrompt(scene);

  const { data: ch, error } = await s.admin.from("characters").select("id, name, dna").eq("id", input.characterId).single<{ id: string; name: string; dna: unknown }>();
  if (error || !ch) throw new PinoutError("not_found");
  const dna = parseDna(ch.dna);
  if (!dna.ok) throw new PinoutError("bad_dna");

  let wardrobe: string | undefined;
  if (input.nodeId) {
    const { data: node } = await s.admin
      .from("timeline_nodes")
      .select("wardrobe, timelines!inner(character_id, user_id)")
      .eq("id", input.nodeId)
      .eq("timelines.character_id", ch.id)
      .eq("timelines.user_id", s.user.id)
      .maybeSingle<{ wardrobe: string }>();
    if (!node) throw new PinoutError("not_found");
    wardrobe = node.wardrobe || undefined;
  }

  const model = IMAGE_MODELS[input.tier];
  const mock = aiMode() === "mock";
  const estCost = mock ? 0 : model.estCostUsd;
  // pick the adapter before spending, so a misconfigured live mode refuses for free
  const adapter = imageProviderFor(input.tier);
  await checkLoad(s, estCost);

  // locked references travel with the request, up to what the model takes. A new
  // portrait is drawn from the DNA and uploaded photos only, never the old portrait,
  // or every reshoot would drift further from the DNA.
  let refQuery = s.admin
    .from("character_refs")
    .select("position, assets!inner(storage_path, moderation)")
    .eq("character_id", ch.id)
    .eq("locked", true)
    .eq("assets.moderation", "clean");
  if (portrait) refQuery = refQuery.eq("portrait", false);
  const { data: refs } = await refQuery.order("position").limit(model.maxRefs);
  const paths = (refs ?? []).map((r) => (r.assets as unknown as { storage_path: string }).storage_path);
  let refUrls: string[] = [];
  if (paths.length && !mock) {
    const signed = await s.admin.storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
    if (signed.error) throw signed.error;
    refUrls = signed.data.map((x) => x.signedUrl).filter(Boolean) as string[];
  }

  const prompt = buildImagePrompt({ name: ch.name, dna: dna.dna, scene, wardrobe, refCount: paths.length, portrait });

  return withCredits({ user: s.user, appId: "characters", action: model.action, idem: input.idem, refType: "character", refId: ch.id }, async (charge) => {
    const { data: row, error: ie } = await s.admin
      .from("generations")
      .insert({
        user_id: s.user.id,
        character_id: ch.id,
        node_id: input.nodeId,
        prompt: scene,
        prompt_source: input.source,
        library_prompt_id: input.libraryPromptId,
        tier: input.tier,
        model_key: mock ? MOCK_MODEL_KEY : model.key,
        ledger_id: charge.ledgerId,
        credits_spent: charge.credits ?? 0,
        status: "queued",
        provider: adapter.provider,
        est_cost_usd: estCost,
      })
      .select("*")
      .single<GenerationRow>();
    if (ie || !row) throw ie ?? new PinoutError("unknown");

    try {
      const requestId = await adapter.submit({ prompt, refUrls, mockTitle: ch.name, mockCaption: scene });
      const { data: running } = await s.admin
        .from("generations")
        .update({ status: "running", provider_request_id: requestId })
        .eq("id", row.id)
        .eq("status", "queued")
        .select("*")
        .single<GenerationRow>();
      return running ?? row;
    } catch (e) {
      console.error("[studio] submit failed", e instanceof Error ? e.message : e);
      const { data: failed } = await s.admin.rpc("finish_generation", { p_generation: row.id, p_ok: false, p_asset: null, p_error: "submit_failed" }).single<GenerationRow>();
      return failed ?? row;
    }
  });
}
