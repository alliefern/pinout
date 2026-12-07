// Nothing goes live by accident: every missing or wrong piece means mock or a refusal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { aiMode, mockImageOptions } from "../src/lib/ai/providers/index.ts";
import { imageProviderFor, imageProviderByName, storyProvider } from "../src/apps/characters/server/providers.ts";

const quiet = (fn) => {
  const err = console.error;
  console.error = () => {};
  try {
    return fn();
  } finally {
    console.error = err;
  }
};
const refuses = (fn) => assert.throws(() => quiet(fn), (e) => e.code === "ai_unavailable");

test("AI_MODE is mock unless it's exactly 'live' outside a preview", () => {
  assert.equal(aiMode({}), "mock");
  assert.equal(aiMode({ AI_MODE: "Live" }), "mock");
  assert.equal(aiMode({ AI_MODE: "live ", FAL_KEY: "k" }), "mock");
  assert.equal(aiMode({ AI_MODE: "true" }), "mock");
  assert.equal(aiMode({ AI_MODE: "live", VERCEL_ENV: "preview" }), "mock");
  assert.equal(aiMode({ AI_MODE: "live", VERCEL_ENV: "production" }), "live");
});

test("keys alone don't switch anything on", () => {
  const env = { FAL_KEY: "fal_test", GEMINI_API_KEY: "g_test", GEMINI_STORY_MODEL: "some-model", FAL_STANDARD_ENDPOINT: "vendor/model" };
  assert.equal(imageProviderFor("standard", env).provider, "mock");
  assert.equal(storyProvider(env).provider, "mock");
});

test("live mode with anything missing refuses instead of guessing", () => {
  const live = { AI_MODE: "live", VERCEL_ENV: "production" };
  refuses(() => imageProviderFor("standard", live));
  refuses(() => imageProviderFor("standard", { ...live, FAL_KEY: "fal_test" })); // no verified endpoint
  refuses(() => imageProviderFor("premium", { ...live, FAL_STANDARD_ENDPOINT: "vendor/model" })); // no key
  refuses(() => storyProvider({ ...live, GEMINI_API_KEY: "g_test" })); // no model name
  refuses(() => storyProvider({ ...live, GEMINI_STORY_MODEL: "some-model" })); // no key
});

test("fully configured live mode still refuses until the vendor providers are written", () => {
  const all = { AI_MODE: "live", VERCEL_ENV: "production", FAL_KEY: "fal_test", FAL_STANDARD_ENDPOINT: "vendor/model", GEMINI_API_KEY: "g_test", GEMINI_STORY_MODEL: "some-model" };
  refuses(() => imageProviderFor("standard", all));
  refuses(() => storyProvider(all));
});

test("a job queued in mock mode is still polled by the mock after a switch to live", () => {
  assert.equal(imageProviderByName("mock", "standard", { AI_MODE: "live", VERCEL_ENV: "production" }).provider, "mock");
});

test("MOCK_FAIL_RATE and MOCK_DELAY_MS are read safely", () => {
  assert.deepEqual(mockImageOptions({}), { failRate: 0, delayMs: 2500 });
  assert.deepEqual(mockImageOptions({ MOCK_FAIL_RATE: "1", MOCK_DELAY_MS: "0" }), { failRate: 1, delayMs: 0 });
  assert.deepEqual(mockImageOptions({ MOCK_FAIL_RATE: "lots", MOCK_DELAY_MS: "soon" }), { failRate: 0, delayMs: 2500 });
});
