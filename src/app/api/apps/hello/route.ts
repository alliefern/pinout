import { NextResponse, type NextRequest } from "next/server";
import { mockImageSvg, svgDataUrl } from "@/lib/ai/providers/mock";
import { getRequestUser } from "@/lib/apps/server";
import { allow } from "@/lib/ratelimit";

export const runtime = "nodejs";

/**
 * The template app's one route. It's dev-only (the app is status "dev"), so in
 * production it answers 404. Real apps spend credits through withCredits()
 * before doing any work; see docs/adding-an-app.md.
 */
export async function POST(req: NextRequest) {
  if (process.env.NEXT_PUBLIC_VERCEL_ENV === "production" && process.env.NEXT_PUBLIC_SHOW_DEV_APPS !== "true") {
    return NextResponse.json({ code: "not_found" }, { status: 404 });
  }
  const user = await getRequestUser(req);
  if (!user) return NextResponse.json({ code: "not_signed_in" }, { status: 401 });
  if (!allow(`hello:${user.id}`, 20, 60_000)) return NextResponse.json({ code: "rate_limit" }, { status: 429 });

  const { name } = (await req.json().catch(() => ({}))) as { name?: unknown };
  const clean = String(name ?? "").trim().slice(0, 40) || "you";
  const id = crypto.randomUUID().slice(0, 8);
  const svg = mockImageSvg({ title: `Hello, ${clean}`, prompt: `A one-credit card for ${clean}. Proof that a new app is one folder, one registry line and one route.` });
  return NextResponse.json({ id, image: svgDataUrl(svg) });
}
