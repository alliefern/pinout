"use client";

import { useState } from "react";
import { VIDEO_ID } from "@/lib/feeds";
import type { ProfileFeed, ProfileLink } from "@/lib/types";
import { ArrowRightIcon, YouTubeIcon } from "@/components/Icons";

/* ---------------------------------------------------------------------------
   The linktree-ish half of a profile page: featured video/post and link rows.
   Pictures only ever come from our own storage (scanned copies) or, in the
   demo, from the browser itself. Videos load from YouTube only on a click.
   ------------------------------------------------------------------------- */

/** Pictures we're willing to show: our own public storage, or a demo data URL. */
export function ourPicture(url: string | null | undefined): string | null {
  if (!url) return null;
  const sb = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  if (sb && url.startsWith(`${sb}/storage/v1/object/public/`) && !/[\s"'()<>\\]/.test(url)) return url;
  if (!sb && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(url)) return url;
  return null;
}

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function safeLink(url: string) {
  return /^https?:\/\//i.test(url) ? url : undefined;
}

const longDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : null;

function YouTubeFeature({ feed }: { feed: ProfileFeed }) {
  const [play, setPlay] = useState(false);
  const item = feed.item!;
  const id = item.video_id && VIDEO_ID.test(item.video_id) ? item.video_id : null;
  if (!id) return null;
  const thumb = ourPicture(item.image_url);
  const date = longDate(item.published_at);
  return (
    <article className="feat">
      <div className="feat-video">
        {play ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
            title={item.title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
            allowFullScreen
          />
        ) : (
          <button type="button" className="feat-poster" onClick={() => setPlay(true)} aria-label={`Play “${item.title}” (loads from YouTube)`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- our scanned copy, not YouTube's */}
            {thumb ? <img src={thumb} alt="" /> : <span className="feat-poster-blank" aria-hidden="true" />}
            <span className="feat-play" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
                <path d="M8 5.5v13l10.5-6.5z" />
              </svg>
            </span>
            <span className="feat-consent mono">plays from YouTube</span>
          </button>
        )}
      </div>
      <div className="feat-meta">
        <span className="feat-kicker mono">
          <YouTubeIcon size={12} />
          {feed.source.includes("watch") || feed.source.includes("youtu.be") || feed.source.includes("shorts") ? "FEATURED VIDEO" : "LATEST VIDEO"}
        </span>
        <a href={item.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="feat-title">
          {item.title}
        </a>
        {date && <span className="feat-date mono">{date}</span>}
      </div>
    </article>
  );
}

function BlogFeature({ feed }: { feed: ProfileFeed }) {
  const item = feed.item!;
  const href = safeLink(item.url);
  if (!href) return null;
  const pic = ourPicture(item.image_url);
  const date = longDate(item.published_at);
  return (
    <a className="feat feat-blog" href={href} target="_blank" rel="noopener noreferrer nofollow ugc" data-pic={pic ? "true" : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element -- our scanned copy, not the blog's */}
      {pic && <img className="feat-blog-img" src={pic} alt="" />}
      <span className="feat-meta">
        <span className="feat-kicker mono">LATEST POST · {item.site || hostOf(href)}</span>
        <span className="feat-title">{item.title}</span>
        {item.summary && <span className="feat-summary">{item.summary}</span>}
        {date && <span className="feat-date mono">{date}</span>}
      </span>
    </a>
  );
}

export function FeaturedBox({ feeds }: { feeds: ProfileFeed[] }) {
  const yt = feeds.find((f) => f.kind === "youtube" && f.item);
  const blog = feeds.find((f) => f.kind === "blog" && f.item);
  if (!yt && !blog) return null;
  return (
    <div className="space-y-3">
      {yt && <YouTubeFeature feed={yt} />}
      {blog && <BlogFeature feed={blog} />}
    </div>
  );
}

export function LinkTile({ title, image }: { title: string; image: string | null }) {
  const pic = ourPicture(image);
  return (
    <span className="link-tile" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- our own storage */}
      {pic ? <img src={pic} alt="" /> : <span className="link-tile-letter">{(title.trim()[0] ?? "•").toUpperCase()}</span>}
    </span>
  );
}

export function LinkRows({ links }: { links: ProfileLink[] }) {
  if (!links.length) return null;
  return (
    <ul className="space-y-2">
      {links.map((l) => {
        const href = safeLink(l.url);
        if (!href) return null;
        return (
          <li key={l.id}>
            <a className="link-row" href={href} target="_blank" rel="noopener noreferrer nofollow ugc" title={href}>
              <LinkTile title={l.title} image={l.image_url} />
              <span className="min-w-0 flex-1">
                <span className="link-row-title">{l.title}</span>
                {l.note && <span className="link-row-note">{l.note}</span>}
                <span className="link-row-host mono">{hostOf(href)}</span>
              </span>
              <ArrowRightIcon />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
