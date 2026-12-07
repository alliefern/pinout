import { NextResponse, type NextRequest } from "next/server";
import { errorResponse, getRequestUser } from "@/lib/apps/server";
import { isPurchasable, priceIdFor } from "@/lib/billing/plans";
import { customerFor, getBillingDb, getStripe } from "@/lib/billing/stripe";
import { PinoutError } from "@/lib/errors";
import { allow } from "@/lib/ratelimit";

export const runtime = "nodejs";

/** Starts a Stripe-hosted Checkout for a plan or a top-up pack. We never see a card number. */
export async function POST(req: NextRequest) {
  try {
    const stripe = getStripe(); // billing_off unless BILLING_ENABLED, and never a live key by accident
    const user = await getRequestUser(req);
    if (!user || user.demo) throw new PinoutError("not_signed_in");
    if (!allow(`checkout:${user.id}`, 10, 60_000)) throw new PinoutError("rate_limit");

    const { kind } = (await req.json().catch(() => ({}))) as { kind?: unknown };
    if (!isPurchasable(kind)) throw new PinoutError("unknown");
    const price = priceIdFor(kind);
    if (!price) {
      console.error(`[billing] no Stripe price configured for ${kind}`);
      throw new PinoutError("billing_off");
    }

    if (kind !== "pack") {
      // one subscription each; switching plans happens in the portal so Stripe prorates it
      const { data: sub } = await getBillingDb().from("subscriptions").select("status").eq("user_id", user.id).maybeSingle();
      if (sub && ["active", "trialing", "past_due"].includes(sub.status)) throw new PinoutError("duplicate");
    }

    const customer = await customerFor(user.id);
    const back = `${req.nextUrl.origin}/wallet`;
    const meta = { user_id: user.id, kind };
    const session = await stripe.checkout.sessions.create({
      mode: kind === "pack" ? "payment" : "subscription",
      customer,
      client_reference_id: user.id,
      line_items: [{ price, quantity: 1 }],
      metadata: meta,
      ...(kind === "pack" ? { payment_intent_data: { metadata: meta } } : { subscription_data: { metadata: meta } }),
      success_url: `${back}?checkout=done`,
      cancel_url: `${back}?checkout=canceled`,
    });
    if (!session.url) throw new Error("Stripe returned no checkout URL");
    return NextResponse.json({ url: session.url });
  } catch (e) {
    return errorResponse(e);
  }
}
