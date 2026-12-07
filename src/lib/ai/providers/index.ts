import "server-only";
/**
 * Mock or live, for every app. Mock unless AI_MODE is exactly "live" and this
 * isn't a Vercel preview, so nothing goes live by accident from a missing or
 * misspelled variable. Each app still picks its own provider and refuses when a
 * live key or endpoint is missing.
 */
export type AiMode = "mock" | "live";
type Env = Record<string, string | undefined>;

export function aiMode(env: Env = process.env): AiMode {
  if (env.AI_MODE !== "live") return "mock";
  if (env.VERCEL_ENV === "preview") return "mock";
  return "live";
}

/** MOCK_DELAY_MS and MOCK_FAIL_RATE, read safely. */
export function mockImageOptions(env: Env = process.env) {
  const rate = Number(env.MOCK_FAIL_RATE ?? 0);
  const delay = Number(env.MOCK_DELAY_MS ?? 2500);
  return { failRate: Number.isFinite(rate) ? rate : 0, delayMs: Number.isFinite(delay) ? delay : 2500 };
}
