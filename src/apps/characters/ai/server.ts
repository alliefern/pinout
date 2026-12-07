import "server-only";
/**
 * Picks the adapters for a request. Mock unless every one of these is true:
 *   - AI_MODE is exactly "live"
 *   - this isn't a Vercel preview (VERCEL_ENV !== "preview")
 *   - the provider key is set (FAL_KEY / GEMINI_API_KEY)
 *   - the tier has a verified endpoint (models.ts or its env override)
 * Anything missing means mock, or for a half-configured live setup, a refusal
 * with ai_unavailable. Nothing goes live by accident from a missing variable.
 *
 * The live fal and Gemini adapters aren't written yet: their endpoints, client
 * packages and request shapes couldn't be checked against the vendor docs from
 * the build container (see models.ts). Until they are, live mode refuses.
 */
import { PinoutError } from "@/lib/errors";
import { endpointFor, type Tier } from "../models";
import { mockImageAdapter, mockStoryAdapter } from "./mock";
import type { ImageAdapter, StoryAdapter } from "./types";

export type AiMode = "mock" | "live";

export function aiMode(env: Record<string, string | undefined> = process.env): AiMode {
  if (env.AI_MODE !== "live") return "mock";
  if (env.VERCEL_ENV === "preview") return "mock";
  return "live";
}

function mockOpts(env: Record<string, string | undefined>) {
  const rate = Number(env.MOCK_FAIL_RATE ?? 0);
  const delay = Number(env.MOCK_DELAY_MS ?? 2500);
  return { failRate: Number.isFinite(rate) ? rate : 0, delayMs: Number.isFinite(delay) ? delay : 2500 };
}

export function imageAdapterFor(tier: Tier, env: Record<string, string | undefined> = process.env): ImageAdapter {
  if (aiMode(env) === "mock") return mockImageAdapter(mockOpts(env));
  if (!env.FAL_KEY || !endpointFor(tier, env)) {
    console.error(`[studio] AI_MODE=live but the ${tier} tier has no key or verified endpoint; refusing`);
    throw new PinoutError("ai_unavailable");
  }
  console.error("[studio] live image adapter not implemented yet; refusing");
  throw new PinoutError("ai_unavailable");
}

/** Which adapter a finalize call should use: whatever the job was submitted with. */
export function imageAdapterForProvider(provider: string, tier: Tier, env: Record<string, string | undefined> = process.env): ImageAdapter {
  if (provider === "mock") return mockImageAdapter(mockOpts(env));
  return imageAdapterFor(tier, env);
}

export function storyAdapter(env: Record<string, string | undefined> = process.env): StoryAdapter {
  if (aiMode(env) === "mock") return mockStoryAdapter();
  if (!env.GEMINI_API_KEY || !env.GEMINI_STORY_MODEL) {
    console.error("[studio] AI_MODE=live but GEMINI_API_KEY or GEMINI_STORY_MODEL is missing; refusing");
    throw new PinoutError("ai_unavailable");
  }
  console.error("[studio] live story adapter not implemented yet; refusing");
  throw new PinoutError("ai_unavailable");
}
