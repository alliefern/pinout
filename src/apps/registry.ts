import type { AppManifest } from "./types";
import { charactersApp } from "./characters/manifest";
import { helloApp } from "./_template/manifest";
import { roadmapApps } from "./roadmap";

/**
 * Every mini app, in rail order. Adding an app is one folder under src/apps/
 * plus one line here. The shell, rail, arcade and wallet read this list and
 * nothing else, so they never need editing for a new app.
 */
export const APPS: AppManifest[] = [
  charactersApp,
  helloApp,
  ...roadmapApps,
];

/**
 * dev apps show on local dev and Vercel previews only. NEXT_PUBLIC_VERCEL_ENV is
 * exposed by Vercel automatically; NEXT_PUBLIC_SHOW_DEV_APPS forces them on.
 */
export const SHOW_DEV_APPS =
  process.env.NEXT_PUBLIC_SHOW_DEV_APPS === "true" ||
  (process.env.NEXT_PUBLIC_VERCEL_ENV
    ? process.env.NEXT_PUBLIC_VERCEL_ENV !== "production"
    : process.env.NODE_ENV !== "production");

/** Who's looking. Only `is_admin` matters here: it opens private apps. */
export type Viewer = { is_admin?: boolean } | null | undefined;

/** Apps anyone can see in the arcade (live, beta, soon, and dev where allowed). Never private ones. */
export function arcadeApps() {
  return APPS.filter((a) => a.status !== "private" && (a.status !== "dev" || SHOW_DEV_APPS));
}

/** A private app's id, so callers can keep it out of presence and labels. */
export function isPrivateApp(id: string | null | undefined) {
  return Boolean(id && APPS.some((a) => a.id === id && a.status === "private"));
}

/** Apps you can open: shown in the rail. */
export function runnableApps() {
  return arcadeApps().filter((a) => a.status !== "soon");
}

/** The app at /apps/<id>, if this viewer may open it. Private apps open for admins only. */
export function getApp(id: string | null | undefined, viewer?: Viewer) {
  if (!id) return null;
  const listed = arcadeApps().find((a) => a.id === id);
  if (listed) return listed;
  const hidden = APPS.find((a) => a.id === id && a.status === "private");
  return hidden && viewer?.is_admin ? hidden : null;
}

/** Every app this viewer can open, private ones included. */
export function openableApps(viewer?: Viewer) {
  return [...runnableApps(), ...(viewer?.is_admin ? APPS.filter((a) => a.status === "private") : [])];
}

/** The wallet only shows when the viewer can open something that spends credits. */
export function walletVisible(viewer?: Viewer) {
  return openableApps(viewer).some((a) => fromCredits(a) !== null);
}

/** Cheapest action, for the "from N credits" chip. null when the app is free. */
export function fromCredits(app: AppManifest) {
  const values = Object.values(app.costs).filter((n) => n > 0);
  return values.length ? Math.min(...values) : null;
}

/**
 * Tools that aren't apps but still live in the shell. Used for the rail and for
 * the "in ..." label next to someone's name on the roster.
 */
const TOOL_LABELS: Record<string, string> = {
  prompts: "Prompt library",
  arcade: "the Arcade",
  wallet: "Wallet",
};

/** Human label for a presence `app` value, or null if we don't know it. */
export function toolLabel(id: string | null | undefined) {
  if (!id) return null;
  return TOOL_LABELS[id] ?? APPS.find((a) => a.id === id && a.status !== "private")?.name ?? null;
}
