/* ---------------------------------------------------------------------------
   The About box: light HTML, MySpace-style, without the MySpace security.

   People type HTML. We never hand it to the browser as HTML. This file reads it
   into a small tree of allowed pieces, and the renderer (components/profile/
   AboutBox.tsx) turns that tree into React elements, which escape every bit of
   text. So the worst a profile can do is look weird:

     - Allowed tags: formatting, headings, lists, quotes, dividers, centered text,
       old-school <font>, a <marquee> (it stops for reduced motion), links and
       pictures uploaded to Gone Shipping.
     - Allowed attributes: href (http, https, mailto), src (our storage only),
       alt, and a style with color, background, text-align, font family presets
       and font size presets. No classes, ids, positioning, event handlers or
       anything else.
     - Gone completely, contents included: script, style, iframe, object, embed,
       svg, forms and friends. Unknown tags vanish but keep their text.

   Pure functions, no DOM, so the same code runs in tests.
   ------------------------------------------------------------------------- */

export const ABOUT_MAX = 5000;

export type AboutTag =
  | "b"
  | "i"
  | "u"
  | "s"
  | "mark"
  | "small"
  | "sup"
  | "sub"
  | "code"
  | "br"
  | "hr"
  | "p"
  | "h2"
  | "h3"
  | "h4"
  | "ul"
  | "ol"
  | "li"
  | "blockquote"
  | "a"
  | "span"
  | "div"
  | "img"
  | "marquee";

export type AboutFont = "serif" | "mono" | "hand" | "display";
export type AboutSize = "small" | "large" | "xlarge";

export interface AboutStyle {
  color?: string;
  background?: string;
  align?: "left" | "center" | "right";
  font?: AboutFont;
  size?: AboutSize;
}

export interface AboutElement {
  tag: AboutTag;
  href?: string;
  src?: string;
  alt?: string;
  style?: AboutStyle;
  children: AboutNode[];
}

export type AboutNode = string | AboutElement;

/** Tags whose contents are thrown away along with them. */
const DROP = new Set([
  "script", "style", "iframe", "frame", "frameset", "object", "embed", "applet", "svg", "math", "template",
  "noscript", "textarea", "select", "option", "button", "form", "input", "title", "head", "video", "audio",
  "canvas", "dialog", "base", "link", "meta",
]);

/** What each typed tag becomes. Anything not listed is unwrapped (its text stays). */
const MAP: Record<string, AboutTag> = {
  b: "b", strong: "b",
  i: "i", em: "i", cite: "i",
  u: "u", ins: "u",
  s: "s", strike: "s", del: "s",
  mark: "mark", small: "small", sup: "sup", sub: "sub", code: "code", kbd: "code", tt: "code",
  br: "br", hr: "hr",
  p: "p",
  // the page already has an h1 (your name)
  h1: "h2", h2: "h2", h3: "h3", h4: "h4", h5: "h4", h6: "h4",
  ul: "ul", ol: "ol", li: "li",
  blockquote: "blockquote", q: "i",
  a: "a",
  span: "span", font: "span",
  div: "div", center: "div", section: "div", article: "div", header: "div", footer: "div", aside: "div",
  img: "img",
  marquee: "marquee",
};

const VOID = new Set(["br", "hr", "img", "wbr", "area", "col", "source", "track", "param", "input", "meta", "link", "base"]);
const STYLED = new Set<AboutTag>(["span", "div", "p", "h2", "h3", "h4", "li", "blockquote", "mark", "b", "i", "u", "marquee"]);

const MAX_DEPTH = 12;
const MAX_NODES = 1500;

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hearts: "♥", hellip: "…", mdash: "—", ndash: "–",
  copy: "©", reg: "®", trade: "™", larr: "←", rarr: "→", uarr: "↑", darr: "↓", star: "☆", bull: "•", middot: "·",
  laquo: "«", raquo: "»", deg: "°", times: "×",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      // no NULs, surrogates or out-of-range code points
      if (!n || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) return "";
      return String.fromCodePoint(n);
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

// ---------------------------------------------------------------- attributes

const NAMED_COLORS = new Set([
  "black", "white", "red", "orange", "yellow", "green", "blue", "purple", "pink", "hotpink", "deeppink", "gray", "grey",
  "silver", "gold", "navy", "teal", "aqua", "cyan", "lime", "magenta", "fuchsia", "maroon", "olive", "coral", "salmon",
  "violet", "indigo", "turquoise", "crimson", "tomato", "orchid", "plum", "lavender", "chocolate", "tan", "brown",
  "skyblue", "royalblue", "seagreen", "limegreen", "darkgreen", "darkred", "darkblue", "slategray",
]);

export function safeColor(v: string | undefined | null): string | undefined {
  if (!v) return undefined;
  const c = v.trim().toLowerCase();
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/.test(c)) return c;
  if (NAMED_COLORS.has(c)) return c;
  return undefined;
}

function fontFrom(v: string): AboutFont | undefined {
  const f = v.toLowerCase();
  if (/comic|cursive|marker|script|hand/.test(f)) return "hand";
  if (/mono|courier|consol|code/.test(f)) return "mono";
  if (/impact|display|fantasy|black/.test(f)) return "display";
  if (/sans/.test(f)) return undefined;
  if (/serif|times|georgia|garamond|palatino/.test(f)) return "serif";
  return undefined;
}

function sizeFrom(v: string): AboutSize | undefined {
  const s = v.trim().toLowerCase();
  if (/^(x-small|xx-small|small|smaller)$/.test(s)) return "small";
  if (/^(large|larger)$/.test(s)) return "large";
  if (/^(x-large|xx-large|xxx-large)$/.test(s)) return "xlarge";
  const px = s.match(/^(\d{1,3})(?:\.\d+)?px$/);
  if (px) {
    const n = Number(px[1]);
    return n < 14 ? "small" : n < 20 ? undefined : n < 28 ? "large" : "xlarge";
  }
  const em = s.match(/^(\d(?:\.\d+)?)(?:em|rem)$/);
  if (em) {
    const n = Number(em[1]);
    return n < 0.9 ? "small" : n < 1.25 ? undefined : n < 1.75 ? "large" : "xlarge";
  }
  return undefined;
}

/** <font size="1..7"> */
function fontSizeAttr(v: string): AboutSize | undefined {
  const n = Number(v.trim().replace(/^\+/, ""));
  if (!Number.isFinite(n)) return undefined;
  return n <= 2 ? "small" : n <= 3 ? undefined : n <= 5 ? "large" : "xlarge";
}

export function parseStyle(css: string): AboutStyle | undefined {
  const out: AboutStyle = {};
  // anything that smells like a URL, an expression or an escape gets the whole style dropped
  if (/url\s*\(|expression|javascript:|\\|@import|<|>/i.test(css)) return undefined;
  for (const decl of css.split(";")) {
    const i = decl.indexOf(":");
    if (i < 0) continue;
    const prop = decl.slice(0, i).trim().toLowerCase();
    const val = decl.slice(i + 1).replace(/!important/i, "").trim();
    if (prop === "color") out.color = safeColor(val);
    else if (prop === "background" || prop === "background-color") out.background = safeColor(val);
    else if (prop === "text-align") {
      const a = val.toLowerCase();
      if (a === "left" || a === "center" || a === "right") out.align = a;
    } else if (prop === "font-family") out.font = fontFrom(val);
    else if (prop === "font-size") out.size = sizeFrom(val);
  }
  for (const k of Object.keys(out) as (keyof AboutStyle)[]) if (out[k] === undefined) delete out[k];
  return Object.keys(out).length ? out : undefined;
}

export function safeHref(v: string | undefined | null): string | undefined {
  if (!v) return undefined;
  const raw = decodeEntities(v).trim();
  if (raw.length > 500 || /[\u0000-\u001f\u007f\s<>"']/.test(raw)) return undefined;
  if (/^mailto:[^@\s]+@[^@\s]+\.[^@\s]+$/i.test(raw)) return raw;
  try {
    const u = new URL(raw);
    if ((u.protocol === "http:" || u.protocol === "https:") && !u.username && !u.password && u.hostname.includes(".")) return u.toString();
  } catch {}
  return undefined;
}

function attrs(raw: string): Map<string, string> {
  const m = new Map<string, string>();
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let x: RegExpExecArray | null;
  while ((x = re.exec(raw))) {
    const name = x[1].toLowerCase();
    if (!m.has(name)) m.set(name, x[2] ?? x[3] ?? x[4] ?? "");
  }
  return m;
}

// ------------------------------------------------------------------- parsing

export interface ParseOptions {
  /** may this picture be shown? (our own storage only) */
  imageOk: (src: string) => boolean;
}

export function parseAbout(input: string, opts: ParseOptions): AboutNode[] {
  const html = (input ?? "").slice(0, ABOUT_MAX);
  const root: AboutElement = { tag: "div", children: [] };
  // stack of [typed tag name, element it opened (null when unwrapped)]
  const stack: { name: string; el: AboutElement | null }[] = [];
  let count = 0;
  let dropping: string | null = null;
  let dropDepth = 0;

  const current = () => {
    for (let i = stack.length - 1; i >= 0; i--) if (stack[i].el) return stack[i].el!;
    return root;
  };
  const depth = () => stack.reduce((n, s) => n + (s.el ? 1 : 0), 0);
  const inside = (tag: AboutTag) => stack.some((s) => s.el?.tag === tag);
  const pushText = (t: string) => {
    if (!t || count >= MAX_NODES) return;
    const parent = current();
    const last = parent.children[parent.children.length - 1];
    if (typeof last === "string") parent.children[parent.children.length - 1] = last + t;
    else {
      parent.children.push(t);
      count++;
    }
  };

  const tagRe = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^<>]*?)?)\s*(\/?)>|<!--[\s\S]*?(?:-->|$)|<![^>]*>|<\?[^>]*>/g;
  let pos = 0;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(html))) {
    if (m.index > pos && !dropping) pushText(decodeEntities(html.slice(pos, m.index)));
    pos = tagRe.lastIndex;
    if (!m[2]) continue; // comment, doctype, processing instruction
    const closing = m[1] === "/";
    const name = m[2].toLowerCase();

    if (dropping) {
      if (name === dropping) dropDepth += closing ? -1 : 1;
      if (dropDepth <= 0) dropping = null;
      continue;
    }
    if (DROP.has(name)) {
      if (!closing && !VOID.has(name) && m[4] !== "/") {
        dropping = name;
        dropDepth = 1;
      }
      continue;
    }

    if (closing) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].name === name) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    const tag = MAP[name];
    const a = attrs(m[3] ?? "");
    const isVoid = VOID.has(name) || m[4] === "/";

    let el: AboutElement | null = null;
    if (tag && count < MAX_NODES && depth() < MAX_DEPTH) {
      el = { tag, children: [] };
      let style = STYLED.has(tag) || name === "font" ? parseStyle(a.get("style") ?? "") : undefined;
      if (name === "font") {
        const color = safeColor(a.get("color"));
        const font = a.has("face") ? fontFrom(a.get("face")!) : undefined;
        const size = a.has("size") ? fontSizeAttr(a.get("size")!) : undefined;
        style = { ...style, ...(color && { color }), ...(font && { font }), ...(size && { size }) };
      }
      if (name === "center") style = { ...style, align: "center" };
      const align = a.get("align")?.toLowerCase();
      if ((align === "left" || align === "center" || align === "right") && (tag === "p" || tag === "div" || tag === "h2" || tag === "h3" || tag === "h4")) {
        style = { ...style, align };
      }
      if (style && Object.keys(style).length) el.style = style;

      if (tag === "a") {
        const href = safeHref(a.get("href"));
        // a link inside a link, or a link to somewhere we won't send people: keep the words only
        if (!href || inside("a")) el = null;
        else el.href = href;
      } else if (tag === "img") {
        const src = a.get("src")?.trim();
        if (!src || !opts.imageOk(src)) el = null;
        else {
          el.src = src;
          const alt = decodeEntities(a.get("alt") ?? "").slice(0, 200);
          if (alt) el.alt = alt;
        }
      } else if (tag === "marquee" && inside("marquee")) {
        el = null;
      }
    }

    if (el) {
      current().children.push(el);
      count++;
    }
    if (!isVoid) stack.push({ name, el: el && !VOID.has(el.tag) ? el : null });
  }
  if (pos < html.length && !dropping) pushText(decodeEntities(html.slice(pos)));
  return root.children;
}

/** Visible text, for counting and empty checks. */
export function aboutText(nodes: AboutNode[]): string {
  return nodes.map((n) => (typeof n === "string" ? n : n.tag === "img" ? "▣" : aboutText(n.children))).join("");
}

/** Our own public storage, so the About box never loads pictures from anyone else's server. */
export function ourImage(src: string, supabaseUrl: string | undefined): boolean {
  if (!supabaseUrl) return false;
  const base = `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/object/public/avatars/`;
  return src.startsWith(base) && !/[\s"'()<>\\]/.test(src) && !src.slice(base.length).includes("..");
}
