"use client";

import { lazy, type ComponentType, type LazyExoticComponent } from "react";

const cache = new Map<string, LazyExoticComponent<ComponentType>>();

/** One React.lazy per key, so a sidebar or workspace isn't re-created on every render. */
export function lazyFor(key: string, load: () => Promise<{ default: ComponentType }>) {
  let c = cache.get(key);
  if (!c) {
    c = lazy(load);
    cache.set(key, c);
  }
  return c;
}
