import { NextResponse, type NextRequest } from "next/server";
import { SITE_HOST, SITE_URL } from "@/lib/constants";

/** Hosts we used to live on. Visitors there get forwarded to SITE_URL. */
const LEGACY_HOSTS = new Set(["pinoutchat.com"]);

/**
 * Every /api route keeps answering on the old domain directly, with no
 * redirect hop:
 * - Badge and build-log images are embedded in READMEs and About pages around
 *   the web, and some image proxies don't follow redirects.
 * - A tab opened on the old domain before the switch keeps calling its own
 *   origin's /api routes. A cross-origin 308 on a POST with an auth header
 *   fails the CORS preflight, so the browser only sees "Failed to fetch" and
 *   uploads die with "Something shorted out" until the person reloads.
 * Pages still redirect, so a reload lands on SITE_URL.
 */
const SERVE_ON_LEGACY = ["/api/"];

export function middleware(req: NextRequest) {
  const host = (req.headers.get("host") || "").toLowerCase().split(":")[0].replace(/^www\./, "");
  // Only forward once SITE_URL points somewhere new, so this is a no-op until the switch.
  if (!LEGACY_HOSTS.has(host) || LEGACY_HOSTS.has(SITE_HOST)) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  if (SERVE_ON_LEGACY.some((p) => pathname.startsWith(p))) return NextResponse.next();
  // Tag the visit so the new site can say "formerly Pinout" (see RebrandNotice).
  const params = new URLSearchParams(search);
  params.set("from", "pinout");
  return NextResponse.redirect(`${SITE_URL}${pathname}?${params}`, 308);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
