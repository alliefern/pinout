// The plan limits live in two places: PLANS (what the wallet page shows) and the
// plan_entitlements seed in 0018 (what the database enforces). This fails if they drift.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLANS } from "../src/lib/billing/plans.ts";

const sql = readFileSync(new URL("../supabase/migrations/0018_characters.sql", import.meta.url), "utf8");
const seed = sql.match(/insert into public\.plan_entitlements values([\s\S]*?)on conflict/)?.[1];

test("0018 seeds every plan", () => {
  assert.ok(seed, "couldn't find the plan_entitlements seed");
  for (const id of Object.keys(PLANS)) assert.match(seed, new RegExp(`'${id}'`));
});

test("plans.ts and plan_entitlements agree", () => {
  const rows = [...seed.matchAll(/\('(\w+)',([^)]*)\)/g)];
  assert.equal(rows.length, Object.keys(PLANS).length);
  for (const [, id, rest] of rows) {
    const n = rest.split(",").map((x) => x.trim()).map((x) => (x === "null" ? null : Number(x)));
    const e = PLANS[id].entitlements;
    assert.deepEqual(n, [e.maxCharacters, e.maxTimelinesPerCharacter, e.maxNodes, e.maxReferencePhotos, e.maxLockedRefs, e.concurrentJobs, e.dailyGenerations], id);
  }
});
