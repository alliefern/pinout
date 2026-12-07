import "server-only";
/**
 * Structured text through Claude, using the same helper (and the same
 * ANTHROPIC_API_KEY) as the prompt library check, Sum up and the admin digest.
 * No new vendor, no new key.
 *
 * Anthropic's structured output doesn't take numeric, length or array-size
 * limits (minItems, maxLength and friends), so they're taken out of the schema
 * we send. Nothing is lost: every reply still goes through req.validate, which
 * enforces the real bounds and refuses anything outside them.
 */
import { AI_MODEL_ID, aiConfigured, structuredCall } from "@/lib/ai";
import { PinoutError } from "@/lib/errors";
import type { StructuredProvider } from "./types";

const UNSUPPORTED = new Set(["minItems", "maxItems", "minLength", "maxLength", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "pattern"]);

/** The schema minus the keywords Anthropic's structured output refuses. Exported for tests. */
export function forAnthropic(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(forAnthropic);
  if (!schema || typeof schema !== "object") return schema;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(schema as Record<string, unknown>)) {
    if (UNSUPPORTED.has(k)) continue;
    if (k === "enum" || k === "const" || k === "required" || k === "description") out[k] = v;
    // property names are data, not keywords: keep every name, clean each subschema
    else if ((k === "properties" || k === "$defs" || k === "definitions") && v && typeof v === "object")
      out[k] = Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([name, sub]) => [name, forAnthropic(sub)]));
    else out[k] = forAnthropic(v);
  }
  return out;
}

export function anthropicStructuredProvider(): StructuredProvider {
  if (!aiConfigured) {
    console.error("[ai] ANTHROPIC_API_KEY is missing; refusing");
    throw new PinoutError("ai_unavailable");
  }
  return {
    provider: "anthropic",
    modelKey: AI_MODEL_ID,
    async generateStructured(req) {
      const raw = await structuredCall<unknown>({ system: req.system, user: req.user, schema: forAnthropic(req.schema) as Record<string, unknown> });
      // structuredCall already logged why (refusal, rate limit, bad key...)
      if (raw === null) throw new PinoutError("ai_unavailable");
      return req.validate(raw);
    },
  };
}
