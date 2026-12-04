/* @mentions: spotting them in a message, and the "@que" being typed in the composer. */

const HANDLE_CHARS = "A-Za-z0-9_.\\-";

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&");
}

/**
 * Does this message tag @handle? Case doesn't matter. "@ren" doesn't count
 * inside "@renata", an email address, or a URL, but a trailing period
 * ("thanks @ren.") still does.
 */
export function mentionsHandle(body: string | null | undefined, handle: string | null | undefined): boolean {
  if (!body || !handle) return false;
  const re = new RegExp(`(^|[^${HANDLE_CHARS}@/])@${escapeRe(handle)}(?![A-Za-z0-9_\\-]|\\.[A-Za-z0-9_])`, "i");
  return re.test(body);
}

/** Splits text into plain runs and @mention runs. `handle` is what came after the @, trailing dots and dashes trimmed. */
export function splitMentions(text: string): { text: string; handle?: string }[] {
  const out: { text: string; handle?: string }[] = [];
  const re = new RegExp(`(^|[^${HANDLE_CHARS}@/])@([${HANDLE_CHARS}]{2,24})`, "g");
  let last = 0;
  for (const m of text.matchAll(re)) {
    const start = (m.index ?? 0) + m[1].length;
    const handle = m[2].replace(/[.\-]+$/, "");
    if (handle.length < 2) continue;
    if (start > last) out.push({ text: text.slice(last, start) });
    out.push({ text: "@" + handle, handle });
    last = start + 1 + handle.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** The "@que" right before the caret, if the person is in the middle of typing a tag. */
export function activeMention(text: string, caret: number): { query: string; start: number } | null {
  const before = text.slice(0, caret);
  const m = new RegExp(`(^|\\s|\\()@([${HANDLE_CHARS}]{0,24})$`).exec(before);
  if (!m) return null;
  return { query: m[2], start: caret - m[2].length - 1 };
}
