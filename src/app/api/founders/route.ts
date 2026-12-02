import { NextResponse } from "next/server";
import { FOUNDING_PINS } from "@/lib/constants";
import { getAnonSupabase, supabaseConfigured } from "@/lib/supabase/server";

export const revalidate = 60;

/** How many founders crowns are left. null until the real database is connected. */
export async function GET() {
  if (!supabaseConfigured) return NextResponse.json({ remaining: null, total: FOUNDING_PINS });
  const { count, error } = await getAnonSupabase()
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .lte("pin", FOUNDING_PINS);
  if (error) return NextResponse.json({ remaining: null, total: FOUNDING_PINS });
  return NextResponse.json({ remaining: Math.max(0, FOUNDING_PINS - (count ?? 0)), total: FOUNDING_PINS });
}
