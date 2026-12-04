"use client";

import { useEffect, useState } from "react";
import { CloseIcon } from "./Icons";

/**
 * Shown once to people who arrive through an old pinoutchat.com link. The
 * old-domain redirect (middleware.ts) tags them with ?from=pinout; we read
 * it, show the notice, and tidy the address bar.
 */
export function RebrandNotice() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("from") !== "pinout") return;
    setShow(true);
    url.searchParams.delete("from");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }, []);
  if (!show) return null;
  return (
    <div className="rebrand-notice" role="status">
      <span className="mono rebrand-tag">FORMERLY PINOUT</span>
      <span>Same room, new name. Your pin came with you.</span>
      <button type="button" className="icon-btn h-6 w-6 flex-none" onClick={() => setShow(false)} aria-label="Dismiss">
        <CloseIcon size={12} />
      </button>
    </div>
  );
}
