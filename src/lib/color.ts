/** #rrggbb only, so values are always safe to drop into CSS. */
export function isHex(v: string | null | undefined): v is string {
  return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
}

/** Black or white text, whichever reads better on this color. */
export function readableOn(hex: string): "#ffffff" | "#14161a" {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  // contrast with white vs. near-black; pick the bigger one
  return (1.05 / (lum + 0.05) >= (lum + 0.05) / 0.06 ? "#ffffff" : "#14161a");
}
