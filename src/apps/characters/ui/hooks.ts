"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { toPinoutError } from "@/lib/errors";
import { studio, STUDIO_EVENT, type Character, type GenerateRequest, type Generation, type StudioEntitlements } from "../data";

export const BASE = "/apps/characters";

/** Studio links keep the selected character in ?c= so a refresh lands in the same place. */
export type StudioTab = "" | "references" | "gallery" | "chat";

export function studioHref(tab: StudioTab, characterId?: string | null, extra: Record<string, string> = {}) {
  const q = new URLSearchParams({ ...(characterId ? { c: characterId } : {}), ...extra }).toString();
  return `${BASE}${tab ? `/${tab}` : ""}${q ? `?${q}` : ""}`;
}

export function useStudioParams() {
  const sp = useSearchParams();
  const path = usePathname();
  const tab: StudioTab = path.endsWith("/references") ? "references" : path.endsWith("/gallery") ? "gallery" : path.endsWith("/chat") ? "chat" : "";
  return {
    tab,
    characterId: sp.get("c"),
    creating: sp.get("new") === "1",
    prompt: sp.get("prompt"),
    libraryPromptId: sp.get("lib"),
  };
}

/** Re-runs `load` whenever studio data changes anywhere in the tab. */
export function useStudioData<T>(load: () => Promise<T>, deps: unknown[]): { data: T | null; error: string | null; reload: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    let live = true;
    load()
      .then((d) => live && (setData(d), setError(null)))
      .catch((e) => live && setError(toPinoutError(e).message));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  useEffect(() => {
    window.addEventListener(STUDIO_EVENT, reload);
    return () => window.removeEventListener(STUDIO_EVENT, reload);
  }, [reload]);
  return { data, error, reload };
}

export function useCharacters() {
  return useStudioData<Character[]>(() => studio.listCharacters(), []);
}
export function useEntitlements() {
  return useStudioData<StudioEntitlements>(() => studio.entitlements(), []);
}

const OPEN = new Set(["queued", "running"]);

/**
 * A character's generations, plus generate(): queue, then poll every 1.5s until
 * done. Polling stops when the component unmounts; the sweeper finishes
 * anything left behind.
 */
export function useGenerations(characterId: string | null) {
  const { data, error, reload } = useStudioData<Generation[]>(() => (characterId ? studio.listGenerations(characterId) : Promise.resolve([])), [characterId]);
  const [pending, setPending] = useState<Generation[]>([]);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const follow = useCallback(
    async (g: Generation): Promise<Generation> => {
      let cur = g;
      for (let i = 0; OPEN.has(cur.status) && i < 400 && alive.current; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        cur = await studio.poll(cur.id);
        setPending((list) => list.map((x) => (x.id === cur.id ? cur : x)));
      }
      setPending((list) => list.filter((x) => x.id !== cur.id));
      reload();
      return cur;
    },
    [reload],
  );

  // resume jobs that were already running when the page loaded
  const resumed = useRef(new Set<string>());
  useEffect(() => {
    for (const g of data ?? []) {
      if (OPEN.has(g.status) && !resumed.current.has(g.id)) {
        resumed.current.add(g.id);
        setPending((list) => (list.some((x) => x.id === g.id) ? list : [...list, g]));
        void follow(g);
      }
    }
  }, [data, follow]);

  const generate = useCallback(
    async (req: GenerateRequest) => {
      const g = await studio.generate(req);
      if (!OPEN.has(g.status)) {
        reload();
        return g;
      }
      resumed.current.add(g.id);
      setPending((list) => [g, ...list]);
      return follow(g);
    },
    [follow, reload],
  );

  const list = [...pending, ...(data ?? []).filter((g) => !pending.some((p) => p.id === g.id))];
  return { generations: list, error, generate, reload };
}
