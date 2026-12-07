"use client";

import { useEffect, useState } from "react";
import { studio } from "../data";

/** "MOCK AI": on whenever the images are stand-ins, so nobody mistakes them for the real thing. */
export function MockTag() {
  const [mock, setMock] = useState(studio.mode === "demo");
  useEffect(() => {
    if (studio.mode === "demo") return;
    fetch("/api/apps/characters/mode")
      .then((r) => r.json())
      .then((j: { mode?: string }) => setMock(j.mode !== "live"))
      .catch(() => setMock(true));
  }, []);
  if (!mock) return null;
  return (
    <span className="mock-tag" title="Images are drawn by a stand-in, not a real model. Nothing here costs real AI money.">
      MOCK AI
    </span>
  );
}
