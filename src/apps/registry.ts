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

/** Apps anyone can see in the arcade (live, beta, soon, and dev where allowed). */
export function arcadeApps() {
  return APPS.filter((a) => a.status !== "dev" || SHOW_DEV_APPS);
}

/** Apps you can open: shown in the rail. */
export function runnableApps() {
  return arcadeApps().filter((a) => a.status !== "soon");
}

export function getApp(id: string | null | undefined) {
  return id ? arcadeApps().find((a) => a.id === id) ?? null : null;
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
  return TOOL_LABELS[id] ?? APPS.find((a) => a.id === id)?.name ?? null;
}
