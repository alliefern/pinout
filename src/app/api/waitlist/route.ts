import { NextResponse, type NextRequest } from "next/server";

export const runtime = "nodejs";

/*
  Waitlist signup -> Kit.

  KIT_FORM_ID (required): the ID of a Kit form. Works on Kit's free plan.
    Signups go through Kit's own form endpoint, exactly like an embedded Kit form,
    so the form's settings (double opt-in, incentive email, tags) all apply.
  KIT_API_KEY (optional): a Kit v4 API key. If set, we use the v4 API instead,
    which also records the referrer.
  WAITLIST_MOCK=true: skip Kit and pretend it worked. Local testing only.
*/

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const hits = new Map<string, number[]>();

function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > 5;
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { email?: string; company?: string; ref?: string };
  const email = (body.email || "").trim().toLowerCase();

  // honeypot: real people never see the "company" field
  if (body.company) return NextResponse.json({ ok: true });
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "bad_email" }, { status: 400 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (limited(ip)) return NextResponse.json({ error: "rate_limit" }, { status: 429 });

  if (process.env.WAITLIST_MOCK === "true") return NextResponse.json({ ok: true, mock: true });

  const formId = process.env.KIT_FORM_ID;
  if (!formId) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const referrer = req.headers.get("referer") || undefined;

  try {
    const apiKey = process.env.KIT_API_KEY;
    if (apiKey) {
      const headers = { "content-type": "application/json", "x-kit-api-key": apiKey };
      const sub = await fetch("https://api.kit.com/v4/subscribers", {
        method: "POST",
        headers,
        body: JSON.stringify({ email_address: email }),
      });
      if (!sub.ok) throw new Error(`kit subscriber ${sub.status}`);
      const add = await fetch(`https://api.kit.com/v4/forms/${encodeURIComponent(formId)}/subscribers`, {
        method: "POST",
        headers,
        body: JSON.stringify({ email_address: email, referrer }),
      });
      if (!add.ok) throw new Error(`kit form ${add.status}`);
    } else {
      const res = await fetch(`https://app.kit.com/forms/${encodeURIComponent(formId)}/subscriptions`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
        body: new URLSearchParams({ email_address: email }).toString(),
      });
      const json = (await res.json().catch(() => ({}))) as { status?: string };
      if (!res.ok || (json.status && json.status !== "success")) throw new Error(`kit form ${res.status}`);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("waitlist signup failed", e);
    return NextResponse.json({ error: "upstream" }, { status: 502 });
  }
}
