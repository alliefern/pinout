import type { ReactNode } from "react";

/*
  Room icons. Every shape uses pathLength={1} so the CSS "draw-on" hover
  animation (stroke-dashoffset 1 -> 0) runs at the same pace on every icon.
*/

function Svg({ children, size = 17 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      className="room-icon"
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const P = (d: string) => <path d={d} pathLength={1} />;

const ICONS: Record<string, ReactNode> = {
  // #lobby: a plug, because you plug in here first
  lobby: (
    <>
      {P("M5.5 1.75v3M10.5 1.75v3")}
      {P("M3.75 4.75h8.5v2.5a4.25 4.25 0 0 1-8.5 0v-2.5Z")}
      {P("M8 11.5v2.75")}
    </>
  ),
  // #vibe-coding: </>
  "vibe-coding": (
    <>
      {P("M5 4.25 1.75 8 5 11.75")}
      {P("M11 4.25 14.25 8 11 11.75")}
      {P("M9.25 3 6.75 13")}
    </>
  ),
  // #image-and-video: frame with a play button
  "image-and-video": (
    <>
      <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" pathLength={1} />
      {P("M6.5 5.75v4.5L10.25 8 6.5 5.75Z")}
    </>
  ),
  // #agents-and-auto: little bot
  "agents-and-auto": (
    <>
      <rect x="2.75" y="4.75" width="10.5" height="8.5" rx="2.25" pathLength={1} />
      {P("M8 4.75V2.25")}
      <circle cx="8" cy="1.75" r=".5" pathLength={1} />
      {P("M5.75 8.5v.5M10.25 8.5v.5M6.5 11h3")}
    </>
  ),
  // #ship-it: rocket
  "ship-it": (
    <>
      {P("M8 1.5c2.25 1.5 3.25 3.9 3.25 6.75v2.5h-6.5v-2.5C4.75 5.4 5.75 3 8 1.5Z")}
      <circle cx="8" cy="6.5" r="1.25" pathLength={1} />
      {P("M4.75 9.25 2.75 11.5v1.75l2-1M11.25 9.25l2 2.25v1.75l-2-1")}
      {P("M7 13.25 8 14.75l1-1.5")}
    </>
  ),
  // #rubber-duck: a duck, obviously
  "rubber-duck": (
    <>
      {P("M6.25 3.25a2.5 2.5 0 0 1 4.6 1.3c0 .7-.25 1.3-.7 1.75h2.6c.55 0 .85.45.75 1-.5 3.2-2.6 5.45-6.25 5.45-2.6 0-4.5-1.6-4.5-4 0-1.6 1-2.75 2.5-3.1")}
      {P("M10.85 4.5h2")}
      <circle cx="8.6" cy="4.1" r=".4" pathLength={1} />
    </>
  ),
  // #lounge: coffee mug with steam
  lounge: (
    <>
      {P("M2.75 6.25h8.5v4.5a3 3 0 0 1-3 3h-2.5a3 3 0 0 1-3-3v-4.5Z")}
      {P("M11.25 7.25h.75a1.75 1.75 0 0 1 0 3.5h-.75")}
      {P("M5.5 1.75c-.6.75-.6 1.5 0 2.25M8.25 1.75c-.6.75-.6 1.5 0 2.25")}
    </>
  ),
};

// rooms added later (from the Vote Box) fall back to a solder pad
const FALLBACK = (
  <>
    <circle cx="8" cy="8" r="5.25" pathLength={1} />
    <circle cx="8" cy="8" r="2" pathLength={1} />
  </>
);

export function RoomIcon({ slug, size }: { slug: string; size?: number }) {
  return <Svg size={size}>{ICONS[slug] ?? FALLBACK}</Svg>;
}
