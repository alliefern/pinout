import "server-only";
/**
 * Which provider the studio uses for a request. Mock unless aiMode() is live
 * (see src/lib/ai/providers/index.ts). Live images need FAL_KEY; live stories
 * need ANTHROPIC_API_KEY. Anything missing is a refusal with ai_unavailable,
 * never a quiet fallback to mock (members would pay for placeholder pictures).
 */
import { PinoutError } from "@/lib/errors";
import { aiMode, mockImageOptions } from "@/lib/ai/providers";
import { anthropicStructuredProvider } from "@/lib/ai/providers/anthropic";
import { falImageProvider } from "@/lib/ai/providers/fal";
import { mockImageProvider, mockStructuredProvider } from "@/lib/ai/providers/mock";
import type { ImageProvider, StructuredProvider } from "@/lib/ai/providers/types";
import { IMAGE_MODELS, type Tier } from "../models";

type Env = Record<string, string | undefined>;

export function imageProviderFor(tier: Tier, env: Env = process.env): ImageProvider {
  if (aiMode(env) === "mock") return mockImageProvider(mockImageOptions(env));
  if (!env.FAL_KEY?.trim()) {
    console.error(`[studio] AI_MODE=live but FAL_KEY is missing; refusing the ${tier} tier`);
    throw new PinoutError("ai_unavailable");
  }
  const m = IMAGE_MODELS[tier];
  return falImageProvider({ key: env.FAL_KEY.trim(), modelKey: m.key, editEndpoint: m.editEndpoint, textEndpoint: m.textEndpoint, maxRefs: m.maxRefs, input: m.input });
}

/** The provider a finalize call should poll: whichever the job was submitted with. */
export function imageProviderByName(provider: string, tier: Tier, env: Env = process.env): ImageProvider {
  if (provider === "mock") return mockImageProvider(mockImageOptions(env));
  // a fal job keeps being polled by fal even if AI_MODE flips to mock: it was paid for
  if (provider === "fal" && env.FAL_KEY?.trim()) {
    const m = IMAGE_MODELS[tier];
    return falImageProvider({ key: env.FAL_KEY.trim(), modelKey: m.key, editEndpoint: m.editEndpoint, textEndpoint: m.textEndpoint, maxRefs: m.maxRefs, input: m.input });
  }
  return imageProviderFor(tier, env);
}

export function storyProvider(env: Env = process.env): StructuredProvider {
  if (aiMode(env) === "mock") return mockStructuredProvider();
  if (!env.ANTHROPIC_API_KEY?.trim()) {
    console.error("[studio] AI_MODE=live but ANTHROPIC_API_KEY is missing; refusing");
    throw new PinoutError("ai_unavailable");
  }
  return anthropicStructuredProvider();
}
