// The Character Builder flow, end to end, in demo mode with mock AI.
//
//   npm run dev                      (empty env: no Supabase, no AI keys)
//   npm run test:e2e                 (in a second terminal)
//
// Options: E2E_BASE_URL (default http://localhost:3000), --mobile (iPhone 13),
// --shots (save a screenshot per step to e2e/.out/). On failure it always saves
// e2e/.out/failure.png.
//
// Needs Playwright, which isn't a dependency of the app (it would only bloat the
// deploy). Once per machine:  npm i --no-save playwright && npx playwright install chromium
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

let playwright;
try {
  playwright = await import("playwright");
} catch {
  // a global install is only visible to require (NODE_PATH), not to import()
  try {
    playwright = createRequire(import.meta.url)("playwright");
  } catch {
    playwright = null;
  }
}
if (!playwright) {
  console.error("Playwright isn't installed. Once per machine:\n  npm i --no-save playwright && npx playwright install chromium");
  process.exit(2);
}
const { chromium, devices } = playwright;

const BASE = (process.env.E2E_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const MOBILE = process.argv.includes("--mobile");
const SHOTS = process.argv.includes("--shots");
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), ".out");
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext(MOBILE ? { ...devices["iPhone 13"] } : { viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
page.setDefaultTimeout(15_000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

let n = 0;
async function step(name, fn) {
  n++;
  await fn();
  if (SHOTS) await page.screenshot({ path: path.join(OUT, `${String(n).padStart(2, "0")}-${name.replace(/\W+/g, "-").toLowerCase()}.png`) });
  console.log(`  ✓ ${name}`);
}

const balance = async () => Number((await page.locator(".wallet-chip").innerText()).replace(/\D+/g, ""));
const settle = () => page.waitForTimeout(400);
const studioState = () =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith("goneshipping-demo-studio"))
      .map((k) => JSON.parse(localStorage.getItem(k)))
      .map((s) => ({ characters: s.characters.length, refs: s.refs.length, generations: s.generations.length, nodes: s.nodes.length })),
  );

try {
  console.log(`Character Builder, mock AI, ${MOBILE ? "iPhone 13" : "desktop"}, ${BASE}`);

  await step("demo mode with a signed-in member and a seeded library prompt", async () => {
    await page.goto(BASE + "/prompts");
    await page.waitForFunction(() => localStorage.getItem("goneshipping-demo-db-v2"), null, { timeout: 20_000 }).catch(() => {
      throw new Error("No demo database in localStorage. Run this against a server with empty Supabase env vars (demo mode).");
    });
    await page.evaluate(() => {
      const KEY = "goneshipping-demo-db-v2";
      const db = JSON.parse(localStorage.getItem(KEY));
      const base = Object.values(db.profiles).find((p) => p.id.startsWith("bot-"));
      db.profiles["e2e-member"] = { ...base, id: "e2e-member", handle: "e2e", pin: 99, is_admin: false, created_at: new Date(Date.now() - 30 * 864e5).toISOString(), wiring_note_at: new Date().toISOString() };
      db.library = [
        { id: "e2e-lib", message_id: "e2e-lib-msg", user_id: base.id, title: "Rainy window", body: "Close-up by a rain-streaked café window, soft gray daylight, reading a paperback.", category: "image", created_at: new Date().toISOString(), copies: 0, copies_week: 0, status: "live" },
      ];
      localStorage.setItem(KEY, JSON.stringify(db));
      localStorage.setItem("goneshipping-demo-uid-v2", "e2e-member");
      localStorage.setItem("goneshipping-makeover-dismissed", "1");
      Object.keys(localStorage).filter((k) => k.startsWith("goneshipping-demo-studio") || k === "goneshipping-mock-fail-rate").forEach((k) => localStorage.removeItem(k));
    });
  });

  await step("the studio opens in mock mode with 5 starter credits", async () => {
    await page.goto(BASE + "/apps/characters");
    await page.locator("input[placeholder=Betty]").waitFor();
    assert.equal(await balance(), 5);
  });

  await step("build a character with controls, no prompt", async () => {
    await page.fill("input[placeholder=Betty]", "Betty");
    await page.getByRole("button", { name: "40s" }).click();
    await page.getByRole("radio", { name: "Curly" }).click();
    await page.getByRole("switch", { name: "Freckles" }).click();
    const card = (await page.locator(".dna-card li").allInnerTexts()).join(" / ");
    assert.match(card, /40s/);
    assert.match(card, /curly/);
    assert.match(card, /freckles/);
    await page.getByRole("button", { name: "Create character" }).click();
    await page.waitForURL(/[?&]c=/);
    await page.locator(".mock-tag").first().waitFor();
  });

  await step("the free plan refuses a second character", async () => {
    await page.goto(BASE + "/apps/characters?new=1");
    await page.getByRole("heading", { name: /slots are full/ }).waitFor();
    await page.goBack();
  });

  await step("references need consent, then upload and lock", async () => {
    await page.getByRole("link", { name: "References" }).click();
    await page.locator("input[type=checkbox]").check();
    await page.getByRole("button", { name: "Agree" }).click();
    const png = await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 300;
      c.height = 360;
      const g = c.getContext("2d");
      g.fillStyle = "#c18a62";
      g.fillRect(0, 0, 300, 360);
      return c.toDataURL("image/png").split(",")[1];
    });
    const buffer = Buffer.from(png, "base64");
    await page.setInputFiles("input[type=file][multiple]", [
      { name: "front.png", mimeType: "image/png", buffer },
      { name: "side.png", mimeType: "image/png", buffer },
    ]);
    await page.waitForFunction(() => document.querySelectorAll("figure.result-card").length === 2);
  });

  await step("map the story: 1 credit, at least 3 nodes", async () => {
    await page.getByRole("link", { name: "Timeline" }).click();
    await page.fill('textarea[maxlength="600"]', "Betty is starting university for strings performance. Map out her first semester.");
    await page.locator(".gen-btn").click();
    await page.locator(".node-stop").first().waitFor();
    assert.ok((await page.locator(".node-stop").count()) >= 3);
    assert.equal(await balance(), 4);
  });

  await step("generate a shot in a node: 1 credit, then pin it", async () => {
    await page.locator(".node-card [aria-label^='Open ']").first().click();
    await page.locator(".node-drawer textarea").first().fill("Wide shot hauling a cello case up the dorm stairs on move-in day, morning light.");
    await page.locator(".node-drawer .gen-btn").first().click();
    await page.locator(".node-drawer .result-card").first().waitFor();
    assert.equal(await balance(), 3);
    await page.locator(".node-drawer .pin-key").first().click();
    await settle();
    await page.keyboard.press("Escape");
    await page.locator(".node-stop").first().locator(".node-thumb").first().waitFor();
  });

  await step("MOCK_FAIL_RATE=1: every job fails and every credit comes back", async () => {
    await page.evaluate(() => localStorage.setItem("goneshipping-mock-fail-rate", "1"));
    await page.locator(".node-card [aria-label^='Open ']").nth(1).click();
    const before = await balance();
    const imagesBefore = (await studioState())[0].generations;
    for (let i = 0; i < 3; i++) {
      await page.locator(".node-drawer .gen-btn").nth(i).click();
      await page.getByText("Your credits are back in your wallet").first().waitFor();
      await page.waitForTimeout(1500);
    }
    assert.equal(await balance(), before, "balance unchanged after three failures");
    assert.equal((await studioState())[0].generations, imagesBefore, "failed jobs leave no images");
    await page.evaluate(() => localStorage.removeItem("goneshipping-mock-fail-rate"));
    await page.keyboard.press("Escape");
  });

  await step("the rules check refuses kids before anything is spent", async () => {
    await page.locator(".node-card [aria-label^='Open ']").nth(2).click();
    await page.locator(".node-drawer textarea").first().fill("with a bunch of kids at the park");
    await page.getByText("The studio only makes adults").first().waitFor();
    assert.ok(await page.locator(".node-drawer .gen-btn").first().isDisabled());
    await page.keyboard.press("Escape");
  });

  await step("drop to chat lands in #artwork with a studio card", async () => {
    await page.getByRole("link", { name: "Gallery" }).click();
    await page.getByRole("button", { name: "Drop to chat" }).first().click();
    await page.getByRole("button", { name: "Drop it" }).click();
    await page.waitForURL(/\/chat/);
    const card = page.locator(".studio-card").last();
    await card.waitFor();
    assert.match(await card.innerText(), /cello case/);
  });

  await step("'Make your own' opens the studio with the prompt filled in", async () => {
    await page.locator(".studio-card").last().getByRole("link", { name: "Make your own" }).click();
    await page.waitForURL(/apps\/characters\?prompt=/);
    assert.match(await page.locator('textarea[maxlength="600"]').first().inputValue(), /cello case/);
    await page.locator(".mock-tag").first().waitFor();
    await page.locator(".gen-btn").click();
    await page.locator(".result-card").first().waitFor();
    assert.equal(await balance(), 2);
  });

  await step("'Run with Character' from the prompt library", async () => {
    await page.goto(BASE + "/prompts");
    await page.getByRole("link", { name: "Run with Character" }).first().click();
    await page.waitForURL(/lib=e2e-lib/);
    assert.match(await page.locator('textarea[maxlength="600"]').first().inputValue(), /rain-streaked/);
  });

  await step("the wallet shows every spend and every refund", async () => {
    await page.goto(BASE + "/wallet");
    await page.locator(".ledger-table tbody tr").first().waitFor();
    const rows = (await page.locator(".ledger-table tbody tr").allInnerTexts()).join("\n");
    assert.equal((rows.match(/Refund, Character Builder/g) ?? []).length, 3, "three refunds");
    assert.match(rows, /Character Builder: timeline/);
    assert.match(rows, /Starter credits/);
  });

  await step("deleting the character deletes everything it owned", async () => {
    await page.goto(BASE + "/apps/characters");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Delete Betty" }).click();
    await page.waitForFunction(() =>
      Object.keys(localStorage)
        .filter((k) => k.startsWith("goneshipping-demo-studio"))
        .every((k) => JSON.parse(localStorage.getItem(k)).characters.length === 0),
    );
    assert.deepEqual(await studioState(), [{ characters: 0, refs: 0, generations: 0, nodes: 0 }]);
  });

  assert.deepEqual(errors, [], "no page or console errors");
  console.log(`All ${n} steps passed.`);
  await browser.close();
} catch (e) {
  await page.screenshot({ path: path.join(OUT, "failure.png") }).catch(() => {});
  console.error(`\n  ✗ step ${n + 1} failed: ${e.message}\n  screenshot: e2e/.out/failure.png`);
  if (errors.length) console.error("  page errors:\n   " + errors.join("\n   "));
  await browser.close();
  process.exit(1);
}
