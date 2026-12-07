import "server-only";
/**
 * fal.ai image provider. Not written yet, on purpose.
 *
 * The brief says not to guess model IDs or request shapes, and the build
 * container couldn't reach fal.ai or npm to check them (see
 * src/apps/characters/models.ts). So this refuses with ai_unavailable, and live
 * mode fails closed instead of calling an endpoint nobody has read.
 *
 * To write it: read the endpoint's page on fal.ai and note the date, then
 * implement submit (queue the request, return its id) and status (poll it, then
 * download the image bytes) against ImageProvider. Send refUrls as the
 * endpoint's reference-image field, and never more than the endpoint allows.
 */
import { PinoutError } from "@/lib/errors";
import type { ImageProvider } from "./types";

export function falImageProvider(_cfg: { key: string; endpoint: string }): ImageProvider {
  console.error("[ai] the fal image provider isn't written yet; refusing");
  throw new PinoutError("ai_unavailable");
}
