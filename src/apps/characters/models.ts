/**
 * Which AI models the studio uses. Model names and endpoints live here and
 * nowhere else in the code.
 *
 * The rule (brief section 7): don't guess model IDs. Every endpoint below was
 * read off fal.ai's own model and API pages on December 7, 2026, with the input
 * fields and prices. Re-read them before changing anything here.
 *
 *   standard: FLUX.2 [klein] 9B, Black Forest Labs, through fal
 *     with references: fal-ai/flux-2/klein/9b/edit (image_urls required, max 4)
 *     without:         fal-ai/flux-2/klein/9b
 *     price: $0.009 to $0.011 per megapixel of input and output (the page shows
 *     both). Inputs are resized to 1 MP, so 2 references + 1 output = about $0.033.
 *   premium: Nano Banana 2 (Google's Gemini 3.1 Flash Image), through fal
 *     with references: fal-ai/nano-banana-2/edit (image_urls)
 *     without:         fal-ai/nano-banana-2
 *     price: $0.08 per image at 1K. 2K is 1.5x, 4K is 2x. We ask for 1K.
 *
 * estCostUsd rounds those up, so the daily budget kill switch errs toward
 * stopping early. It's an estimate for the kill switch and /stats, never a
 * price: what a person pays comes from credit_costs in the database.
 */

export type Tier = "standard" | "premium";

export type ImageModel = {
  key: string;
  tier: Tier;
  provider: "fal";
  /** fal endpoint when there are reference images */
  editEndpoint: string;
  /** fal endpoint when there are none */
  textEndpoint: string;
  /** reference images we send per call (the endpoint may take more; each one costs) */
  maxRefs: number;
  /** the credit_costs action this tier charges */
  action: "standard_image" | "premium_image";
  /** fallback credits if credit_costs can't be read; the database wins */
  credits: number;
  estCostUsd: number;
  /** ISO date the endpoints, fields and price were read off fal.ai */
  verifiedOn: string;
  /** the request body for this model, from its API page's input schema */
  input: (prompt: string, refUrls: string[]) => Record<string, unknown>;
};

export const IMAGE_MODELS: Record<Tier, ImageModel> = {
  standard: {
    key: "flux2-klein-9b",
    tier: "standard",
    provider: "fal",
    editEndpoint: "fal-ai/flux-2/klein/9b/edit",
    textEndpoint: "fal-ai/flux-2/klein/9b",
    maxRefs: 2,
    action: "standard_image",
    credits: 1,
    estCostUsd: 0.04,
    verifiedOn: "2026-12-07",
    input: (prompt, refUrls) => ({
      prompt,
      ...(refUrls.length ? { image_urls: refUrls } : {}),
      image_size: "portrait_4_3",
      num_images: 1,
      output_format: "png",
      // fal's own checker: flagged images come back black and has_nsfw_concepts true
      enable_safety_checker: true,
    }),
  },
  premium: {
    key: "nano-banana-2",
    tier: "premium",
    provider: "fal",
    editEndpoint: "fal-ai/nano-banana-2/edit",
    textEndpoint: "fal-ai/nano-banana-2",
    maxRefs: 3,
    action: "premium_image",
    credits: 3,
    estCostUsd: 0.1,
    verifiedOn: "2026-12-07",
    input: (prompt, refUrls) => ({
      prompt,
      ...(refUrls.length ? { image_urls: refUrls } : {}),
      aspect_ratio: "3:4",
      resolution: "1K",
      num_images: 1,
      output_format: "png",
      // 1 is strictest, 6 loosest; the page's default is 4
      safety_tolerance: "2",
    }),
  },
};

export type StoryModel = {
  key: string;
  provider: "anthropic";
  estCostUsd: number;
  notes: string;
};

/**
 * Story timelines (and the prompt chat) go through Claude with the key the app
 * already has. The model is whatever src/lib/ai.ts picks (AI_MODEL overrides
 * it). At the default's price, $4 in and $20 out per million tokens, a timeline
 * is roughly 2k in and 3k out, so about $0.07; budget $0.10.
 */
export const STORY_MODEL: StoryModel = {
  key: "story-v2",
  provider: "anthropic",
  estCostUsd: 0.1,
  notes: "Claude through src/lib/ai.ts. Check the real cost on Anthropic's console after day one.",
};

/** The mock providers cost nothing, but they still log a model key so /stats can tell them apart. */
export { MOCK_MODEL_KEY } from "@/lib/ai/providers/mock";

export const isTier = (x: unknown): x is Tier => x === "standard" || x === "premium";

/** owner/app of a fal endpoint: queue status and result URLs use only these two segments (fal's queue docs). */
export function falAppPath(endpoint: string): string {
  return endpoint.split("/").slice(0, 2).join("/");
}
