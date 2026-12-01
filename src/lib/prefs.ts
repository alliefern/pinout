"use client";

import { useCallback, useEffect, useState } from "react";
import { setSoundEnabled } from "./sound";

function read(key: string, fallback: string) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

export type BoardTheme = "paper" | "pcb";

export function useTheme() {
  const [theme, setThemeState] = useState<BoardTheme>("paper");
  useEffect(() => {
    setThemeState(document.documentElement.dataset.theme === "pcb" ? "pcb" : "paper");
  }, []);
  const setTheme = useCallback((t: BoardTheme) => {
    setThemeState(t);
    write("pinout-theme", t);
    document.documentElement.dataset.theme = t;
  }, []);
  return [theme, setTheme] as const;
}

export function useSound() {
  const [on, setOn] = useState(false); // muted by default
  useEffect(() => {
    const v = read("pinout-sound", "off") === "on";
    setOn(v);
    setSoundEnabled(v);
  }, []);
  const set = useCallback((v: boolean) => {
    setOn(v);
    write("pinout-sound", v ? "on" : "off");
    setSoundEnabled(v);
  }, []);
  return [on, set] as const;
}

/** Inline script that applies the saved theme before first paint. */
// Saved choice wins; with no saved choice, follow the device's dark mode.
export const THEME_BOOT = `try{var t=localStorage.getItem('pinout-theme');if(t==='pcb'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.dataset.theme='pcb'}catch(e){}`;
