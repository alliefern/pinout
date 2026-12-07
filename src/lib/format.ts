/* ---------------------------------------------------------------------------
   Message formatting: a small, safe slice of Markdown.

     **bold**   *italic*   ~~strike~~   [text](https://link)   `code`
     - bullets   1. numbered   > quote   ``` code blocks ```

   Messages stay plain text in the database. These helpers turn that text into
   tokens the UI renders as React elements (never raw HTML), and apply the
   composer toolbar's edits. Everything here is pure so it's easy to test.
   ------------------------------------------------------------------------- */

import { stripCode } from "./commands";

/* ---------------- inline: bold, italic, strike, links ---------------- */

export type Inline =
  | { t: "text"; text: string }
  | { t: "bold"; children: Inline[] }
  | { t: "italic"; children: Inline[] }
  | { t: "strike"; children: Inline[] }
  | { t: "link"; href: string; children: Inline[] };

// [label](https://...) with no spaces in the URL. Only http(s): no javascript:, data: or mailto: surprises.
const LINK = /\[([^\]\n]{1,200})\]\((https?:\/\/[^\s()<>]{1,2000})\)/y;

/** Where the closing `marker` for an opener at `from` is, or -1. Opening and closing must hug the text: `** no **` stays literal. */
function findClose(s: string, from: number, marker: string): number {
  if (/\s/.test(s[from] ?? " ")) return -1;
  let i = from;
  while ((i = s.indexOf(marker, i + 1)) !== -1) {
    if (s.slice(from, i).includes("\n")) return -1;
    if (/\s/.test(s[i - 1])) continue;
    // a single * mustn't close on half of a ** (and vice versa)
    if (marker === "*" && (s[i + 1] === "*" || s[i - 1] === "*")) continue;
    // ***both***: the bold closes on the last two stars, leaving *both* inside
    if (marker === "**") while (s[i + 2] === "*") i++;
    return i;
  }
  return -1;
}

export function parseInline(s: string, depth = 0): Inline[] {
  const out: Inline[] = [];
  let buf = "";
  const flush = () => {
    if (buf) out.push({ t: "text", text: buf });
    buf = "";
  };
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (depth < 4) {
      if (c === "[") {
        LINK.lastIndex = i;
        const m = LINK.exec(s);
        if (m) {
          flush();
          out.push({ t: "link", href: m[2], children: parseInline(m[1], depth + 1) });
          i += m[0].length;
          continue;
        }
      }
      const pair = s.startsWith("**", i) ? "**" : s.startsWith("~~", i) ? "~~" : null;
      if (pair) {
        const end = findClose(s, i + 2, pair);
        if (end > i + 2) {
          flush();
          const children = parseInline(s.slice(i + 2, end), depth + 1);
          out.push(pair === "**" ? { t: "bold", children } : { t: "strike", children });
          i = end + 2;
          continue;
        }
      }
      // *italic*, but not 2*3*4 or a stray bullet star: the opener can't follow a letter or digit
      if (c === "*" && s[i + 1] !== "*" && !/[\p{L}\p{N}]/u.test(s[i - 1] ?? "")) {
        const end = findClose(s, i + 1, "*");
        if (end > i + 1 && !/[\p{L}\p{N}]/u.test(s[end + 1] ?? "")) {
          flush();
          out.push({ t: "italic", children: parseInline(s.slice(i + 1, end), depth + 1) });
          i = end + 1;
          continue;
        }
      }
    }
    buf += c;
    i++;
  }
  flush();
  return out;
}

/* ---------------- lines: bullets, numbered lists, quotes ---------------- */

export type Line =
  | { t: "para"; text: string }
  | { t: "ul"; items: string[] }
  | { t: "ol"; start: number; items: string[] }
  | { t: "quote"; text: string };

const BULLET = /^\s{0,3}[-*•]\s+(.*)$/;
const NUMBER = /^\s{0,3}(\d{1,3})[.)]\s+(.*)$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;

/** Groups the lines of a text block into paragraphs, lists and quotes. */
export function parseLines(text: string): Line[] {
  const out: Line[] = [];
  for (const raw of text.split("\n")) {
    const prev = out[out.length - 1];
    let m: RegExpMatchArray | null;
    if ((m = raw.match(BULLET))) {
      if (prev?.t === "ul") prev.items.push(m[1]);
      else out.push({ t: "ul", items: [m[1]] });
    } else if ((m = raw.match(NUMBER))) {
      if (prev?.t === "ol") prev.items.push(m[2]);
      else out.push({ t: "ol", start: Number(m[1]), items: [m[2]] });
    } else if ((m = raw.match(QUOTE))) {
      if (prev?.t === "quote") prev.text += "\n" + m[1];
      else out.push({ t: "quote", text: m[1] });
    } else if (prev?.t === "para") {
      prev.text += "\n" + raw;
    } else {
      out.push({ t: "para", text: raw });
    }
  }
  return out;
}

/* ---------------- plain text, for previews and notifications ---------------- */

function flatten(nodes: Inline[]): string {
  return nodes.map((n) => (n.t === "text" ? n.text : flatten(n.children))).join("");
}

/** The message as someone would read it out loud: no code, no ** or [](), no list markers. */
export function plainText(body: string): string {
  return stripCode(body)
    .split("\n")
    .map((l) => l.replace(BULLET, "$1").replace(QUOTE, "$1"))
    .map((l) => flatten(parseInline(l)))
    .join("\n")
    .trim();
}

/* ---------------- composer toolbar edits ---------------- */

/** One edit: replace value[from, to) with `insert`, then select [selStart, selEnd) in the new value. */
export interface Edit {
  from: number;
  to: number;
  insert: string;
  selStart: number;
  selEnd: number;
}

export type Wrap = "bold" | "italic" | "strike" | "code";
const MARK: Record<Wrap, string> = { bold: "**", italic: "*", strike: "~~", code: "`" };

/** Wraps the selection in a marker, or unwraps it if it's already wrapped. No selection: drops in a pair and puts the caret between. */
export function wrapEdit(value: string, start: number, end: number, kind: Wrap): Edit {
  const mk = MARK[kind];
  const n = mk.length;
  // trailing spaces from a double-click stay outside the markers
  let s = start;
  let e = end;
  while (e > s && /\s/.test(value[e - 1])) e--;
  while (s < e && /\s/.test(value[s])) s++;
  const sel = value.slice(s, e);
  // already wrapped, markers just outside the selection
  if (value.slice(s - n, s) === mk && value.slice(e, e + n) === mk && !(kind === "italic" && value[s - n - 1] === "*")) {
    return { from: s - n, to: e + n, insert: sel, selStart: s - n, selEnd: e - n };
  }
  // already wrapped, markers inside the selection
  if (sel.length >= 2 * n && sel.startsWith(mk) && sel.endsWith(mk) && !(kind === "italic" && sel.startsWith("**"))) {
    const inner = sel.slice(n, -n);
    return { from: s, to: e, insert: inner, selStart: s, selEnd: s + inner.length };
  }
  return { from: s, to: e, insert: mk + sel + mk, selStart: s + n, selEnd: e + n };
}

/** Makes a link. Selected text becomes the label; a selected URL becomes the target. The part to type next is left selected. */
export function linkEdit(value: string, start: number, end: number): Edit {
  const sel = value.slice(start, end).trim();
  if (/^https?:\/\/\S+$/i.test(sel)) {
    const insert = `[link](${sel})`;
    return { from: start, to: end, insert, selStart: start + 1, selEnd: start + 5 };
  }
  const label = sel || "link";
  const insert = `[${label}](https://)`;
  const urlAt = start + label.length + 3;
  return { from: start, to: end, insert, selStart: urlAt, selEnd: urlAt + 8 };
}

export type Prefix = "bullet" | "number" | "quote";

/** Turns every line the selection touches into a list item or quote. If they all already are, turns them back. */
export function lineEdit(value: string, start: number, end: number, kind: Prefix): Edit {
  const from = value.lastIndexOf("\n", start - 1) + 1;
  let to = value.indexOf("\n", end > start && value[end - 1] === "\n" ? end - 1 : end);
  if (to === -1) to = value.length;
  const lines = value.slice(from, to).split("\n");
  const re = kind === "bullet" ? BULLET : kind === "number" ? NUMBER : QUOTE;
  const all = lines.every((l) => re.test(l));
  const next = lines.map((l, i) => {
    if (all) return l.replace(re, kind === "number" ? "$2" : "$1");
    // swap one list type for the other rather than stacking "- 1. "
    const bare = l.replace(BULLET, "$1").replace(NUMBER, "$2").replace(QUOTE, "$1");
    return (kind === "bullet" ? "- " : kind === "number" ? `${i + 1}. ` : "> ") + bare;
  });
  const insert = next.join("\n");
  // an empty line becoming "- " leaves the caret ready to type
  const collapsed = start === end && lines.length === 1;
  return {
    from,
    to,
    insert,
    selStart: collapsed ? from + insert.length : from,
    selEnd: from + insert.length,
  };
}

/** Pressing Enter at the end of a list item starts the next one; on an empty item it ends the list. Null when Enter should behave normally. */
export function continueListEdit(value: string, caret: number): Edit | null {
  const from = value.lastIndexOf("\n", caret - 1) + 1;
  const lineEnd = value.indexOf("\n", caret);
  if (value.slice(caret, lineEnd === -1 ? value.length : lineEnd).trim()) return null; // caret mid-line
  const line = value.slice(from, caret);
  let m: RegExpMatchArray | null;
  let marker: string;
  if ((m = line.match(/^(\s{0,3})([-*•])\s+(.*)$/))) marker = `${m[1]}${m[2]} `;
  else if ((m = line.match(/^(\s{0,3})(\d{1,3})([.)])\s+(.*)$/))) marker = `${m[1]}${Number(m[2]) + 1}${m[3]} `;
  else return null;
  const content = m[m.length - 1];
  if (!content.trim()) {
    // empty item: end the list
    return { from, to: caret, insert: "", selStart: from, selEnd: from };
  }
  const insert = "\n" + marker;
  return { from: caret, to: caret, insert, selStart: caret + insert.length, selEnd: caret + insert.length };
}

export function applyEdit(value: string, e: Edit): string {
  return value.slice(0, e.from) + e.insert + value.slice(e.to);
}
