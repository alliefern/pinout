"use client";

import { createContext, useContext } from "react";
import type { AppManifest } from "@/apps/types";

export interface CurrentApp {
  app: AppManifest;
  /** Path segments after /apps/<id>, e.g. ["gallery"]. */
  rest: string[];
}

export const AppContext = createContext<CurrentApp | null>(null);

export function useCurrentApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useCurrentApp outside an app workspace");
  return ctx;
}
