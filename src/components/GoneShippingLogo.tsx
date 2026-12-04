import type { CSSProperties } from "react";
import {
  H_BOX,
  S_BOX,
  SIGN_BOARD,
  SIGN_BOX,
  SIGN_NAIL,
  SIGN_SMALL,
  SIGN_STRING,
  SMALL_BOX,
  WORD,
  WORD_BOX,
  WORD_H,
  WORD_S,
} from "./logoPaths";

/*
  Gone Shipping logo: a "Gone Fishin'"-style hanging sign with a >_ prompt on it.
  Colours come from CSS variables so light and dark themes both work:
    --logo-sign  the sign (Tomato)
    --logo-ink   the wordmark (Ink in light, Cream in dark)

  Tiers:
    hero     stacked or horizontal lockup, big
    navbar   horizontal lockup, size = height
    icon     app-icon tile (Ink square, Tomato sign)
    favicon  small-size cut (no string), 16-32px
*/

export type LogoVariant = "hero" | "navbar" | "icon" | "favicon";

const SIGN_W = 176;
const SIGN_H = 182;
const SMALL_W = 176;
const SMALL_H = 148.68;

/** The hanging sign. `size` is its height in px. `small` uses the string-less cut for tiny sizes. */
export function ShipSymbol({
  size = 40,
  small = false,
  color = "var(--logo-sign)",
  className,
  style,
}: {
  size?: number;
  small?: boolean;
  color?: string;
  className?: string;
  style?: CSSProperties;
}) {
  if (small) {
    return (
      <svg viewBox={SMALL_BOX} height={size} width={(size * SMALL_W) / SMALL_H} className={className} style={style} aria-hidden="true">
        <path fill={color} fillRule="evenodd" d={SIGN_SMALL} />
      </svg>
    );
  }
  return (
    <svg viewBox={SIGN_BOX} height={size} width={(size * SIGN_W) / SIGN_H} className={className} style={style} aria-hidden="true">
      <g fill={color}>
        <path d={SIGN_STRING} />
        <path d={SIGN_NAIL} />
        <path fillRule="evenodd" d={SIGN_BOARD} />
      </g>
    </svg>
  );
}

/** "gone shipping" set in outlines. `height` is the full height (descender included). */
export function ShipWordmark({
  height = 24,
  color = "var(--logo-ink)",
  className,
  style,
}: {
  height?: number;
  color?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const [w, h] = WORD_BOX;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} height={height} width={(height * w) / h} className={className} style={style} aria-hidden="true">
      <path fill={color} d={WORD} />
    </svg>
  );
}

/** Kept for older call sites: the symbol on its own. */
export function ShipGlyph({ size = 40 }: { size?: number }) {
  return <ShipSymbol size={size} />;
}

/** Kept for older call sites (share cards): the symbol at display size. */
export function ShipMark({ size = 220, className, style }: { size?: number; className?: string; style?: CSSProperties }) {
  return <ShipSymbol size={size} className={className} style={style} />;
}

/** App-icon tile: Ink square, Tomato sign. */
export function ShipBadge({ size = 64, background = true }: { size?: number; background?: boolean }) {
  return (
    <svg viewBox="0 0 256 256" width={size} height={size} aria-hidden="true">
      {background && <rect width={256} height={256} rx={58} fill="#17153B" />}
      <svg x={50.6} y={48} width={154.8} height={160} viewBox={SIGN_BOX}>
        <g fill="#F0481F">
          <path d={SIGN_STRING} />
          <path d={SIGN_NAIL} />
          <path fillRule="evenodd" d={SIGN_BOARD} />
        </g>
      </svg>
    </svg>
  );
}

function Lockup({ layout, height, className }: { layout: "horizontal" | "stacked"; height: number; className?: string }) {
  const box = layout === "horizontal" ? H_BOX : S_BOX;
  const [, , bw, bh] = box.split(" ").map(Number);
  return (
    <svg viewBox={box} height={height} width={(height * bw) / bh} className={className} aria-hidden="true">
      <g fill="var(--logo-sign)">
        <path d={SIGN_STRING} />
        <path d={SIGN_NAIL} />
        <path fillRule="evenodd" d={SIGN_BOARD} />
      </g>
      <path fill="var(--logo-ink)" d={layout === "horizontal" ? WORD_H : WORD_S} />
    </svg>
  );
}

export function GoneShippingLogo({
  variant = "navbar",
  size,
  layout = "horizontal",
  className,
}: {
  variant?: LogoVariant;
  /** Height in px. */
  size?: number;
  layout?: "horizontal" | "stacked";
  className?: string;
}) {
  if (variant === "favicon") {
    return (
      <span className={`inline-flex ${className ?? ""}`} role="img" aria-label="Gone Shipping">
        <ShipSymbol size={size ?? 24} small />
      </span>
    );
  }

  if (variant === "icon") {
    return (
      <span className={`inline-flex ${className ?? ""}`} role="img" aria-label="Gone Shipping">
        <ShipBadge size={size ?? 96} />
      </span>
    );
  }

  if (variant === "navbar") {
    return (
      <span className={`inline-flex items-center ${className ?? ""}`} role="img" aria-label="Gone Shipping">
        {/* size keeps its old meaning (roughly the type size x 1.4), so call sites didn't need touching */}
        <Lockup layout="horizontal" height={(size ?? 30) * 1.5} />
      </span>
    );
  }

  // hero
  return (
    <span className={`inline-flex ${className ?? ""}`} role="img" aria-label="Gone Shipping">
      <Lockup layout={layout} height={size ?? 220} />
    </span>
  );
}
