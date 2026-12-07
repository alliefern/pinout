// Featured box parsing (src/lib/feeds.ts). Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as F from "../src/lib/feeds.ts";

test("YouTube: videos, shorts, channels and handles", () => {
  assert.deepEqual(F.parseYouTube("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10"), { type: "video", id: "dQw4w9WgXcQ" });
  assert.deepEqual(F.parseYouTube("youtu.be/dQw4w9WgXcQ?si=abc"), { type: "video", id: "dQw4w9WgXcQ" });
  assert.deepEqual(F.parseYouTube("https://youtube.com/shorts/dQw4w9WgXcQ"), { type: "video", id: "dQw4w9WgXcQ" });
  assert.deepEqual(F.parseYouTube("https://m.youtube.com/live/dQw4w9WgXcQ"), { type: "video", id: "dQw4w9WgXcQ" });
  assert.deepEqual(F.parseYouTube("https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv"), { type: "channel", id: "UCabcdefghijklmnopqrstuv" });
  assert.deepEqual(F.parseYouTube("@goneshipping"), { type: "page", url: "https://www.youtube.com/@goneshipping" });
  assert.deepEqual(F.parseYouTube("youtube.com/@gone.shipping/videos"), { type: "page", url: "https://www.youtube.com/@gone.shipping" });
  assert.deepEqual(F.parseYouTube("https://www.youtube.com/c/SomeName"), { type: "page", url: "https://www.youtube.com/c/SomeName" });
});

test("YouTube: everything else is a no", () => {
  for (const bad of ["", "https://evil.example/watch?v=dQw4w9WgXcQ", "https://youtube.com.evil.example/@x", "https://www.youtube.com/watch?v=short", "javascript:alert(1)", "https://www.youtube.com/feed/trending", "@a"]) {
    assert.equal(F.parseYouTube(bad), null, bad);
  }
});

test("finds the channel id on a channel page", () => {
  const html = `<html><head><link rel="canonical" href="https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv"></head></html>`;
  assert.equal(F.channelIdFromPage(html), "UCabcdefghijklmnopqrstuv");
  assert.equal(F.channelIdFromPage(`<link rel="alternate" type="application/rss+xml" title="RSS" href="https://www.youtube.com/feeds/videos.xml?channel_id=UCzzzzzzzzzzzzzzzzzzzzzz">`), "UCzzzzzzzzzzzzzzzzzzzzzz");
  assert.equal(F.channelIdFromPage("<html>nothing</html>"), null);
});

const YT_FEED = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
 <link rel="self" href="http://www.youtube.com/feeds/videos.xml?channel_id=UCabcdefghijklmnopqrstuv"/>
 <title>Channel</title>
 <entry>
  <id>yt:video:AAAAAAAAAAA</id>
  <yt:videoId>AAAAAAAAAAA</yt:videoId>
  <title>Newest &amp; best</title>
  <link rel="alternate" href="https://www.youtube.com/watch?v=AAAAAAAAAAA"/>
  <published>2026-12-01T10:00:00+00:00</published>
  <media:group><media:title>Newest &amp; best</media:title><media:thumbnail url="https://i1.ytimg.com/vi/AAAAAAAAAAA/hqdefault.jpg" width="480" height="360"/><media:description>We shipped it.</media:description></media:group>
 </entry>
 <entry>
  <yt:videoId>BBBBBBBBBBB</yt:videoId>
  <title>Older</title>
  <link rel="alternate" href="https://www.youtube.com/watch?v=BBBBBBBBBBB"/>
  <published>2026-11-01T10:00:00+00:00</published>
 </entry>
</feed>`;

test("YouTube feed: latest video with its id", () => {
  const items = F.parseFeed(YT_FEED, "https://www.youtube.com/feeds/videos.xml");
  assert.equal(items.length, 2);
  const top = F.latest(items);
  assert.equal(top.video_id, "AAAAAAAAAAA");
  assert.equal(top.title, "Newest & best");
  assert.equal(top.summary, "We shipped it.");
  assert.equal(top.published_at, "2026-12-01T10:00:00.000Z");
});

const RSS = `<?xml version="1.0"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>
<title>My blog</title>
<item><title>Old post</title><link>https://blog.example/old</link><pubDate>Mon, 02 Nov 2026 09:00:00 GMT</pubDate></item>
<item><title><![CDATA[New post: <b>bold</b> moves]]></title><link>/new-post</link><pubDate>Tue, 01 Dec 2026 09:00:00 GMT</pubDate>
<description><![CDATA[<p>First line &amp; more <script>alert(1)</script></p>]]></description>
<content:encoded><![CDATA[<p><img src="/img/cover.png"> words</p>]]></content:encoded></item>
</channel></rss>`;

test("RSS: newest by date, relative links resolved, tags stripped", () => {
  const top = F.latest(F.parseFeed(RSS, "https://blog.example/feed"));
  assert.equal(top.title, "New post: bold moves");
  assert.equal(top.url, "https://blog.example/new-post");
  assert.equal(top.image, "https://blog.example/img/cover.png");
  assert.equal(top.summary, "First line & more");
});

test("feed items with javascript: links are skipped", () => {
  const xml = `<rss><channel><item><title>x</title><link>javascript:alert(1)</link></item></channel></rss>`;
  assert.deepEqual(F.parseFeed(xml, "https://blog.example/"), []);
});

test("feed discovery and fallbacks", () => {
  const html = `<head><link rel="alternate" type="application/rss+xml" title="Comments" href="/comments/feed"><link rel="alternate" type="application/rss+xml" href="/feed.xml"></head>`;
  assert.deepEqual(F.discoverFeeds(html, "https://blog.example/posts"), ["https://blog.example/feed.xml"]);
  assert.ok(F.guessFeeds("https://blog.example/").includes("https://blog.example/feed"));
  assert.ok(F.looksLikeFeed(RSS));
  assert.ok(!F.looksLikeFeed("<!doctype html><html>"));
});

test("share image from a post page", () => {
  assert.equal(F.shareImage(`<meta property="og:image" content="/og.png">`, "https://blog.example/p/1"), "https://blog.example/og.png");
  assert.equal(F.shareImage(`<meta property="og:image" content="javascript:x">`, "https://blog.example/"), undefined);
});

test("blog input gets a scheme, rejects junk", () => {
  assert.equal(F.normalizeBlogInput("blog.example"), "https://blog.example/");
  assert.equal(F.normalizeBlogInput("ftp://blog.example"), null);
  assert.equal(F.normalizeBlogInput("not a url"), null);
});
