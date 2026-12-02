import { NextResponse, type NextRequest } from "next/server";
import { getAnonSupabase, supabaseConfigured } from "@/lib/supabase/server";

/* Live hardware badge:  [ ● PIN #0042 | building ]  as an SVG for READMEs and About pages. */

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function badge(pin: string, status: string, theme: "paper" | "pcb") {
  const left = `PIN #${pin}`;
  const right = status;
  const cw = 7.2; // JetBrains Mono-ish advance at 12px
  const lw = Math.round(28 + left.length * cw);
  const rw = Math.round(20 + right.length * cw);
  const w = lw + rw;
  const c =
    theme === "pcb"
      ? { bg: "#121214", fg: "#F2F2F3", line: "#2A2A2E", led: "#8CC4E0", sub: "#B9B9BF" }
      : { bg: "#FFFFFF", fg: "#18181B", line: "#E2E0D8", led: "#3D8AD6", sub: "#52524E" };
  const off = status === "unplugged" || status === "sleeping zzz";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="24" viewBox="0 0 ${w} 24" role="img" aria-label="${esc(left)} | ${esc(right)}">
<title>${esc(left)} | ${esc(right)}</title>
<rect x="0.5" y="0.5" width="${w - 1}" height="23" rx="5" fill="${c.bg}" stroke="${c.line}"/>
<line x1="${lw}" y1="5" x2="${lw}" y2="19" stroke="${c.line}"/>
<circle cx="13" cy="12" r="3.5" fill="${off ? c.line : c.led}"/>
<g font-family="JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12">
<text x="22" y="16" fill="${c.fg}" font-weight="700">${esc(left)}</text>
<text x="${lw + 10}" y="16" fill="${c.sub}">${esc(right)}</text>
</g>
</svg>`;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const handle = decodeURIComponent(username).replace(/\.svg$/i, "");
  const theme = req.nextUrl.searchParams.get("theme") === "pcb" ? "pcb" : "paper";
  let pin = "----";
  let status = "unplugged";

  if (supabaseConfigured) {
    const { data } = await getAnonSupabase().from("profiles").select("pin,status").ilike("handle", handle).maybeSingle();
    if (data) {
      pin = String(data.pin).padStart(4, "0");
      status = data.status;
    }
  } else {
    // demo mode: the board lives in the visitor's browser, so take values from the query
    const qp = req.nextUrl.searchParams.get("pin");
    const qs = req.nextUrl.searchParams.get("status");
    if (qp && /^\d{1,6}$/.test(qp)) pin = qp.padStart(4, "0");
    if (qs) status = qs.slice(0, 24);
  }

  return new NextResponse(badge(pin, status, theme), {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "public, max-age=300, s-maxage=300",
    },
  });
}
