/**
 * What a Stripe webhook means for our database, as a pure function. The webhook
 * route turns a verified Stripe event into a BillingEvent (src/lib/billing/stripe.ts),
 * asks decide() what to do, then runs the actions. test/billing-events checks the
 * rules without Stripe or a database.
 *
 * Type-only imports: Node runs the tests straight off this file.
 */
import type { Plan, Purchasable } from "./plans";
import type { PlanId } from "../wallet/types";

type Paid = Exclude<PlanId, "free">;

export type SubscriptionSnapshot = {
  id: string;
  priceId: string | null;
  plan: Paid | null;
  status: string;
  periodEnd: string | null;
  cancelAtPeriodEnd: boolean;
};

export type BillingEvent =
  | { type: "checkout_completed"; userId: string; customerId: string | null; kind: Purchasable | null; sessionId: string; paid: boolean }
  | { type: "invoice_paid"; userId: string; invoiceId: string; reason: "create" | "cycle" | "update" | "other"; plan: Paid | null; periodEnd: string | null; subscription: SubscriptionSnapshot }
  | { type: "invoice_failed"; userId: string; subscription: SubscriptionSnapshot }
  | { type: "subscription_updated"; userId: string; subscription: SubscriptionSnapshot }
  | { type: "subscription_deleted"; userId: string; subscription: SubscriptionSnapshot }
  | { type: "ignored"; why: string };

export type Action =
  | { kind: "link_customer"; userId: string; customerId: string }
  | { kind: "upsert_subscription"; userId: string; subscription: SubscriptionSnapshot & { plan: Paid } }
  | { kind: "plan_period"; userId: string; subscriptionId: string; allowance: number; periodEnd: string | null; idem: string; mode: "reset" | "upgrade" }
  | { kind: "grant_pack"; userId: string; amount: number; idem: string }
  | { kind: "end_plan"; userId: string; idem: string };

export type Catalog = { plans: Record<PlanId, Plan>; packCredits: number };

const mirror = (userId: string, s: SubscriptionSnapshot): Action[] =>
  s.plan ? [{ kind: "upsert_subscription", userId, subscription: { ...s, plan: s.plan } }] : [];

/**
 * The rules:
 * - Pack checkout paid: grant the pack, keyed on the Checkout Session.
 * - Subscription checkout: just link the customer. Credits come with the invoice.
 * - Invoice paid, new subscription or renewal: reset plan credits to the allowance.
 * - Invoice paid for a mid-period plan change: top up to the new allowance if it's
 *   higher than what this period already got (the database keeps that tally).
 * - Invoice failed: mirror the status, grant nothing.
 * - Subscription deleted (period ended after a cancel, or unpaid): expire plan credits.
 * Every grant is keyed on a Stripe id, so a replayed event grants nothing.
 */
export function decide(e: BillingEvent, c: Catalog): Action[] {
  switch (e.type) {
    case "checkout_completed": {
      const out: Action[] = e.customerId ? [{ kind: "link_customer", userId: e.userId, customerId: e.customerId }] : [];
      if (e.kind === "pack" && e.paid) out.push({ kind: "grant_pack", userId: e.userId, amount: c.packCredits, idem: `pack:${e.sessionId}` });
      return out;
    }
    case "invoice_paid": {
      const plan = e.plan ?? e.subscription.plan;
      if (!plan) return [];
      const out = mirror(e.userId, e.subscription);
      const allowance = c.plans[plan].monthlyCredits;
      if (e.reason === "create" || e.reason === "cycle") {
        out.push({ kind: "plan_period", userId: e.userId, subscriptionId: e.subscription.id, allowance, periodEnd: e.periodEnd, idem: `plan:${e.invoiceId}`, mode: "reset" });
      } else if (e.reason === "update") {
        out.push({ kind: "plan_period", userId: e.userId, subscriptionId: e.subscription.id, allowance, periodEnd: null, idem: `plan:${e.invoiceId}`, mode: "upgrade" });
      }
      return out;
    }
    case "invoice_failed":
    case "subscription_updated":
      return mirror(e.userId, e.subscription);
    case "subscription_deleted":
      return [...mirror(e.userId, e.subscription), { kind: "end_plan", userId: e.userId, idem: `sub_end:${e.subscription.id}` }];
    case "ignored":
      return [];
  }
}
