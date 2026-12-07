import "server-only";
/**
 * Google Gemini structured-output provider. Not written yet, on purpose: the
 * client package and its structured-output fields couldn't be checked against
 * Google's docs from the build container. Refuses with ai_unavailable, so live
 * mode fails closed.
 *
 * To write it: confirm the SDK package (or plain fetch) and how it takes a JSON
 * schema, implement generateStructured, and run every reply through req.validate
 * before returning it. The model name comes from GEMINI_STORY_MODEL, never a constant.
 */
import { PinoutError } from "@/lib/errors";
import type { StructuredProvider } from "./types";

export function geminiStructuredProvider(_cfg: { key: string; model: string }): StructuredProvider {
  console.error("[ai] the Gemini provider isn't written yet; refusing");
  throw new PinoutError("ai_unavailable");
}
