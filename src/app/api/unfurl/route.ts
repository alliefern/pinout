import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { NextResponse, type NextRequest } from "next/server";
import { getAdminSupabase, getAnonSupabase, supabaseConfigured } from "@/lib/supabase/server";

export const runtime = "nodejs";

/* Spec-sheet link previews: title, domain, one-line summary. No hero images. */

function privateIp(ip: string) {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    return v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:127.") || v === "::";
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

async function safeUrl(raw: string) {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(u.protocol) || u.username || u.password) return null;
  if (u.port && !["80", "443"].includes(u.port)) return null;
  const host = u.hostname;
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return null;
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length || addrs.some((a) => privateIp(a.address))) return null;
  return u;
}

function decode(s: string) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

function meta(html: string, keys: string[]) {
  for (const k of keys) {
    const re = new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*>`, "i");
    const tag = html.match(re)?.[0];
    const content = tag?.match(/content=["']([^"']*)["']/i)?.[1];
    if (content) return decode(content);
  }
  return null;
}

async function fetchHtml(start: URL) {
  let url = start;
  for (let hop = 0; hop < 4; hop++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(url, {
      redirect: "manual",
      signal: ctrl.signal,
      headers: { "user-agent": "GoneShippingBot/1.0 (+link previews)", accept: "text/html" },
    }).finally(() => clearTimeout(t));
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      const next = await safeUrl(new URL(res.headers.get("location")!, url).toString());
      if (!next) return null;
      url = next;
      continue;
    }
    if (!res.ok || !(res.headers.get("content-type") || "").includes("text/html")) return null;
    const reader = res.body?.getReader();
    if (!reader) return null;
    let html = "";
    const dec = new TextDecoder();
    while (html.length < 300_000) {
      const { done, value } = await reader.read();
      if (done) break;
      html += dec.decode(value, { stream: true });
      if (html.includes("</head>")) break;
    }
    reader.cancel().catch(() => {});
    return html;
  }
  return null;
}

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("url") || "";
  const u = await safeUrl(raw);
  if (!u) return NextResponse.json({ error: "bad_url" }, { status: 400 });
  const key = u.toString();
  const domain = u.hostname.replace(/^www\./, "");

  if (supabaseConfigured) {
    const { data } = await getAnonSupabase().from("link_previews").select("*").eq("url", key).maybeSingle();
    if (data && Date.now() - new Date(data.fetched_at).getTime() < 7 * 86400_000) {
      return NextResponse.json(data, { headers: { "cache-control": "public, s-maxage=86400" } });
    }
  }

  let title: string | null = null;
  let description: string | null = null;
  let image: string | null = null;
  try {
    const html = await fetchHtml(u);
    if (html) {
      title = meta(html, ["og:title", "twitter:title"]) || (html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ? decode(html.match(/<title[^>]*>([^<]*)<\/title>/i)![1]) : null);
      description = meta(html, ["og:description", "description", "twitter:description"]);
      // social share image, made absolute; only https images are passed through
      const raw = meta(html, ["og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"]);
      if (raw) {
        try {
          const abs = new URL(raw, u);
          if (abs.protocol === "https:") image = abs.toString().slice(0, 1000);
        } catch {}
      }
    }
  } catch {}

  const row = {
    url: key,
    title: title?.slice(0, 140) ?? null,
    description: description?.slice(0, 200) ?? null,
    image,
    domain,
    fetched_at: new Date().toISOString(),
  };
  const admin = getAdminSupabase();
  if (admin) await admin.from("link_previews").upsert(row);
  return NextResponse.json(row, { headers: { "cache-control": "public, s-maxage=86400" } });
}
