"use client";

import { createElement, useMemo, type CSSProperties, type ReactNode } from "react";
import { aboutText, ourImage, parseAbout, type AboutNode, type AboutStyle } from "@/lib/aboutHtml";

/*
 * Renders an About box from the allowlisted tree in lib/aboutHtml.ts. Every
 * element is made by React here, never from the member's HTML string, so text
 * is always escaped and only the attributes below ever reach the page.
 */

const FONTS: Record<NonNullable<AboutStyle["font"]>, string> = {
  serif: 'Georgia, "Times New Roman", serif',
  mono: "var(--font-mono, ui-monospace, monospace)",
  hand: '"Comic Sans MS", "Comic Neue", "Chalkboard SE", cursive',
  display: 'Impact, "Arial Black", "Haettenschweiler", sans-serif',
};
const SIZES: Record<NonNullable<AboutStyle["size"]>, string> = { small: "0.85em", large: "1.3em", xlarge: "1.7em" };

function css(s: AboutStyle | undefined): CSSProperties | undefined {
  if (!s) return undefined;
  const out: CSSProperties = {};
  if (s.color) out.color = s.color;
  if (s.background) {
    out.background = s.background;
    out.borderRadius = 3;
    out.padding = "0 0.15em";
  }
  if (s.align) out.textAlign = s.align;
  if (s.font) out.fontFamily = FONTS[s.font];
  if (s.size) out.fontSize = SIZES[s.size];
  return out;
}

function hostOf(href: string) {
  try {
    return href.startsWith("mailto:") ? null : new URL(href).host.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function render(nodes: AboutNode[], keyBase = ""): ReactNode[] {
  return nodes.map((n, i) => {
    const key = `${keyBase}${i}`;
    if (typeof n === "string") return n;
    const style = css(n.style);
    const kids = () => render(n.children, `${key}.`);
    switch (n.tag) {
      case "br":
        return <br key={key} />;
      case "hr":
        return <hr key={key} className="about-hr" />;
      case "img":
        // eslint-disable-next-line @next/next/no-img-element -- our own storage, already sized
        return <img key={key} src={n.src} alt={n.alt ?? ""} className="about-img" loading="lazy" decoding="async" referrerPolicy="no-referrer" />;
      case "a": {
        const host = hostOf(n.href!);
        const label = aboutText(n.children).toLowerCase();
        return (
          <span key={key}>
            <a href={n.href} title={n.href} target="_blank" rel="noopener noreferrer nofollow ugc" style={style} className="about-link">
              {kids()}
            </a>
            {host && !label.includes(host.toLowerCase()) && <span className="link-host">{host}</span>}
          </span>
        );
      }
      case "marquee":
        return (
          <div key={key} className="about-marquee" style={style}>
            <span>{kids()}</span>
          </div>
        );
      case "p":
        // a div, so a list or quote typed inside a paragraph still nests cleanly
        return (
          <div key={key} className="about-p" style={style}>
            {kids()}
          </div>
        );
      default:
        return createElement(n.tag, { key, style, className: `about-${n.tag}` }, ...kids());
    }
  });
}

export function useAboutNodes(html: string | null | undefined) {
  return useMemo(() => parseAbout(html ?? "", { imageOk: (src) => ourImage(src, process.env.NEXT_PUBLIC_SUPABASE_URL) }), [html]);
}

export function AboutContent({ html }: { html: string | null | undefined }) {
  const nodes = useAboutNodes(html);
  return <div className="about-box">{render(nodes)}</div>;
}

/** True when there's nothing worth showing (only whitespace). */
export function aboutIsEmpty(html: string | null | undefined) {
  if (!html?.trim()) return true;
  const nodes = parseAbout(html, { imageOk: (src) => ourImage(src, process.env.NEXT_PUBLIC_SUPABASE_URL) });
  const hasMedia = (ns: AboutNode[]): boolean => ns.some((n) => typeof n !== "string" && (n.tag === "img" || n.tag === "hr" || hasMedia(n.children)));
  return !aboutText(nodes).trim() && !hasMedia(nodes);
}
