import { NextResponse, type NextRequest } from "next/server";
import { errorResponse, getRequestUser } from "@/lib/apps/server";
import { getBillingDb, getStripe } from "@/lib/billing/stripe";
import { PinoutError } from "@/lib/errors";
import { allow } from "@/lib/ratelimit";

export const runtime = "nodejs";

/** Stripe's Billing Portal: change plan, update the card, cancel. */
export async function POST(req: NextRequest) {
  try {
    const stripe = getStripe();
    const user = await getRequestUser(req);
    if (!user || user.demo) throw new PinoutError("not_signed_in");
    if (!allow(`portal:${user.id}`, 10, 60_000)) throw new PinoutError("rate_limit");
    const { data } = await getBillingDb().from("billing_customers").select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
    if (!data?.stripe_customer_id) throw new PinoutError("billing_off");
    const session = await stripe.billingPortal.sessions.create({ customer: data.stripe_customer_id, return_url: `${req.nextUrl.origin}/wallet` });
    return NextResponse.json({ url: session.url });
  } catch (e) {
    return errorResponse(e);
  }
}
