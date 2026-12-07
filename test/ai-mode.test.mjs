// Nothing goes live by accident: every missing or wrong piece means mock or a refusal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { aiMode, mockImageOptions } from "../src/lib/ai/providers/index.ts";
import { imageProviderFor, imageProviderByName, storyProvider } from "../src/apps/characters/server/providers.ts";
import { IMAGE_MODELS } from "../src/apps/characters/models.ts";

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
  const env = { FAL_KEY: "fal_test", ANTHROPIC_API_KEY: "sk-test" };
  assert.equal(imageProviderFor("standard", env).provider, "mock");
  assert.equal(imageProviderFor("premium", env).provider, "mock");
  assert.equal(storyProvider(env).provider, "mock");
});

test("live mode with a key missing refuses instead of guessing", () => {
  const live = { AI_MODE: "live", VERCEL_ENV: "production" };
  refuses(() => imageProviderFor("standard", live));
  refuses(() => imageProviderFor("premium", { ...live, FAL_KEY: "   " }));
  refuses(() => storyProvider(live));
});

test("live mode with FAL_KEY uses fal, on the verified endpoints", () => {
  const live = { AI_MODE: "live", VERCEL_ENV: "production", FAL_KEY: "fal_test" };
  const std = imageProviderFor("standard", live);
  assert.equal(std.provider, "fal");
  assert.equal(std.modelKey, IMAGE_MODELS.standard.key);
  assert.equal(imageProviderFor("premium", live).modelKey, IMAGE_MODELS.premium.key);
});

test("a fal job keeps polling on fal after AI_MODE flips back to mock: it was paid for", () => {
  assert.equal(imageProviderByName("fal", "standard", { FAL_KEY: "fal_test" }).provider, "fal");
  // without the key there's nothing to poll with; the mock never pretends to finish a real job
  assert.equal(imageProviderByName("fal", "standard", {}).provider, "mock");
});

test("a job queued in mock mode is still polled by the mock after a switch to live", () => {
  assert.equal(imageProviderByName("mock", "standard", { AI_MODE: "live", VERCEL_ENV: "production" }).provider, "mock");
});

test("MOCK_FAIL_RATE and MOCK_DELAY_MS are read safely", () => {
  assert.deepEqual(mockImageOptions({}), { failRate: 0, delayMs: 2500 });
  assert.deepEqual(mockImageOptions({ MOCK_FAIL_RATE: "1", MOCK_DELAY_MS: "0" }), { failRate: 1, delayMs: 0 });
  assert.deepEqual(mockImageOptions({ MOCK_FAIL_RATE: "lots", MOCK_DELAY_MS: "soon" }), { failRate: 0, delayMs: 2500 });
});
