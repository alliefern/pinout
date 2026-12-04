import type { CSSProperties } from "react";

/*
  Gone Shipping mark, drawn on a 1460 x 1460 grid traced from the brand artwork.
  Five pads, a GND via on the top trace, 45° jogs on the right rail and a
  TX/RX "V" into pad 3. Colours come from CSS variables so Paper/PCB both work.

  Tiers:
    hero    200px+     full detail: metallic pads, micro-traces, pin labels, wordmark + subhead
    navbar  32-48px    bold pads + main traces + "Gone Shipping"
    icon    48-180px   pads + thick traces on the chamfered board, on a #F7F6F2 square
    favicon 16-32px    five solid dots, 90° traces only
*/

export type LogoVariant = "hero" | "navbar" | "icon" | "favicon";

export const PADS: [number, number][] = [
  [280, 355],
  [1180, 355],
  [730, 730],
  [280, 1130],
  [1180, 1130],
];

export const TRACES = [
  "M280 355H1180",
  "M280 355V1130",
  "M1180 355V605L1255 680V1060L1190 1125",
  "M280 1130H430L730 830V730",
  "M730 730V830L1030 1130H1180",
];

const MICRO_PATHS = [
  "M80 155H530L605 80H1030",
  "M1380 205V505",
  "M505 530V630L555 680",
  "M880 530H1030",
  "M80 655H180L230 705V905",
  "M1405 780V1330H1305",
  "M480 1380H980L1055 1305",
];

const MICRO_DOTS: [number, number][] = [
  [80, 155],
  [1030, 80],
  [730, 130],
  [1380, 55],
  [1380, 205],
  [1380, 505],
  [630, 280],
  [830, 280],
  [505, 530],
  [555, 680],
  [880, 530],
  [1030, 530],
  [80, 655],
  [230, 905],
  [430, 830],
  [1405, 780],
  [1305, 1330],
  [155, 1255],
  [955, 1230],
  [480, 1380],
  [1055, 1305],
  [55, 1405],
];

const LABELS: [string, number, number][] = [
  ["1", 172, 243],
  ["2", 1285, 243],
  ["3", 858, 705],
  ["4", 172, 1293],
  ["5", 1285, 1293],
  ["GND", 730, 278],
  ["TX", 478, 942],
  ["RX", 978, 942],
];

function Pads({ detail, ink = "var(--logo-ink)" }: { detail: "full" | "bold"; ink?: string }) {
  return (
    <g>
      {PADS.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r={93} fill={ink} />
          <circle cx={x} cy={y} r={57} fill="none" stroke="var(--logo-ring1)" strokeWidth={detail === "full" ? 9 : 16} />
          {detail === "full" && <circle cx={x} cy={y} r={30} fill="none" stroke="var(--logo-ring2)" strokeWidth={8} />}
        </g>
      ))}
    </g>
  );
}

function Traces({ width, ink = "var(--logo-ink)" }: { width: number; ink?: string }) {
  return (
    <g fill="none" stroke={ink} strokeWidth={width} strokeLinejoin="miter" strokeMiterlimit={4}>
      {TRACES.map((d) => (
        <path key={d} d={d} />
      ))}
    </g>
  );
}

function Via({ ink = "var(--logo-ink)" }: { ink?: string }) {
  return (
    <g>
      <circle cx={730} cy={355} r={31} fill={ink} />
      <circle cx={730} cy={355} r={14} fill="var(--logo-via)" />
    </g>
  );
}

function Micro({ color = "var(--logo-micro)" }: { color?: string }) {
  return (
    <g>
      <g fill="none" stroke={color} strokeWidth={14} strokeLinejoin="miter">
        {MICRO_PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g fill={color}>
        {MICRO_DOTS.map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={13} />
        ))}
      </g>
    </g>
  );
}

function Labels() {
  return (
    <g
      fill="var(--logo-ink)"
      fontFamily="var(--font-mono), JetBrains Mono, monospace"
      fontSize={50}
      fontWeight={500}
      textAnchor="middle"
      letterSpacing={4}
    >
      {LABELS.map(([t, x, y]) => (
        <text key={t} x={x} y={y}>
          {t}
        </text>
      ))}
    </g>
  );
}

/** Bold pads + traces only, no wordmark. For small embeds like the waitlist chip. */
export function PinoutGlyph({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="170 245 1120 995" width={size} height={(size * 995) / 1120} aria-hidden="true">
      <Traces width={58} />
      <Via />
      <Pads detail="bold" />
    </svg>
  );
}

/** Full-detail mark (used by hero and exported cards). */
export function PinoutMark({ size = 220, className, style }: { size?: number; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 1460 1460" width={size} height={size} className={className} style={style} aria-hidden="true">
      <Micro />
      <Traces width={34} />
      <Via />
      <Pads detail="full" />
      <Labels />
    </svg>
  );
}

/** Board-mounted mark: chamfered PCB with mounting holes. */
export function PinoutBoard({ size = 64, background = true }: { size?: number; background?: boolean }) {
  const board =
    "M66 -30H1332L1490 128V1384Q1490 1480 1394 1480H66Q-30 1480 -30 1384V66Q-30 -30 66 -30Z";
  return (
    <svg viewBox="-230 -230 1920 1920" width={size} height={size} aria-hidden="true">
      {background && <rect x={-230} y={-230} width={1920} height={1920} fill="#F7F6F2" />}
      <path d={board} fill="var(--board)" />
      <Micro color="var(--board-trace)" />
      <circle cx={67} cy={58} r={31} fill="var(--board-hole)" />
      <circle cx={67} cy={1382} r={31} fill="var(--board-hole)" />
      <Traces width={52} />
      <Via />
      <Pads detail="bold" />
    </svg>
  );
}

function Wordmark({ size, sub }: { size: number; sub?: boolean }) {
  return (
    <span className="inline-flex flex-col" style={{ lineHeight: 1 }}>
      <span
        style={{
          fontFamily: "var(--font-display)",
          fontWeight: 800,
          fontSize: size,
          letterSpacing: "-0.045em",
          color: "var(--logo-ink)",
        }}
      >
        Gone Shipping
      </span>
      {sub && (
        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: Math.max(9, size * 0.2),
            letterSpacing: "0.32em",
            marginTop: size * 0.22,
            color: "var(--logo-ink)",
            paddingLeft: size * 0.03,
          }}
        >
          BUILDERS CHAT
        </span>
      )}
    </span>
  );
}

export function PinoutLogo({
  variant = "navbar",
  size,
  layout = "horizontal",
  className,
}: {
  variant?: LogoVariant;
  /** Height in px of the mark. */
  size?: number;
  layout?: "horizontal" | "stacked";
  className?: string;
}) {
  if (variant === "favicon") {
    const s = size ?? 32;
    return (
      <svg viewBox="0 0 32 32" width={s} height={s} className={className} role="img" aria-label="Gone Shipping">
        <g stroke="var(--logo-ink)" strokeWidth={2} fill="none" strokeLinecap="square">
          <path d="M7 7H25M7 7V25M25 7V25M16 16V25M7 25H25" />
        </g>
        <g fill="var(--logo-ink)">
          {[
            [7, 7],
            [25, 7],
            [16, 16],
            [7, 25],
            [25, 25],
          ].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r={4.2} />
          ))}
        </g>
      </svg>
    );
  }

  if (variant === "icon") {
    return (
      <span className={className} role="img" aria-label="Gone Shipping">
        <PinoutBoard size={size ?? 96} />
      </span>
    );
  }

  if (variant === "navbar") {
    const h = size ?? 30;
    return (
      <span className={`inline-flex items-center gap-2 ${className ?? ""}`} role="img" aria-label="Gone Shipping">
        <svg viewBox="170 245 1120 995" height={h} width={(h * 1120) / 995} aria-hidden="true">
          <Traces width={58} />
          <Via />
          <Pads detail="bold" />
        </svg>
        <Wordmark size={h * 0.72} />
      </span>
    );
  }

  // hero
  const h = size ?? 220;
  return (
    <span
      className={`inline-flex ${layout === "stacked" ? "flex-col items-center text-center" : "items-center"} ${className ?? ""}`}
      style={{ gap: layout === "stacked" ? h * 0.12 : h * 0.12 }}
      role="img"
      aria-label="Gone Shipping, builders chat"
    >
      <PinoutMark size={h} />
      <Wordmark size={h * 0.36} sub />
    </span>
  );
}
