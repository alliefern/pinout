import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminSupabase, supabaseConfigured } from "@/lib/supabase/server";
import { fetchBytes, fetchText, safeUrl } from "@/lib/safeFetch";
import { scanImage, sniff } from "@/lib/moderation";
import { allow, clientKey } from "@/lib/ratelimit";
import {
  channelIdFromPage,
  discoverFeeds,
  guessFeeds,
  latest,
  looksLikeFeed,
  normalizeBlogInput,
  parseFeed,
  parseYouTube,
  shareImage,
  VIDEO_ID,
  youtubeFeedUrl,
} from "@/lib/feeds";
import type { FeedKind, ProfileFeedItem } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 30;

/*
 * The featured box on a profile: your latest YouTube video and/or blog post.
 *
 *   set     (signed in)  you name a channel, video, blog or feed; we read it now
 *   clear   (signed in)  take it off your profile, picture and all
 *   refresh (anyone)     a visitor's page asks; only rows past their refresh time
 *                        are re-read, so calling it often costs nothing
 *
 * Pictures are never hotlinked. The server downloads them (SSRF-checked),
 * checks they really are images, runs the same nudity scan as uploads, and
 * stores a copy. The old copy is deleted when a newer post replaces it. The
 * video itself only loads from YouTube when a visitor presses play.
 */

const HOURS = 3_600_000;
const FRESH_FOR = 6 * HOURS;
const RETRY_AFTER = 2 * HOURS;
const PINNED_FOR = 30 * 24 * HOURS;
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };
const PUBLIC = "user_id, kind, source, item, fetched_at, refresh_after, updated_at";

class FeedError extends Error {
  constructor(public code: "bad_source" | "no_feed") {
    super(code);
  }
}

function fail(code: string, status = 422) {
  return NextResponse.json({ code }, { status });
}

type Resolved = { feed_url: string | null; item: ProfileFeedItem; image?: string[]; pinned: boolean };

async function readFeed(feedUrl: string) {
  const u = await safeUrl(feedUrl);
  if (!u) return null;
  const r = await fetchText(u, 1_500_000, "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.1");
  if (!r || !looksLikeFeed(r.text)) return null;
  return { url: r.url.toString(), items: parseFeed(r.text, r.url.toString()) };
}

async function resolveYouTube(source: string): Promise<Resolved> {
  const p = parseYouTube(source);
  if (!p) throw new FeedError("bad_source");
  const thumbs = (id: string) => [`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`, `https://i.ytimg.com/vi/${id}/hqdefault.jpg`];

  if (p.type === "video") {
    const watch = `https://www.youtube.com/watch?v=${p.id}`;
    const o = await fetchText(new URL(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watch)}`), 64_000, "application/json");
    let title = "";
    let author: string | undefined;
    try {
      const j = JSON.parse(o?.text ?? "{}");
      title = String(j.title ?? "").slice(0, 200);
      author = j.author_name ? String(j.author_name).slice(0, 100) : undefined;
    } catch {}
    if (!title) throw new FeedError("no_feed"); // private, deleted or not embeddable
    return { feed_url: null, item: { title, url: watch, video_id: p.id, ...(author && { author }) }, image: thumbs(p.id), pinned: true };
  }

  let channel = p.type === "channel" ? p.id : null;
  if (p.type === "page") {
    const page = await fetchText(new URL(p.url), 1_500_000, "text/html");
    channel = page ? channelIdFromPage(page.text) : null;
  }
  if (!channel) throw new FeedError("no_feed");
  const feed = await readFeed(youtubeFeedUrl(channel));
  const top = feed && latest(feed.items);
  if (!top?.video_id || !VIDEO_ID.test(top.video_id)) throw new FeedError("no_feed");
  return {
    feed_url: youtubeFeedUrl(channel),
    item: {
      title: top.title,
      url: `https://www.youtube.com/watch?v=${top.video_id}`,
      video_id: top.video_id,
      ...(top.published_at && { published_at: top.published_at }),
    },
    image: thumbs(top.video_id),
    pinned: false,
  };
}

async function resolveBlog(source: string, knownFeed?: string | null): Promise<Resolved> {
  let feed = knownFeed ? await readFeed(knownFeed) : null;
  if (!feed) {
    const norm = normalizeBlogInput(source);
    const start = norm && (await safeUrl(norm));
    if (!start) throw new FeedError("bad_source");
    const r = await fetchText(start, 1_500_000, "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/html;q=0.8, */*;q=0.1");
    if (!r) throw new FeedError("no_feed");
    if (looksLikeFeed(r.text)) feed = { url: r.url.toString(), items: parseFeed(r.text, r.url.toString()) };
    else {
      const tries = [...discoverFeeds(r.text, r.url.toString()), ...guessFeeds(r.url.toString())].slice(0, 6);
      for (const t of tries) {
        feed = await readFeed(t);
        if (feed?.items.length) break;
      }
    }
  }
  const top = feed && latest(feed.items);
  if (!feed || !top || top.url.length > 1000) throw new FeedError("no_feed");
  const images = top.image ? [top.image] : [];
  if (!images.length) {
    // no picture in the feed: try the post's own share image
    const u = await safeUrl(top.url);
    const page = u && (await fetchText(u, 400_000, "text/html"));
    const og = page ? shareImage(page.text, page.url.toString()) : undefined;
    if (og) images.push(og);
  }
  let site: string | undefined;
  try {
    site = new URL(top.url).hostname.replace(/^www\./, "");
  } catch {}
  return {
    feed_url: feed.url,
    item: {
      title: top.title,
      url: top.url,
      ...(top.published_at && { published_at: top.published_at }),
      ...(top.summary && { summary: top.summary }),
      ...(site && { site }),
    },
    image: images,
    pinned: false,
  };
}

/** Copy the first picture that downloads and passes the scan. Null when none do. */
async function copyImage(admin: SupabaseClient, uid: string, kind: FeedKind, sources: string[]) {
  for (const raw of sources.slice(0, 3)) {
    const src = await safeUrl(raw);
    if (!src) continue;
    const got = await fetchBytes(src, 10 * 1024 * 1024, "image/*");
    if (!got || got === "too_large") continue;
    const mime = sniff(got.buf, `feed-${kind}`);
    const ext = mime ? EXT[mime] : undefined;
    if (!mime || !ext) continue;
    try {
      const scan = await scanImage(got.buf, `feed-${kind}.${ext}`, mime);
      if (scan.blocked) {
        await admin.from("moderation_log").insert({ user_id: uid, kind: "nsfw", detail: { source: src.toString().slice(0, 300), feed: kind, provider: scan.provider } });
        return null;
      }
    } catch {
      continue; // scanner down: no picture rather than an unchecked one
    }
    // attachments bucket (10MB cap); no attachments row, so the message sweeps leave it alone
    const path = `${uid}/feed/${kind}-${crypto.randomUUID()}.${ext}`;
    const up = await admin.storage.from("attachments").upload(path, got.buf, { contentType: mime, upsert: false });
    if (up.error) return null;
    return { path, url: admin.storage.from("attachments").getPublicUrl(path).data.publicUrl };
  }
  return null;
}

async function resolve(kind: FeedKind, source: string, knownFeed?: string | null) {
  return kind === "youtube" ? resolveYouTube(source) : resolveBlog(source, knownFeed);
}

async function signedIn(req: NextRequest, admin: SupabaseClient) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data.user?.id ?? null;
}

const nextRefresh = (pinned: boolean) => new Date(Date.now() + (pinned ? PINNED_FOR : FRESH_FOR)).toISOString();

export async function POST(req: NextRequest) {
  if (!supabaseConfigured) return fail("not_configured", 503);
  const admin = getAdminSupabase();
  if (!admin) return fail("not_configured", 503);
  const body = (await req.json().catch(() => ({}))) as { action?: string; kind?: string; source?: string; user?: string };
  const kind = body.kind === "youtube" || body.kind === "blog" ? body.kind : null;

  // ------------------------------------------------------------ refresh (public)
  if (body.action === "refresh") {
    if (!body.user || !/^[0-9a-f-]{36}$/i.test(body.user)) return fail("bad_user", 400);
    if (!allow(`feed-refresh:${clientKey(req)}`, 30, 60_000)) return fail("rate_limit", 429);
    const now = new Date().toISOString();
    // claim stale rows first, so two visitors at once don't both re-read the feed
    const { data: claimed } = await admin
      .from("profile_feeds")
      .update({ refresh_after: new Date(Date.now() + 10 * 60_000).toISOString() })
      .eq("user_id", body.user)
      .lt("refresh_after", now)
      .select("user_id, kind, source, feed_url, item, image_path");
    for (const row of claimed ?? []) {
      try {
        const r = await resolve(row.kind, row.source, row.feed_url);
        const same = row.item?.url === r.item.url;
        let image = same && row.item?.image_url ? { path: row.image_path as string, url: row.item.image_url as string } : null;
        if (!same) image = r.image?.length ? await copyImage(admin, row.user_id, row.kind, r.image) : null;
        await admin
          .from("profile_feeds")
          .update({
            feed_url: r.feed_url,
            item: { ...r.item, ...(image && { image_url: image.url }) },
            image_path: image?.path ?? null,
            fetched_at: now,
            refresh_after: nextRefresh(r.pinned),
          })
          .eq("user_id", row.user_id)
          .eq("kind", row.kind);
        if (!same && row.image_path && row.image_path !== image?.path) await admin.storage.from("attachments").remove([row.image_path]);
      } catch {
        // keep showing the last good item; try again later
        await admin.from("profile_feeds").update({ refresh_after: new Date(Date.now() + RETRY_AFTER).toISOString() }).eq("user_id", row.user_id).eq("kind", row.kind);
      }
    }
    const { data } = await admin.from("profile_feeds").select(PUBLIC).eq("user_id", body.user);
    return NextResponse.json(data ?? [], { headers: { "cache-control": "no-store" } });
  }

  // --------------------------------------------------------- set / clear (yours)
  const uid = await signedIn(req, admin);
  if (!uid) return fail("not_signed_in", 401);
  if (!kind) return fail("bad_source", 400);
  const { data: profile } = await admin.from("profiles").select("banned_at").eq("id", uid).maybeSingle();
  if (profile?.banned_at) return fail("banned", 403);
  const { data: existing } = await admin.from("profile_feeds").select("image_path").eq("user_id", uid).eq("kind", kind).maybeSingle();

  if (body.action === "clear") {
    await admin.from("profile_feeds").delete().eq("user_id", uid).eq("kind", kind);
    if (existing?.image_path) await admin.storage.from("attachments").remove([existing.image_path]);
    return NextResponse.json({ ok: true });
  }

  if (body.action !== "set") return fail("bad_source", 400);
  const source = String(body.source ?? "").trim().slice(0, 500);
  if (!source) return fail("bad_source", 400);
  if (!allow(`feed-set:${uid}`, 10, 10 * 60_000)) return fail("rate_limit", 429);

  let r: Resolved;
  try {
    r = await resolve(kind, source);
  } catch (e) {
    return fail(e instanceof FeedError ? e.code : "no_feed");
  }
  const image = r.image?.length ? await copyImage(admin, uid, kind, r.image) : null;
  const now = new Date().toISOString();
  const { data, error } = await admin
    .from("profile_feeds")
    .upsert({
      user_id: uid,
      kind,
      source,
      feed_url: r.feed_url,
      item: { ...r.item, ...(image && { image_url: image.url }) },
      image_path: image?.path ?? null,
      fetched_at: now,
      refresh_after: nextRefresh(r.pinned),
      updated_at: now,
    })
    .select(PUBLIC)
    .single();
  if (error) {
    if (image) await admin.storage.from("attachments").remove([image.path]);
    return fail("unknown", 500);
  }
  if (existing?.image_path && existing.image_path !== image?.path) await admin.storage.from("attachments").remove([existing.image_path]);
  return NextResponse.json(data);
}
