// Demo-mode wallet rules (src/lib/wallet/rules.ts): the same cases as supabase/tests/wallet.test.sql.
// Run with `npm test`. Node strips the TypeScript types itself; no build step.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as W from "../src/lib/wallet/rules.ts";

const code = (fn, want) => assert.throws(fn, (e) => e.code === want, `expected ${want}`);
const bal = (s) => [s.plan_credits, s.pack_credits];
const sum = (s) => s.ledger.reduce((n, r) => n + r.delta, 0);

test("5 starter credits, once, and only with a handle", () => {
  let s = W.emptyState();
  code(() => W.ensureStarter(s, false), "not_onboarded");
  s = W.ensureStarter(s, true);
  s = W.ensureStarter(s, true);
  s = W.ensureStarter(s, true);
  assert.deepEqual(bal(s), [0, 5]);
  assert.equal(s.ledger.filter((r) => r.reason === "starter").length, 1);
});

test("plan credits first, then pack; mixed split recorded", () => {
  let s = W.grantPlan(W.ensureStarter(W.emptyState(), true), { amount: 2, periodEnd: new Date(Date.now() + 30 * 864e5).toISOString(), idem: "in_1" });
  let r = W.spend(s, { cost: 1, app: "characters", action: "standard_image", idem: "spend-0001" });
  assert.deepEqual(bal(r.state), [1, 5]);
  r = W.spend(r.state, { cost: 3, app: "characters", action: "premium_image", idem: "spend-0002" });
  assert.deepEqual(bal(r.state), [0, 3]);
  assert.equal(r.row.bucket, "mixed");
  assert.deepEqual([r.row.plan_delta, r.row.pack_delta], [-1, -2]);
  code(() => W.spend(r.state, { cost: undefined, app: "characters", action: "free_lunch", idem: "spend-0003" }), "unknown_action");
  code(() => W.spend(r.state, { cost: 1, app: "characters", action: "standard_image", idem: "short" }), "bad_idempotency_key");
});

test("same key charges once; never below zero; a failed spend changes nothing", () => {
  let s = W.ensureStarter(W.emptyState(), true);
  const a = W.spend(s, { cost: 3, app: "x", action: "y", idem: "spend-aaaa" });
  const b = W.spend(a.state, { cost: 3, app: "x", action: "y", idem: "spend-aaaa" });
  assert.equal(b.replayed, true);
  assert.equal(b.row.id, a.row.id);
  assert.deepEqual(bal(b.state), [0, 2]);
  code(() => W.spend(b.state, { cost: 3, app: "x", action: "y", idem: "spend-bbbb" }), "insufficient_credits");
  assert.deepEqual(bal(b.state), [0, 2]);
  assert.equal(b.state.ledger.length, 2);
});

test("refund gives back exactly what was taken, once", () => {
  let s = W.ensureStarter(W.emptyState(), true);
  const sp = W.spend(s, { cost: 3, app: "x", action: "y", idem: "spend-cccc" });
  const r1 = W.refund(sp.state, sp.row.id, "generation_failed");
  const r2 = W.refund(r1.state, sp.row.id, "generation_failed");
  assert.equal(r1.row.id, r2.row.id);
  assert.deepEqual(bal(r2.state), [0, 5]);
  code(() => W.refund(r2.state, r1.row.id, "x"), "not_a_spend");
});

test("refund after a plan reset lands in pack, so nothing is lost", () => {
  const end = (d) => new Date(Date.now() + d * 864e5).toISOString();
  let s = W.grantPlan(W.emptyState(), { amount: 150, periodEnd: end(30), idem: "in_2" });
  const sp = W.spend(s, { cost: 3, app: "x", action: "y", idem: "spend-dddd" });
  s = W.grantPlan(sp.state, { amount: 150, periodEnd: end(60), idem: "in_3" });
  s = W.refund(s, sp.row.id, "timeout").state;
  assert.deepEqual(bal(s), [150, 3]);
  assert.deepEqual(s.ledger.filter((r) => r.reason === "expire").map((r) => r.plan_delta), [-147]);
});

test("grants are idempotent; upgrade tops up; ending a plan leaves packs alone", () => {
  let s = W.grantPlan(W.emptyState(), { amount: 150, periodEnd: null, idem: "in_4" });
  s = W.grantPlan(s, { amount: 150, periodEnd: null, idem: "in_4" });
  assert.equal(s.plan_credits, 150);
  s = W.grantPack(s, { amount: 100, idem: "cs_1" });
  s = W.grantPack(s, { amount: 100, idem: "cs_1" });
  assert.equal(s.pack_credits, 100);
  s = W.grantPlan(s, { amount: 300, periodEnd: null, idem: "in_up", mode: "topup" });
  assert.equal(s.plan_credits, 450);
  s = W.endPlan(s, "sub_end_1");
  s = W.endPlan(s, "sub_end_1");
  assert.deepEqual(bal(s), [0, 100]);
});

test("lapsed plan credits expire instead of being spent", () => {
  let s = W.grantPlan(W.ensureStarter(W.emptyState(), true), { amount: 150, periodEnd: new Date(Date.now() - 3 * 864e5).toISOString(), idem: "in_5" });
  const r = W.spend(s, { cost: 1, app: "x", action: "y", idem: "spend-eeee" });
  assert.deepEqual(bal(r.state), [0, 4]);
});

test("admin prizes and adjustments, never below zero", () => {
  let s = W.adminGrant(W.emptyState(), { amount: 25, note: "won the weekly", reason: "prize" });
  s = W.adminGrant(s, { amount: -4, note: "typo fix" });
  code(() => W.adminGrant(s, { amount: -999, note: "too far" }), "insufficient_credits");
  code(() => W.adminGrant(s, { amount: -5, note: "neg prize", reason: "prize" }), "bad_amount");
  code(() => W.adminGrant(s, { amount: 1.5, note: "half" }), "bad_amount");
  assert.equal(s.pack_credits, 21);
  assert.equal(sum(s), 21);
});

test("a database without the wallet migration hides the wallet instead of erroring", async () => {
  const { notSetUp } = await import("../src/lib/wallet/notSetUp.ts");
  assert.ok(notSetUp({ code: "PGRST202", message: "Could not find the function public.ensure_wallet without parameters in the schema cache" }));
  assert.ok(notSetUp({ code: "PGRST205", message: "Could not find the table 'public.wallets' in the schema cache" }));
  assert.ok(notSetUp({ code: "42883", message: "function public.ensure_wallet() does not exist" }));
  assert.ok(notSetUp({ message: "Could not find the function public.ensure_wallet" }));
  assert.equal(notSetUp({ code: "42501", message: "permission denied" }), false);
  assert.equal(notSetUp({ code: "PGRST301", message: "JWT expired" }), false);
  assert.equal(notSetUp(null), false);
});
