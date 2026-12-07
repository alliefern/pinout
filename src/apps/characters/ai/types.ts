/**
 * The thin interface in front of every AI vendor (brief section 2: "put your own
 * thin interface in front of the vendor so you can route around it"). Routes talk
 * to these, never to a vendor SDK directly.
 */
import type { StoryPlan } from "../story";
import type { Tier } from "../models";

export type ImageJob = {
  tier: Tier;
  /** the full prompt from buildImagePrompt */
  prompt: string;
  /** short-lived signed URLs for the locked references */
  refUrls: string[];
  /** for the mock's drawing only */
  characterName: string;
  scene: string;
};

export type ImageStatus =
  | { state: "running" }
  | { state: "done"; bytes: Uint8Array; mime: "image/svg+xml" | "image/png" | "image/jpeg" | "image/webp" }
  | { state: "failed"; error: string };

export interface ImageAdapter {
  readonly provider: string;
  readonly modelKey: string;
  /** queue the job and return the vendor's request id. Never waits for the image. */
  submit(job: ImageJob): Promise<string>;
  /** check a queued job. `job` is passed back in so stateless adapters (the mock) can draw it. */
  status(requestId: string, job: ImageJob): Promise<ImageStatus>;
}

export type StoryInput = { name: string; pitch: string; maxNodes: number };

export interface StoryAdapter {
  readonly provider: string;
  readonly modelKey: string;
  /** a validated plan, or throws PinoutError("bad_timeline") */
  plan(input: StoryInput): Promise<StoryPlan>;
}
