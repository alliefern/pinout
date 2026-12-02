import type { MessageKind, PollData } from "./types";

export type ParsedInput =
  | { type: "message"; kind: MessageKind; body: string; data?: PollData | { url: string } }
  | { type: "sprint"; minutes: number }
  | { type: "zap" }
  | { type: "note"; body: string }
  | { type: "error"; error: string };

/** Pull quoted strings out of `"Question" "A" "B"` (also accepts curly quotes). */
function quoted(s: string) {
  const out: string[] = [];
  const re = /["“”]([^"“”]+)["“”]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) out.push(m[1].trim());
  return out.filter(Boolean);
}

export function parseInput(raw: string): ParsedInput {
  const text = raw.trim();
  if (!text.startsWith("/")) return { type: "message", kind: "text", body: text };

  const [cmd, ...rest] = text.split(/\s+/);
  const arg = text.slice(cmd.length).trim();

  switch (cmd.toLowerCase()) {
    case "/ship":
      return { type: "message", kind: "ship", body: arg };
    case "/prompt":
      if (!arg) return { type: "error", error: "Add the prompt after /prompt." };
      return { type: "message", kind: "prompt", body: arg };
    case "/poll": {
      const parts = quoted(arg);
      if (parts.length < 3)
        return { type: "error", error: 'Format: /poll "Question" "Option A" "Option B"' };
      const [question, ...options] = parts;
      return {
        type: "message",
        kind: "poll",
        body: question.slice(0, 200),
        data: { question: question.slice(0, 200), options: options.slice(0, 6).map((o) => o.slice(0, 60)) },
      };
    }
    case "/sprint": {
      const n = parseInt(rest[0] || "25", 10);
      if (!Number.isFinite(n) || n < 1 || n > 180)
        return { type: "error", error: "Sprints run 1 to 180 minutes. Try /sprint 25." };
      return { type: "sprint", minutes: n };
    }
    case "/zap":
      return { type: "zap" };
    case "/note":
      if (!arg) return { type: "error", error: "Write the note after /note." };
      return { type: "note", body: arg.slice(0, 2000) };
    case "/feedback": {
      // /feedback https://thing.com what should people look at?
      const url = rest[0] ?? "";
      if (!/^https?:\/\/\S+\.\S+/i.test(url))
        return { type: "error", error: "Format: /feedback https://your-thing.com what should people look at?" };
      const ask = arg.slice(url.length).trim().slice(0, 280);
      return { type: "message", kind: "feedback", body: ask, data: { url } };
    }
    default:
      return { type: "message", kind: "text", body: text };
  }
}

const URL_RE = /https?:\/\/[^\s<>"')]+/gi;

export function extractUrls(text: string) {
  return Array.from(new Set(text.match(URL_RE) || [])).slice(0, 3);
}

/** Split text into plain and link segments for rendering. */
export function linkify(text: string): { text: string; href?: string }[] {
  const out: { text: string; href?: string }[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ text: text.slice(last, i) });
    out.push({ text: m[0], href: m[0] });
    last = i + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** Client-side mirror of the server spam rules, for instant feedback. */
export function preflight(
  body: string,
  recent: { body: string; at: number }[],
): "rate_limit" | "duplicate" | "link_spam" | null {
  const now = Date.now();
  if (recent.some((r) => now - r.at < 1500)) return "rate_limit";
  if (recent.filter((r) => now - r.at < 30_000).length >= 8) return "rate_limit";
  if (body && recent.some((r) => r.body === body && now - r.at < 120_000)) return "duplicate";
  if ((body.match(/https?:\/\//g) || []).length > 3) return "link_spam";
  return null;
}

/* ---------------- code blocks ---------------- */
export type Block = { type: "text"; text: string } | { type: "code"; code: string; lang: string | null };

/** Split a message into text and ```fenced``` code blocks. An unclosed fence runs to the end. */
export function parseBlocks(body: string): Block[] {
  const out: Block[] = [];
  let i = 0;
  while (i < body.length) {
    const start = body.indexOf("```", i);
    if (start < 0) {
      out.push({ type: "text", text: body.slice(i) });
      break;
    }
    if (start > i) out.push({ type: "text", text: body.slice(i, start) });
    const after = start + 3;
    const nl = body.indexOf("\n", after);
    const sameLineClose = body.indexOf("```", after);
    let lang: string | null = null;
    let codeStart = after;
    if (nl !== -1 && (sameLineClose === -1 || nl < sameLineClose)) {
      const info = body.slice(after, nl).trim();
      if (!info) codeStart = nl + 1;
      else if (/^[\w#+.-]{1,20}$/.test(info)) {
        lang = info;
        codeStart = nl + 1;
      }
    }
    const end = body.indexOf("```", codeStart);
    const code = body.slice(codeStart, end < 0 ? body.length : end).replace(/\n$/, "");
    if (code.trim()) out.push({ type: "code", code, lang });
    i = end < 0 ? body.length : end + 3;
    if (body[i] === "\n") i += 1;
  }
  return out.filter((b) => b.type === "code" || b.text.length > 0);
}

/** Message text with code blocks removed (for link cards and reply snippets). */
export function stripCode(body: string) {
  return parseBlocks(body)
    .map((b) => (b.type === "text" ? b.text : " "))
    .join("")
    .trim();
}

/** True while the user is typing inside an unclosed ``` fence. */
export function insideOpenFence(text: string) {
  return (text.match(/```/g) || []).length % 2 === 1;
}
