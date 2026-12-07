// The webhook's decisions (src/lib/billing/events.ts): what each Stripe event does to credits and plans.
import { test } from "node:test";
import assert from "node:assert/strict";
import { decide } from "../src/lib/billing/events.ts";
import { PLANS, PACK } from "../src/lib/billing/plans.ts";

const C = { plans: PLANS, packCredits: PACK.credits };
const sub = (over = {}) => ({ id: "sub_1", priceId: "price_studio", plan: "studio", status: "active", periodEnd: "2027-01-07T00:00:00.000Z", cancelAtPeriodEnd: false, ...over });
const kinds = (a) => a.map((x) => x.kind);

test("pack checkout grants 100 pack credits, keyed on the session", () => {
  const a = decide({ type: "checkout_completed", userId: "u", customerId: "cus_1", kind: "pack", sessionId: "cs_1", paid: true }, C);
  assert.deepEqual(kinds(a), ["link_customer", "grant_pack"]);
  assert.deepEqual(a[1], { kind: "grant_pack", userId: "u", amount: 100, idem: "pack:cs_1" });
});

test("unpaid pack checkout (async payment pending) grants nothing yet", () => {
  const a = decide({ type: "checkout_completed", userId: "u", customerId: "cus_1", kind: "pack", sessionId: "cs_2", paid: false }, C);
  assert.deepEqual(kinds(a), ["link_customer"]);
});

test("subscription checkout only links the customer; credits wait for the invoice", () => {
  const a = decide({ type: "checkout_completed", userId: "u", customerId: "cus_1", kind: "studio", sessionId: "cs_3", paid: true }, C);
  assert.deepEqual(kinds(a), ["link_customer"]);
});

test("first invoice and renewals reset to the plan's allowance", () => {
  for (const [reason, plan, want] of [["create", "studio", 150], ["cycle", "power", 450]]) {
    const a = decide({ type: "invoice_paid", userId: "u", invoiceId: "in_1", reason, plan, periodEnd: "2027-01-07T00:00:00.000Z", subscription: sub({ plan }) }, C);
    assert.deepEqual(kinds(a), ["upsert_subscription", "plan_period"]);
    assert.equal(a[1].mode, "reset");
    assert.equal(a[1].allowance, want);
    assert.equal(a[1].idem, "plan:in_1");
  }
});

test("a plan-change invoice asks for an upgrade top-up to the new allowance (the database decides how much)", () => {
  const a = decide({ type: "invoice_paid", userId: "u", invoiceId: "in_up", reason: "update", plan: "power", periodEnd: null, subscription: sub({ plan: "power" }) }, C);
  assert.equal(a[1].mode, "upgrade");
  assert.equal(a[1].allowance, 450);
});

test("other invoices (manual, threshold) grant nothing", () => {
  const a = decide({ type: "invoice_paid", userId: "u", invoiceId: "in_m", reason: "other", plan: "studio", periodEnd: null, subscription: sub() }, C);
  assert.deepEqual(kinds(a), ["upsert_subscription"]);
});

test("failed payment mirrors the status and grants nothing", () => {
  const a = decide({ type: "invoice_failed", userId: "u", subscription: sub({ status: "past_due" }) }, C);
  assert.deepEqual(kinds(a), ["upsert_subscription"]);
  assert.equal(a[0].subscription.status, "past_due");
});

test("cancel at period end changes nothing until Stripe deletes the subscription", () => {
  const upd = decide({ type: "subscription_updated", userId: "u", subscription: sub({ cancelAtPeriodEnd: true }) }, C);
  assert.deepEqual(kinds(upd), ["upsert_subscription"]);
  const del = decide({ type: "subscription_deleted", userId: "u", subscription: sub({ status: "canceled" }) }, C);
  assert.deepEqual(kinds(del), ["upsert_subscription", "end_plan"]);
  assert.equal(del[1].idem, "sub_end:sub_1");
});

test("a price we don't recognize never becomes a plan", () => {
  const a = decide({ type: "invoice_paid", userId: "u", invoiceId: "in_x", reason: "create", plan: null, periodEnd: null, subscription: sub({ plan: null, priceId: "price_mystery" }) }, C);
  assert.deepEqual(a, []);
});
