import { NextResponse, type NextRequest } from "next/server";
import { mockImageSvg, svgDataUrl } from "@/lib/ai/providers/mock";
import { errorResponse, getRequestUser } from "@/lib/apps/server";
import { PinoutError } from "@/lib/errors";
import { allow } from "@/lib/ratelimit";
import { withCredits } from "@/lib/wallet/server";

export const runtime = "nodejs";

/**
 * The template app's one route. It's dev-only (the app is status "dev"), so in
 * production it answers 404. It shows the pattern every paid route follows:
 * who's asking, rate limit, then all the work inside withCredits().
 */
export async function POST(req: NextRequest) {
  if (process.env.NEXT_PUBLIC_VERCEL_ENV === "production" && process.env.NEXT_PUBLIC_SHOW_DEV_APPS !== "true") {
    return NextResponse.json({ code: "not_found" }, { status: 404 });
  }
  try {
    const user = await getRequestUser(req);
    if (!user) throw new PinoutError("not_signed_in");
    if (!allow(`hello:${user.id}`, 20, 60_000)) throw new PinoutError("rate_limit");

    const { name, idem } = (await req.json().catch(() => ({}))) as { name?: unknown; idem?: unknown };
    const clean = String(name ?? "").trim().slice(0, 40) || "you";

    return await withCredits({ user, appId: "hello", action: "card", idem }, async (charge) => {
      const id = crypto.randomUUID().slice(0, 8);
      const svg = mockImageSvg({ title: `Hello, ${clean}`, prompt: `A one-credit card for ${clean}. Proof that a new app is one folder, one registry line and one route.` });
      return NextResponse.json({ id, image: svgDataUrl(svg), balance: charge.balance });
    });
  } catch (e) {
    return errorResponse(e);
  }
}
