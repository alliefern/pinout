/**
 * Which AI models the studio uses. Model names and endpoints live here and in
 * env vars, nowhere else in the code.
 *
 * The rule (brief section 7): don't guess model IDs. Every endpoint must be read
 * off the vendor's own model page, with the date, before it goes in `endpoint`.
 *
 * Status on December 7, 2026: NOT VERIFIED. The build container couldn't reach
 * fal.ai, ai.google.dev or npmjs.com (DNS blocked or 403), so no endpoint is filled
 * in. Live mode refuses any tier whose endpoint is null, so this fails closed:
 * the studio runs in mock mode until someone verifies an endpoint and sets
 * either the env override or `endpoint` + `verifiedOn` below.
 *
 * Candidates from the brief's own notes (a third-party mirror of fal's price list,
 * read December 6 to 7, 2026, NOT confirmed on fal.ai):
 *   standard: FLUX.2 Klein 9B, about $0.006 per ~1 MP image
 *   premium:  Nano Banana 2 at 1K, about $0.08 per image (Nano Banana Pro, $0.15, stays out of v1)
 * estCostUsd below uses those numbers so the budget kill switch has something
 * conservative to sum. Re-check them when the endpoints are verified.
 *
 * Money: estCostUsd is in dollars because the generations table stores
 * numeric(10,4). It's an estimate for the kill switch and /stats, never a price.
 * What a person pays comes from credit_costs in the database.
 */

export type Tier = "standard" | "premium";

export type ImageModel = {
  key: string;
  tier: Tier;
  provider: "fal" | "google";
  /** the vendor endpoint ID, copied from its model page. null until verified. */
  endpoint: string | null;
  /** env var that overrides `endpoint` without a deploy */
  envOverride: string;
  /** reference images the endpoint accepts per call */
  maxRefs: number;
  /** the credit_costs action this tier charges */
  action: "standard_image" | "premium_image";
  /** fallback credits if credit_costs can't be read; the database wins */
  credits: number;
  estCostUsd: number;
  /** ISO date the endpoint, refs and price were read off the vendor page. null = never. */
  verifiedOn: string | null;
  notes: string;
};

export const IMAGE_MODELS: Record<Tier, ImageModel> = {
  standard: {
    key: "standard-v1",
    tier: "standard",
    provider: "fal",
    endpoint: null,
    envOverride: "FAL_STANDARD_ENDPOINT",
    maxRefs: 2,
    action: "standard_image",
    credits: 1,
    estCostUsd: 0.01,
    verifiedOn: null,
    notes: "Candidate: FLUX.2 Klein (edit / multi-reference). Confirm endpoint ID, reference count and price on fal.ai.",
  },
  premium: {
    key: "premium-v1",
    tier: "premium",
    provider: "fal",
    endpoint: null,
    envOverride: "FAL_PREMIUM_ENDPOINT",
    maxRefs: 3,
    action: "premium_image",
    credits: 3,
    estCostUsd: 0.08,
    verifiedOn: null,
    notes: "Candidate: Nano Banana 2 edit at 1K. Could also go to Google directly through the adapter. Confirm on the vendor page.",
  },
};

export type StoryModel = {
  key: string;
  provider: "google";
  /** env var holding the model name. Never hard-coded (brief section 7). */
  modelEnv: "GEMINI_STORY_MODEL";
  estCostUsd: number;
  verifiedOn: string | null;
  notes: string;
};

export const STORY_MODEL: StoryModel = {
  key: "story-v1",
  provider: "google",
  modelEnv: "GEMINI_STORY_MODEL",
  // the brief claims under $0.01 per timeline; unconfirmed, so budget for the claim's ceiling
  estCostUsd: 0.01,
  verifiedOn: null,
  notes: "Pick the cheapest Gemini text model that follows a JSON schema reliably. Confirm the SDK package and structured-output fields in Google's docs.",
};

/** The mock providers cost nothing, but they still log a model key so /stats can tell them apart. */
export { MOCK_MODEL_KEY } from "@/lib/ai/providers/mock";

export const isTier = (x: unknown): x is Tier => x === "standard" || x === "premium";

/** The endpoint live mode would call: the env override, then the verified constant, else null. */
export function endpointFor(tier: Tier, env: Record<string, string | undefined> = process.env): string | null {
  const m = IMAGE_MODELS[tier];
  const fromEnv = env[m.envOverride]?.trim();
  if (fromEnv) return fromEnv;
  return m.verifiedOn && m.endpoint ? m.endpoint : null;
}
