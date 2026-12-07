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
  // #announcements: megaphone
  announcements: (
    <>
      {P("M2.75 6.5v3h2l5 3V3.5l-5 3h-2Z")}
      {P("M4.75 9.5l.9 3.25h1.6l-.75-2.8")}
      {P("M12.25 6.25c.65.45 1 1.05 1 1.75s-.35 1.3-1 1.75")}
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
  // #workbench: wrench
  workbench: (
    <>
      {P("M10.1 2.1a3.25 3.25 0 0 0-3.8 4.35L2.35 10.4a1.6 1.6 0 0 0 2.25 2.25l3.95-3.95a3.25 3.25 0 0 0 4.35-3.8l-2 2-1.9-.35-.35-1.9 2-2Z")}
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
  // #feedback-wanted: speech bubble with notes
  "feedback-wanted": (
    <>
      {P("M2.75 3.75a1.5 1.5 0 0 1 1.5-1.5h7.5a1.5 1.5 0 0 1 1.5 1.5v5.5a1.5 1.5 0 0 1-1.5 1.5H7l-3 2.75v-2.75h-.25a1 1 0 0 1-1-1V3.75Z")}
      {P("M5.5 5h5M5.5 7.25h3")}
    </>
  ),
  // #artwork: paint palette
  artwork: (
    <>
      {P("M8 1.75a6.25 6.25 0 1 0 0 12.5c.95 0 1.4-.6 1.4-1.25 0-.75-.55-1.05-.55-1.75 0-.75.6-1.25 1.4-1.25h1.3a2.7 2.7 0 0 0 2.7-2.7C14.25 4.2 11.45 1.75 8 1.75Z")}
      <circle cx="5" cy="7.25" r=".75" pathLength={1} />
      <circle cx="7.25" cy="4.75" r=".75" pathLength={1} />
      <circle cx="10.5" cy="5.25" r=".75" pathLength={1} />
    </>
  ),
  // #music: two beamed notes
  music: (
    <>
      <circle cx="4.75" cy="12" r="1.75" pathLength={1} />
      <circle cx="11.25" cy="10.5" r="1.75" pathLength={1} />
      {P("M6.5 12V3.75L13 2.25v8.25")}
      {P("M6.5 6.25 13 4.75")}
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
