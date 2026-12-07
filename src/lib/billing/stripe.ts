import "server-only";
import Stripe from "stripe";
import { PinoutError } from "../errors";
import { getAdminSupabase } from "../supabase/server";
import type { Action, BillingEvent, SubscriptionSnapshot } from "./events";
import { isPurchasable, planForPrice } from "./plans";

/**
 * Stripe, Test Mode only until someone flips BILLING_LIVE_ENABLED on purpose.
 *
 *   BILLING_ENABLED=true        nothing billing runs without it (routes answer billing_off)
 *   STRIPE_SECRET_KEY=sk_test_  a live key (sk_live_ / rk_live_) is refused unless
 *   BILLING_LIVE_ENABLED=true   is set too, exactly that string
 */
export const billingEnabled = () => process.env.BILLING_ENABLED === "true";

let cached: Stripe | null = null;

export function getStripe(): Stripe {
  if (!billingEnabled()) throw new PinoutError("billing_off");
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    console.error("[billing] BILLING_ENABLED is on but STRIPE_SECRET_KEY is empty; refusing to run");
    throw new PinoutError("billing_off");
  }
  if (/^(sk|rk)_live_/.test(key) && process.env.BILLING_LIVE_ENABLED !== "true") {
    console.error("[billing] STRIPE_SECRET_KEY is a live key and BILLING_LIVE_ENABLED is not \"true\"; refusing to run");
    throw new PinoutError("billing_off");
  }
  cached ??= new Stripe(key);
  return cached;
}

export function getBillingDb() {
  const db = getAdminSupabase();
  if (!db) throw new PinoutError("billing_off");
  return db;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const iso = (secs: number | null | undefined) => (secs ? new Date(secs * 1000).toISOString() : null);
const idOf = (x: string | { id: string } | null | undefined) => (typeof x === "string" ? x : (x?.id ?? null));

export function snapshot(s: Stripe.Subscription): SubscriptionSnapshot {
  // since the 2025 "basil" API, the period lives on each item rather than the subscription
  const item = s.items.data[0];
  const priceId = item?.price?.id ?? null;
  return {
    id: s.id,
    priceId,
    plan: planForPrice(priceId),
    status: s.status,
    periodEnd: iso(item?.current_period_end),
    cancelAtPeriodEnd: s.cancel_at_period_end,
  };
}

/** Who a Stripe object belongs to: our metadata first, then the customer we linked at checkout. */
async function userFor(metadata: Stripe.Metadata | null | undefined, customer: string | null): Promise<string | null> {
  const fromMeta = metadata?.user_id;
  if (fromMeta && UUID.test(fromMeta)) return fromMeta;
  if (!customer) return null;
  const { data } = await getBillingDb().from("billing_customers").select("user_id").eq("stripe_customer_id", customer).maybeSingle();
  return data?.user_id ?? null;
}

const REASONS: Record<string, "create" | "cycle" | "update"> = {
  subscription_create: "create",
  subscription_cycle: "cycle",
  subscription_update: "update",
};

/** A verified Stripe event, boiled down to what decide() needs. Re-reads subscriptions so out-of-order delivery doesn't matter. */
export async function toBillingEvent(event: Stripe.Event): Promise<BillingEvent> {
  const stripe = getStripe();
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const s = event.data.object;
      const userId = s.client_reference_id && UUID.test(s.client_reference_id) ? s.client_reference_id : await userFor(s.metadata, idOf(s.customer));
      if (!userId) return { type: "ignored", why: "checkout without a user" };
      const kind = isPurchasable(s.metadata?.kind) ? s.metadata.kind : null;
      return { type: "checkout_completed", userId, customerId: idOf(s.customer), kind, sessionId: s.id, paid: s.payment_status === "paid" };
    }
    case "invoice.paid":
    case "invoice.payment_failed": {
      const inv = event.data.object;
      const subId = idOf(inv.parent?.subscription_details?.subscription);
      if (!subId) return { type: "ignored", why: "invoice is not for a subscription" };
      const sub = snapshot(await stripe.subscriptions.retrieve(subId));
      const userId = await userFor(inv.parent?.subscription_details?.metadata, idOf(inv.customer));
      if (!userId) return { type: "ignored", why: "invoice without a user" };
      if (event.type === "invoice.payment_failed") return { type: "invoice_failed", userId, subscription: sub };
      // the plan this invoice paid for: the charged (positive) line's price, else the subscription's
      const line = inv.lines.data.find((l) => l.amount > 0 && planForPrice(idOf(l.pricing?.price_details?.price)));
      const plan = planForPrice(idOf(line?.pricing?.price_details?.price)) ?? sub.plan;
      return {
        type: "invoice_paid",
        userId,
        invoiceId: inv.id,
        reason: REASONS[inv.billing_reason ?? ""] ?? "other",
        plan,
        periodEnd: sub.periodEnd,
        subscription: sub,
      };
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const s = event.data.object;
      const userId = await userFor(s.metadata, idOf(s.customer));
      if (!userId) return { type: "ignored", why: "subscription without a user" };
      const fresh = event.type === "customer.subscription.deleted" ? s : await stripe.subscriptions.retrieve(s.id);
      return { type: event.type === "customer.subscription.deleted" ? "subscription_deleted" : "subscription_updated", userId, subscription: snapshot(fresh) };
    }
    default:
      return { type: "ignored", why: `not handled: ${event.type}` };
  }
}

/** Run decide()'s actions. Each one is idempotent in the database, so a retry after a partial failure is safe. */
export async function apply(actions: Action[]): Promise<void> {
  const db = getBillingDb();
  const must = async (p: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await p;
    if (error) throw new Error(error.message);
  };
  for (const a of actions) {
    switch (a.kind) {
      case "link_customer":
        await must(db.from("billing_customers").upsert({ user_id: a.userId, stripe_customer_id: a.customerId }, { onConflict: "user_id" }));
        break;
      case "upsert_subscription":
        await must(
          db.rpc("upsert_subscription", {
            p_user: a.userId,
            p_subscription: a.subscription.id,
            p_price: a.subscription.priceId,
            p_plan: a.subscription.plan,
            p_status: a.subscription.status,
            p_period_end: a.subscription.periodEnd,
            p_cancel_at_period_end: a.subscription.cancelAtPeriodEnd,
          }),
        );
        break;
      case "plan_period":
        await must(db.rpc("plan_period", { p_user: a.userId, p_subscription: a.subscriptionId, p_allowance: a.allowance, p_period_end: a.periodEnd, p_idem: a.idem, p_kind: a.mode }));
        break;
      case "grant_pack":
        await must(db.rpc("grant_pack_credits", { p_user: a.userId, p_amount: a.amount, p_idem: a.idem }));
        break;
      case "end_plan":
        await must(db.rpc("end_plan", { p_user: a.userId, p_idem: a.idem }));
        break;
    }
  }
}

/** The Stripe customer for a user, created on first checkout. Sends Stripe our user id only; Checkout asks for the email itself. */
export async function customerFor(userId: string): Promise<string> {
  const db = getBillingDb();
  const { data } = await db.from("billing_customers").select("stripe_customer_id").eq("user_id", userId).maybeSingle();
  if (data?.stripe_customer_id) return data.stripe_customer_id;
  const c = await getStripe().customers.create({ metadata: { user_id: userId } }, { idempotencyKey: `customer:${userId}` });
  const { error } = await db.from("billing_customers").upsert({ user_id: userId, stripe_customer_id: c.id }, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
  return c.id;
}
