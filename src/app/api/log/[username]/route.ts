import { NextResponse, type NextRequest } from "next/server";
import { getAnonSupabase, supabaseConfigured } from "@/lib/supabase/server";
import { mergeBuildLog } from "@/lib/buildlog";
import { buildLogCard, LOG_CARD_ROWS as ROWS } from "@/lib/buildlogCard";
import type { BuildLogEntry, Message } from "@/lib/types";

/* Build log card as an SVG (?theme=pcb for dark); drawing lives in lib/buildlogCard. */

export async function GET(req: NextRequest, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const handle = decodeURIComponent(username).replace(/\.svg$/i, "").slice(0, 40);
  const theme = req.nextUrl.searchParams.get("theme") === "pcb" ? "pcb" : "paper";
  let pin = "----";
  let name = handle;
  let entries: BuildLogEntry[] = [];

  if (supabaseConfigured) {
    const sb = getAnonSupabase();
    const { data: p } = await sb.from("profiles").select("id,pin,handle").ilike("handle", handle).maybeSingle();
    if (p) {
      pin = String(p.pin).padStart(4, "0");
      name = p.handle ?? handle;
      const [msgs, checks] = await Promise.all([
        sb
          .from("messages")
          .select("*")
          .eq("user_id", p.id)
          .in("kind", ["ship", "feedback"])
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .limit(ROWS),
        sb.from("checkins").select("id,note,created_at").eq("user_id", p.id).order("created_at", { ascending: false }).limit(ROWS),
      ]);
      entries = mergeBuildLog((msgs.data ?? []) as Message[], checks.data ?? [], ROWS);
    }
  }

  return new NextResponse(buildLogCard(name, pin, entries, theme), {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "public, max-age=300, s-maxage=300",
    },
  });
}
