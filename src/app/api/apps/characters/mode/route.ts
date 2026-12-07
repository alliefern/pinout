import { NextResponse } from "next/server";
import { aiMode } from "@/lib/ai/providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Mock or live, so the UI can wear a "MOCK AI" tag. No keys, no model names. */
export function GET() {
  return NextResponse.json({ mode: aiMode() }, { headers: { "cache-control": "no-store" } });
}
