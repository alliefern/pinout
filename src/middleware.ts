import { NextResponse, type NextRequest } from "next/server";
import { SITE_HOST, SITE_URL } from "@/lib/constants";

/** Hosts we used to live on. Visitors there get forwarded to SITE_URL. */
const LEGACY_HOSTS = new Set(["pinoutchat.com"]);

/**
 * Badge and build-log images are embedded in READMEs and About pages around
 * the web. They keep answering on the old domain directly, with no redirect
 * hop, so image proxies that don't follow redirects still show them.
 */
const SERVE_ON_LEGACY = ["/api/badge/", "/api/log/"];

export function middleware(req: NextRequest) {
  const host = (req.headers.get("host") || "").toLowerCase().split(":")[0].replace(/^www\./, "");
  // Only forward once SITE_URL points somewhere new, so this is a no-op until the switch.
  if (!LEGACY_HOSTS.has(host) || LEGACY_HOSTS.has(SITE_HOST)) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  if (SERVE_ON_LEGACY.some((p) => pathname.startsWith(p))) return NextResponse.next();
  return NextResponse.redirect(`${SITE_URL}${pathname}${search}`, 308);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
