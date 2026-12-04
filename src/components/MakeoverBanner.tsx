"use client";

import { useEffect, useRef, useState } from "react";
import { CloseIcon } from "./Icons";

const KEY = "goneshipping-makeover-dismissed";

/**
 * Temporary banner while the rebrand rolls out. Sits at the very top of every
 * page. Its height is published as --banner-h so full-height screens (the chat)
 * shrink to fit instead of scrolling. Dismissal is remembered per browser.
 * Delete this component (and its line in layout.tsx + CSS) once the makeover is done.
 */
export function MakeoverBanner() {
  const [show, setShow] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem(KEY)) return;
    } catch {}
    setShow(true);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const el = ref.current;
    if (!show || !el) {
      root.style.removeProperty("--banner-h");
      return;
    }
    const sync = () => root.style.setProperty("--banner-h", `${el.offsetHeight}px`);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--banner-h");
    };
  }, [show]);

  if (!show) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
    setShow(false);
  };

  return (
    <div ref={ref} className="makeover-banner" role="status">
      <span className="mono makeover-tag">MAKEOVER IN PROGRESS</span>
      <span>Gone Shipping is getting a glow-up. You might spot some brand inconsistencies for a few days while we finish everything up.</span>
      <button type="button" className="makeover-close" onClick={dismiss} aria-label="Dismiss makeover notice">
        <CloseIcon size={12} />
      </button>
    </div>
  );
}
