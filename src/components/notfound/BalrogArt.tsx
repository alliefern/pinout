"use client";

import { useEffect, useState } from "react";

/**
 * Drop the finished pixel art at /public/404-balrog.png (or .gif) and it
 * shows up here. Until then a small pixel stand-in rises out of the fire.
 */
const ART = "/404-balrog.png";

// k body, e eyes, r mouth glow
const HEAD = [
  "k......................k",
  "kk....................kk",
  ".kk..................kk.",
  "..kk.......kk.......kk..",
  "...kkk...kkkkkk...kkk...",
  "....kkkkkkkkkkkkkkkk....",
  ".....kkkkkkkkkkkkkk.....",
  ".....kkeekkkkkkeekk.....",
  ".....kkkkkkkkkkkkkk.....",
  "......kkkkrrrrkkkk......",
  "...kkkkkkkkkkkkkkkkkk...",
  ".kkkkkkkkkkkkkkkkkkkkkk.",
  "kkkkkkkkkkkkkkkkkkkkkkkk",
];
const COLORS: Record<string, string> = { k: "#120c0b", e: "#ffd34d", r: "#ff6a2a" };

// flame heights per column, three frames that flicker
const FLAMES = [
  [3, 5, 4, 7, 6, 9, 7, 10, 8, 11, 9, 12, 12, 9, 11, 8, 10, 7, 9, 6, 7, 4, 5, 3],
  [4, 6, 5, 6, 8, 7, 9, 8, 11, 9, 12, 10, 10, 12, 9, 11, 8, 9, 7, 8, 6, 5, 6, 4],
  [2, 4, 6, 5, 7, 8, 6, 9, 10, 8, 11, 13, 11, 10, 8, 10, 9, 6, 8, 7, 5, 6, 4, 2],
];
const W = 24;
const H = 24;

function Flames({ frame }: { frame: number }) {
  return (
    <g className={`balrog-flame balrog-flame-${frame}`}>
      {FLAMES[frame].map((h, x) =>
        Array.from({ length: h }, (_, i) => {
          const y = H - 1 - i;
          const t = i / h;
          const fill = t > 0.8 ? "#ffe08a" : t > 0.5 ? "#ffb02e" : t > 0.25 ? "#ff6a2a" : "#c2271b";
          return <rect key={`${x}-${i}`} x={x} y={y} width={1} height={1} fill={fill} />;
        }),
      )}
    </g>
  );
}

function PixelStandIn() {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="balrog-svg" shapeRendering="crispEdges" role="img" aria-label="A shadow with burning eyes rising out of pixel fire">
      <g className="balrog-rise">
        {HEAD.flatMap((row, y) =>
          [...row].map((c, x) => (c === "." ? null : <rect key={`${x}-${y}`} x={x} y={y + 4} width={1} height={1} fill={COLORS[c]} className={c === "e" ? "balrog-eye" : undefined} />)),
        )}
      </g>
      <Flames frame={0} />
      <Flames frame={1} />
      <Flames frame={2} />
    </svg>
  );
}

export function BalrogArt() {
  // probe after mount: an <img> that fails before hydration never reports it
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const img = new Image();
    img.onload = () => setReady(true);
    img.src = ART;
  }, []);
  if (!ready) return <PixelStandIn />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={ART} alt="A Balrog rising out of fire and shadow, in pixel art" className="balrog-img" />
  );
}
