/* Personal cursors: you pick one in Settings, Style, and only you see it.
   Drawn for this site (public/cursors), 32px, with a white halo so they read on
   light and dark. Touch screens have no cursor, so nothing changes there. */

export const CURSORS = [
  { id: "default", label: "Normal", hot: [0, 0] },
  { id: "retro", label: "Retro", hot: [1, 1] },
  { id: "rocket", label: "Rocket", hot: [6, 6] },
  { id: "wrench", label: "Wrench", hot: [6, 7] },
  { id: "sparkle", label: "Sparkle", hot: [11, 11] },
  { id: "heart", label: "Heart", hot: [9, 9] },
  { id: "bolt", label: "Bolt", hot: [9, 4] },
  { id: "plane", label: "Paper plane", hot: [6, 6] },
] as const;

export type CursorId = (typeof CURSORS)[number]["id"];

const KEY = "goneshipping-cursor";

export function isCursor(id: unknown): id is CursorId {
  return typeof id === "string" && CURSORS.some((c) => c.id === id);
}

export function cursorCss(id: CursorId) {
  const c = CURSORS.find((x) => x.id === id)!;
  return id === "default" ? "auto" : `url("/cursors/${id}.svg") ${c.hot[0]} ${c.hot[1]}, auto`;
}

/** Put it on this device now and remember it for the next page load. */
export function applyCursor(id: string | null | undefined) {
  if (typeof document === "undefined") return;
  const v = isCursor(id) && id !== "default" ? id : null;
  if (v) document.documentElement.dataset.cursor = v;
  else delete document.documentElement.dataset.cursor;
  try {
    if (v) localStorage.setItem(KEY, v);
    else localStorage.removeItem(KEY);
  } catch {}
}
