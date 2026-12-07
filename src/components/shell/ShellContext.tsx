"use client";

import { createContext, useContext } from "react";
import type { Profile } from "@/lib/types";

export interface ShellCtx {
  me: Profile;
  setMe: (p: Profile) => void;
  /** Unread "Tagged you" count, published by ChatApp so the rail can show it from any tool. */
  unreadTags: number;
  setUnreadTags: (n: number) => void;
  /** Header slots the active workspace can portal its own buttons into (mobile drawer toggles). */
  headerStart: HTMLElement | null;
  headerEnd: HTMLElement | null;
  /** "chat", "prompts", "arcade", "wallet" or an app id. */
  tool: string | null;
}

export const ShellContext = createContext<ShellCtx | null>(null);

export function useShell() {
  const ctx = useContext(ShellContext);
  if (!ctx) throw new Error("useShell outside the shell");
  return ctx;
}

/** True when a page is rendering inside the signed-in shell (so it skips its own top bar). */
export const InShellContext = createContext(false);
export const useInShell = () => useContext(InShellContext);

/** Which shell tool a path belongs to. */
export function toolFor(pathname: string): string | null {
  if (pathname === "/chat" || pathname.startsWith("/chat/")) return "chat";
  if (pathname === "/prompts" || pathname.startsWith("/prompts/")) return "prompts";
  if (pathname === "/wallet" || pathname.startsWith("/wallet/")) return "wallet";
  if (pathname === "/apps" || pathname === "/apps/") return "arcade";
  const m = pathname.match(/^\/apps\/([^/]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}
