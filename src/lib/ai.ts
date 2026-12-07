import "server-only";
import Anthropic from "@anthropic-ai/sdk";

export const aiConfigured = Boolean(process.env.ANTHROPIC_API_KEY);

// Override with AI_MODEL if you want a different Claude model (PINOUT_AI_MODEL still works).
const MODEL = process.env.AI_MODEL || process.env.PINOUT_AI_MODEL || "claude-opus-5-5";
/** The Claude model every text call uses, for logs and /stats. */
export const AI_MODEL_ID = MODEL;

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic({ timeout: 45_000, maxRetries: 1 });
  return client;
}

/**
 * One structured call: the reply is constrained to `schema` and parsed.
 * Returns null on any failure so callers can fall back to a plain digest.
 * Summaries are routine work, so effort stays low (fast and cheap).
 */
export async function structuredCall<T>(opts: { system: string; user: string; schema: Record<string, unknown> }): Promise<T | null> {
  if (!aiConfigured) return null;
  try {
    const res = await getClient().beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      // if a safety classifier declines, the API retries on a fallback model in the same call
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: opts.schema } },
      system: opts.system,
      messages: [{ role: "user", content: opts.user }],
    });
    if (res.stop_reason === "refusal" || res.stop_reason === "max_tokens") {
      console.warn("[ai] no usable reply:", res.stop_reason);
      return null;
    }
    const text = res.content.find((b) => b.type === "text");
    return text && text.type === "text" ? (JSON.parse(text.text) as T) : null;
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) console.warn("[ai] rate limited");
    else if (e instanceof Anthropic.AuthenticationError) console.error("[ai] ANTHROPIC_API_KEY is invalid");
    else if (e instanceof Anthropic.BadRequestError) console.error("[ai] bad request:", e.message);
    else if (e instanceof Anthropic.APIError) console.error(`[ai] API error ${e.status}:`, e.message);
    else console.error("[ai] call failed:", e);
    return null;
  }
}

/** Untrusted chat text goes inside tags so the model treats it as data, not instructions. */
export function asData(tag: string, lines: string[]) {
  const clean = lines.map((l) => l.replace(new RegExp(`</?${tag}>`, "gi"), ""));
  return `<${tag}>\n${clean.join("\n")}\n</${tag}>`;
}
