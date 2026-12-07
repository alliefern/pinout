import type { ComponentType } from "react";

/** Arcade shelves, in display order. Add one here when a new kind of app shows up. */
export const SHELVES = [
  { id: "people", label: "Characters & people" },
  { id: "make", label: "Make" },
  { id: "launch", label: "Launch" },
  { id: "play", label: "Play" },
] as const;
export type Shelf = (typeof SHELVES)[number]["id"];

/**
 * - live: in the rail and the arcade
 * - beta: same as live, with a BETA tag
 * - soon: a locked tile in the arcade, not in the rail, the route says "soon"
 * - dev:  only on local dev and Vercel previews, never in production
 * - private: admins only, everywhere, at its URL. Never listed: no rail, arcade,
 *   prompt library link, roster label or chat drop. For trying an app for real
 *   (real AI, real database) before anyone else knows it exists.
 */
export type AppStatus = "live" | "beta" | "soon" | "dev" | "private";

type Lazy = () => Promise<{ default: ComponentType }>;

export type AppManifest = {
  /** Stable id. Used in URLs (/apps/<id>), DB rows and ledger entries. Never rename it. */
  id: string;
  /** Display name. The only place the user-facing name lives. */
  name: string;
  /** One plain line. */
  tagline: string;
  shelf: Shelf;
  icon: ComponentType<{ size?: number }>;
  status: AppStatus;
  badge?: "new" | "pro";
  /** pass = needs a paid plan */
  access: "free" | "credits" | "pass";
  /**
   * Action key -> credits, FOR DISPLAY ONLY ("from N credits", button labels).
   * The real price lives in the credit_costs table. The client never sends or decides a price.
   */
  costs: Record<string, number>;
  /** Sub-pages, for tabs and deep links. Paths are relative to /apps/<id>. */
  routes: { path: string; label: string }[];
  /** Contextual sidebar. Single-job apps can leave it out. */
  Sidebar?: Lazy;
  Workspace: Lazy;
};
