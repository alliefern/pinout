import { NextResponse, type NextRequest } from "next/server";
import { decide } from "@/lib/billing/events";
import { PACK, PLANS } from "@/lib/billing/plans";
import { apply, getBillingDb, getStripe, toBillingEvent } from "@/lib/billing/stripe";
import { PinoutError } from "@/lib/errors";

export const runtime = "nodejs";

/**
 * Stripe webhook. In order:
 * 1. refuse unless billing is on (and never a live key without BILLING_LIVE_ENABLED)
 * 2. verify the signature against the raw body
 * 3. claim the event id; a replay stops here and changes nothing
 * 4. handle it; if anything throws, release the claim and answer 500 so Stripe retries
 */
export async function POST(req: NextRequest) {
  let stripe;
  try {
    stripe = getStripe();
  } catch (e) {
    const code = e instanceof PinoutError ? e.code : "billing_off";
    return NextResponse.json({ code }, { status: 404 });
  }
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  const sig = req.headers.get("stripe-signature");
  if (!secret || !sig) return NextResponse.json({ code: "bad_signature" }, { status: 400 });

  let event;
  try {
    event = stripe.webhooks.constructEvent(await req.text(), sig, secret);
  } catch {
    return NextResponse.json({ code: "bad_signature" }, { status: 400 });
  }

  let db;
  try {
    db = getBillingDb();
  } catch {
    return NextResponse.json({ code: "billing_off" }, { status: 503 });
  }
  const claim = await db.rpc("claim_stripe_event", { p_id: event.id, p_type: event.type });
  if (claim.error) {
    console.error("[billing] could not record event", event.id, claim.error.message);
    return NextResponse.json({ code: "unknown" }, { status: 500 });
  }
  if (claim.data === false) return NextResponse.json({ received: true, replay: true });

  try {
    const e = await toBillingEvent(event);
    const actions = decide(e, { plans: PLANS, packCredits: PACK.credits });
    await apply(actions);
    return NextResponse.json({ received: true, handled: e.type, actions: actions.length });
  } catch (err) {
    console.error(`[billing] ${event.type} ${event.id} failed:`, err instanceof Error ? err.message : err);
    await db.rpc("release_stripe_event", { p_id: event.id });
    return NextResponse.json({ code: "unknown" }, { status: 500 });
  }
}
