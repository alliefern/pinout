import "server-only";
/**
 * Which provider the studio uses for a request. Mock unless aiMode() is live
 * (see src/lib/ai/providers/index.ts). In live mode it also needs the provider
 * key and, for images, a verified endpoint for the tier (models.ts or its env
 * override). Anything missing is a refusal with ai_unavailable, never a guess.
 */
import { PinoutError } from "@/lib/errors";
import { aiMode, mockImageOptions } from "@/lib/ai/providers";
import { falImageProvider } from "@/lib/ai/providers/fal";
import { geminiStructuredProvider } from "@/lib/ai/providers/gemini";
import { mockImageProvider, mockStructuredProvider } from "@/lib/ai/providers/mock";
import type { ImageProvider, StructuredProvider } from "@/lib/ai/providers/types";
import { endpointFor, type Tier } from "../models";

type Env = Record<string, string | undefined>;

export function imageProviderFor(tier: Tier, env: Env = process.env): ImageProvider {
  if (aiMode(env) === "mock") return mockImageProvider(mockImageOptions(env));
  const endpoint = endpointFor(tier, env);
  if (!env.FAL_KEY || !endpoint) {
    console.error(`[studio] AI_MODE=live but the ${tier} tier has no key or verified endpoint; refusing`);
    throw new PinoutError("ai_unavailable");
  }
  return falImageProvider({ key: env.FAL_KEY, endpoint });
}

/** The provider a finalize call should poll: whichever the job was submitted with. */
export function imageProviderByName(provider: string, tier: Tier, env: Env = process.env): ImageProvider {
  if (provider === "mock") return mockImageProvider(mockImageOptions(env));
  return imageProviderFor(tier, env);
}

export function storyProvider(env: Env = process.env): StructuredProvider {
  if (aiMode(env) === "mock") return mockStructuredProvider();
  if (!env.GEMINI_API_KEY || !env.GEMINI_STORY_MODEL) {
    console.error("[studio] AI_MODE=live but GEMINI_API_KEY or GEMINI_STORY_MODEL is missing; refusing");
    throw new PinoutError("ai_unavailable");
  }
  return geminiStructuredProvider({ key: env.GEMINI_API_KEY, model: env.GEMINI_STORY_MODEL });
}
