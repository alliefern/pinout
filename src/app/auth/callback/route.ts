import { NextResponse, type NextRequest } from "next/server";
import { getServerSupabase, supabaseConfigured } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") || "/chat";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/chat";

  if (code && supabaseConfigured) {
    const sb = await getServerSupabase();
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(safeNext, url.origin));
  }
  return NextResponse.redirect(new URL("/?auth=failed", url.origin));
}
