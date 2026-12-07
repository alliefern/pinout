/* ---------------------------------------------------------------------------
   Featured box: reading what people point us at (a YouTube channel or video,
   a blog or its feed). Pure string work, no network, so it's all testable.
   The fetching lives in app/api/profile-feed/route.ts.
   ------------------------------------------------------------------------- */

export const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
export const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;

export type YouTubeInput =
  | { type: "video"; id: string }
  | { type: "channel"; id: string }
  /** a page we have to read to find the channel id: @handle, /c/name, /user/name */
  | { type: "page"; url: string };

function withScheme(raw: string) {
  const s = raw.trim();
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}

export function parseYouTube(raw: string): YouTubeInput | null {
  const s = (raw ?? "").trim();
  if (!s || s.length > 300) return null;
  const handle = s.match(/^@([A-Za-z0-9._-]{3,30})$/);
  if (handle) return { type: "page", url: `https://www.youtube.com/@${handle[1]}` };
  if (CHANNEL_ID.test(s)) return { type: "channel", id: s };
  let u: URL;
  try {
    u = new URL(withScheme(s));
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, "");
  if (host === "youtu.be") {
    const id = u.pathname.slice(1).split("/")[0];
    return VIDEO_ID.test(id) ? { type: "video", id } : null;
  }
  if (host !== "youtube.com" && host !== "youtube-nocookie.com") return null;
  const v = u.searchParams.get("v");
  if (u.pathname === "/watch" && v && VIDEO_ID.test(v)) return { type: "video", id: v };
  const parts = u.pathname.split("/").filter(Boolean);
  if (["shorts", "live", "embed", "v"].includes(parts[0]) && parts[1] && VIDEO_ID.test(parts[1])) return { type: "video", id: parts[1] };
  if (parts[0] === "channel" && parts[1] && CHANNEL_ID.test(parts[1])) return { type: "channel", id: parts[1] };
  if (parts[0]?.startsWith("@") && /^@[A-Za-z0-9._-]{3,30}$/.test(parts[0])) return { type: "page", url: `https://www.youtube.com/${parts[0]}` };
  if ((parts[0] === "c" || parts[0] === "user") && parts[1] && /^[A-Za-z0-9._-]{1,100}$/.test(parts[1])) {
    return { type: "page", url: `https://www.youtube.com/${parts[0]}/${parts[1]}` };
  }
  return null;
}

/** A channel page names its own id in a few places; any one will do. */
export function channelIdFromPage(html: string): string | null {
  const pats = [
    /<link[^>]+rel=["']canonical["'][^>]+href=["']https:\/\/www\.youtube\.com\/channel\/(UC[A-Za-z0-9_-]{22})["']/i,
    /feeds\/videos\.xml\?channel_id=(UC[A-Za-z0-9_-]{22})/,
    /<meta[^>]+itemprop=["'](?:channelId|identifier)["'][^>]+content=["'](UC[A-Za-z0-9_-]{22})["']/i,
    /"externalId"\s*:\s*"(UC[A-Za-z0-9_-]{22})"/,
    /"channelId"\s*:\s*"(UC[A-Za-z0-9_-]{22})"/,
  ];
  for (const p of pats) {
    const m = html.match(p);
    if (m) return m[1];
  }
  return null;
}

export const youtubeFeedUrl = (channelId: string) => `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;

// --------------------------------------------------------------- feeds (RSS/Atom)

export function decodeXml(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos|nbsp|hellip|mdash|ndash|rsquo|lsquo|rdquo|ldquo);/gi, (_, e: string) => {
      const k = e.toLowerCase();
      if (k[0] === "#") {
        const n = k[1] === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
        return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "";
      }
      return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" } as Record<string, string>)[k];
    });
}

export function stripTags(s: string): string {
  return s
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function looksLikeFeed(text: string): boolean {
  const head = text.slice(0, 2000);
  return /<rss[\s>]|<feed[\s>]|<rdf:RDF[\s>]/i.test(head);
}

/** Feeds a page advertises in its <head>. */
export function discoverFeeds(html: string, base: string): string[] {
  const out: string[] = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    if (!/rel=["']?alternate/i.test(tag)) continue;
    if (!/type=["']?application\/(rss|atom)\+xml/i.test(tag)) continue;
    const href = tag.match(/href=["']([^"']+)["']/i)?.[1];
    if (!href) continue;
    try {
      const u = new URL(decodeXml(href), base);
      // comment feeds are rarely what anyone means
      if (/comments/i.test(u.pathname) || /comments/i.test(tag.match(/title=["']([^"']*)["']/i)?.[1] ?? "")) continue;
      if (!out.includes(u.toString())) out.push(u.toString());
    } catch {}
  }
  return out;
}

/** Places blogs usually keep a feed, for sites that don't advertise one. */
export function guessFeeds(base: string): string[] {
  const u = new URL(base);
  const roots = new Set([u.origin, `${u.origin}${u.pathname.replace(/\/+$/, "")}`]);
  const out: string[] = [];
  for (const r of roots) for (const p of ["/feed", "/rss.xml", "/feed.xml", "/atom.xml", "/index.xml", "/rss"]) out.push(`${r}${p}`);
  return [...new Set(out)].slice(0, 8);
}

export interface FeedItem {
  title: string;
  url: string;
  published_at?: string;
  summary?: string;
  /** a picture the feed names for this item (not fetched yet) */
  image?: string;
  /** YouTube feeds only */
  video_id?: string;
}

function tagText(block: string, names: string[]): string | undefined {
  for (const n of names) {
    const re = new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, "i");
    const m = block.match(re);
    if (m && m[1].trim()) return decodeXml(m[1]).trim();
  }
  return undefined;
}

function attrOf(tag: string, name: string) {
  const m = tag.match(new RegExp(`\\s${name}=["']([^"']+)["']`, "i"));
  return m ? decodeXml(m[1]) : undefined;
}

function itemImage(block: string): string | undefined {
  for (const tag of block.match(/<media:(thumbnail|content)\b[^>]*>/gi) ?? []) {
    const url = attrOf(tag, "url");
    const medium = attrOf(tag, "medium");
    const type = attrOf(tag, "type");
    if (url && (/^media:thumbnail/i.test(tag.slice(1)) || medium === "image" || type?.startsWith("image/") || /\.(jpe?g|png|webp|gif)(\?|$)/i.test(url))) return url;
  }
  for (const tag of block.match(/<enclosure\b[^>]*>/gi) ?? []) {
    const url = attrOf(tag, "url");
    if (url && (attrOf(tag, "type") ?? "").startsWith("image/")) return url;
  }
  const itunes = block.match(/<itunes:image\b[^>]*>/i)?.[0];
  if (itunes && attrOf(itunes, "href")) return attrOf(itunes, "href");
  // first picture in the post body
  const body = tagText(block, ["content:encoded", "content", "description", "summary"]) ?? "";
  const img = body.match(/<img\b[^>]*\ssrc=["']([^"']+)["']/i)?.[1];
  return img ? decodeXml(img) : undefined;
}

function itemLink(block: string, atom: boolean): string | undefined {
  if (atom) {
    const links = block.match(/<link\b[^>]*>/gi) ?? [];
    const alt = links.find((l) => !/rel=/i.test(l) || /rel=["']alternate["']/i.test(l));
    return alt ? attrOf(alt, "href") : undefined;
  }
  return tagText(block, ["link"]) ?? block.match(/<guid[^>]*isPermaLink=["']true["'][^>]*>([\s\S]*?)<\/guid>/i)?.[1]?.trim();
}

function isoDate(s: string | undefined) {
  if (!s) return undefined;
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toISOString() : undefined;
}

function absUrl(u: string | undefined, base: string): string | undefined {
  if (!u) return undefined;
  try {
    const x = new URL(u.trim(), base);
    return x.protocol === "https:" || x.protocol === "http:" ? x.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** Every item in an RSS or Atom feed, in feed order. */
export function parseFeed(xml: string, base: string): FeedItem[] {
  const atom = /<feed[\s>]/i.test(xml.slice(0, 2000)) && !/<rss[\s>]/i.test(xml.slice(0, 2000));
  const blocks = xml.match(atom ? /<entry\b[\s\S]*?<\/entry>/gi : /<item\b[\s\S]*?<\/item>/gi) ?? [];
  const items: FeedItem[] = [];
  for (const b of blocks.slice(0, 50)) {
    const title = stripTags(tagText(b, ["title", "media:title"]) ?? "").slice(0, 200);
    const url = absUrl(itemLink(b, atom), base);
    if (!title || !url) continue;
    const video = b.match(/<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/)?.[1];
    const summaryRaw = tagText(b, ["media:description", "summary", "description", "content:encoded", "content"]);
    const summary = summaryRaw ? stripTags(summaryRaw).slice(0, 220) : undefined;
    const image = absUrl(itemImage(b), base);
    items.push({
      title,
      url,
      published_at: isoDate(tagText(b, ["published", "pubDate", "updated", "dc:date"])),
      ...(summary && { summary }),
      ...(image && { image }),
      ...(video && { video_id: video }),
    });
  }
  return items;
}

/** The newest item: by date when the feed has dates, otherwise the first one. */
export function latest(items: FeedItem[]): FeedItem | null {
  if (!items.length) return null;
  const dated = items.filter((i) => i.published_at);
  if (dated.length === items.length) return [...dated].sort((a, b) => Date.parse(b.published_at!) - Date.parse(a.published_at!))[0];
  return items[0];
}

/** og:image (or twitter:image) from a page's <head>. */
export function shareImage(html: string, base: string): string | undefined {
  for (const key of ["og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"]) {
    const tag = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, "i"))?.[0];
    const content = tag?.match(/content=["']([^"']+)["']/i)?.[1];
    const u = absUrl(content ? decodeXml(content) : undefined, base);
    if (u) return u;
  }
  return undefined;
}

export function normalizeBlogInput(raw: string): string | null {
  const s = (raw ?? "").trim();
  if (!s || s.length > 500 || /\s/.test(s)) return null;
  try {
    const u = new URL(withScheme(s));
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (!u.hostname.includes(".") || u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}
