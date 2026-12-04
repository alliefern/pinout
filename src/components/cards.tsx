/* Fixed-size cards that get rasterized to PNG. Inline styles on purpose: they
   must look identical off-screen, regardless of the surrounding layout. */

import { DARK_ART_THEMES, formatPin, hashString, SITE_HOST, STAMPS } from "@/lib/constants";
import { formatMinutes, getCountry } from "@/lib/time";
import type { Message, Profile, ProfileStats, Reaction } from "@/lib/types";
import { ShipMark, ShipSymbol } from "./GoneShippingLogo";
import { STAMP_ICONS } from "./Icons";

const INK = "#18181B";
const PAPER = "#F7F6F2";
const LINE = "#E2E0D8";
const MONO = "'JetBrains Mono', monospace";
const DISPLAY = "'Plus Jakarta Sans', sans-serif";
const SANS = "'IBM Plex Sans', sans-serif";

function Barcode({ seed, width = 220, height = 34, color = INK }: { seed: string; width?: number; height?: number; color?: string }) {
  let h = hashString(seed);
  const bars: { x: number; w: number }[] = [];
  let x = 0;
  while (x < width) {
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    const w = 1 + (h % 4);
    if ((h >>> 5) % 3 !== 0) bars.push({ x, w });
    x += w + 1 + ((h >>> 9) % 3);
  }
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {bars.map((b, i) => (
        <rect key={i} x={b.x} y={0} width={b.w} height={height} fill={color} />
      ))}
    </svg>
  );
}

function FlagImg({ code, h = 18 }: { code: string | null; h?: number }) {
  if (!code) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/flags/${code}.svg`} alt="" style={{ height: h, width: h * 1.5, borderRadius: 2, boxShadow: `0 0 0 1px ${LINE}` }} />;
}

/** "Claim Your Pin" launch pass, 600 x 750 (exports at 2x). */
export function LaunchPassCard({ profile }: { profile: Profile }) {
  return (
    <div
      style={{
        width: 600,
        height: 750,
        background: PAPER,
        padding: 28,
        fontFamily: SANS,
        color: INK,
        // force paper tokens for the logo, whatever the app theme is
        ["--logo-ink" as string]: INK,
        ["--logo-sign" as string]: "#F0481F",
      }}
    >
      <div
        style={{
          height: "100%",
          background: "#FFFFFF",
          border: `1px solid ${LINE}`,
          borderRadius: 18,
          boxShadow: "0 1px 0 rgba(24,24,27,.04), 0 18px 40px -24px rgba(24,24,27,.35)",
          display: "flex",
          flexDirection: "column",
          padding: "34px 36px 28px",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 26, letterSpacing: "-0.045em" }}>Gone Shipping</span>
          <span style={{ fontFamily: MONO, fontSize: 11, letterSpacing: "0.22em" }}>LAUNCH PASS</span>
        </div>

        <div style={{ display: "flex", justifyContent: "center", margin: "26px 0 10px" }}>
          <ShipMark size={220} />
        </div>

        <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 64, letterSpacing: "-0.01em", textAlign: "center", lineHeight: 1 }}>
          {formatPin(profile.pin)}
        </div>
        <div style={{ textAlign: "center", marginTop: 14, fontFamily: DISPLAY, fontWeight: 700, fontSize: 22 }}>
          Plugged into Gone Shipping
        </div>

        <div
          style={{
            marginTop: "auto",
            borderTop: `1px dashed ${LINE}`,
            paddingTop: 18,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontFamily: DISPLAY, fontWeight: 700, fontSize: 19 }}>
              {profile.handle}
              <FlagImg code={profile.country} h={14} />
            </div>
            <div style={{ fontFamily: MONO, fontSize: 11, color: "#8A8983", marginTop: 6 }}>
              {new Date(profile.created_at).toISOString().slice(0, 10)} · {SITE_HOST.toUpperCase()}
            </div>
          </div>
          <Barcode seed={`${profile.handle}-${profile.pin}`} width={150} height={30} />
        </div>
      </div>
    </div>
  );
}

function tallyOf(reactions: Reaction[]) {
  const t: Record<string, number> = {};
  reactions.forEach((r) => (t[r.stamp] = (t[r.stamp] || 0) + 1));
  return t;
}

function StampTally({ reactions, color = INK, size = 15 }: { reactions: Reaction[]; color?: string; size?: number }) {
  const t = tallyOf(reactions);
  const items = STAMPS.filter((s) => t[s.id]);
  if (!items.length) return <span style={{ fontFamily: MONO, fontSize: 12, color: "#8A8983" }}>NO STAMPS YET</span>;
  return (
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
      {items.map((s) => {
        const Icon = STAMP_ICONS[s.id];
        return (
          <span
            key={s.id}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              border: `1px solid ${LINE}`,
              borderRadius: 6,
              padding: "5px 9px",
              fontFamily: MONO,
              fontSize: 12,
              color,
            }}
          >
            <Icon size={size} />
            {t[s.id]}x {s.label}
          </span>
        );
      })}
    </div>
  );
}

/** Exportable /ship proof-of-work card, 1200 x 675. */
export function ShipShareCard({
  message,
  profile,
  reactions,
  title = null,
}: {
  message: Message;
  profile: Profile;
  reactions: Reaction[];
  /** the shipped page's title, from its link preview */
  title?: string | null;
}) {
  const link = message.body.match(/https?:\/\/[^\s]+/)?.[0] ?? null;
  const pitch = message.body.replace(link ?? "", "").trim() || title || "Shipped.";
  const hero = message.attachment?.mime.startsWith("image/") ? message.attachment : null;
  let domain = "";
  try {
    domain = link ? new URL(link).hostname.replace(/^www\./, "") : "";
  } catch {}
  return (
    <div style={{ width: 1200, height: 675, background: PAPER, padding: 40, fontFamily: SANS, color: INK }}>
      <div
        style={{
          height: "100%",
          background: "#FFFFFF",
          border: `1.5px solid ${INK}`,
          borderRadius: 18,
          boxShadow: `8px 8px 0 ${LINE}`,
          padding: "44px 52px",
          display: "flex",
          flexDirection: "column",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: 40,
            right: 48,
            border: "3px solid #2F6FB0",
            outline: "1.5px solid #2F6FB0",
            outlineOffset: 3,
            borderRadius: 4,
            color: "#2F6FB0",
            background: "#FFFFFF",
            zIndex: 1,
            fontFamily: MONO,
            fontWeight: 700,
            fontSize: 26,
            letterSpacing: "0.2em",
            padding: "6px 16px",
            transform: "rotate(-6deg)",
          }}
        >
          SHIPPED
        </div>
        <div style={{ display: "flex", flex: 1, gap: 40, minHeight: 0 }}>
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <div style={{ fontFamily: MONO, fontSize: 14, color: "#8A8983", letterSpacing: "0.08em" }}>
          {new Date(message.created_at).toISOString().slice(0, 10)}
        </div>
        <div
          style={{
            fontFamily: DISPLAY,
            fontWeight: 800,
            fontSize: hero ? (pitch.length > 70 ? 34 : 44) : pitch.length > 70 ? 44 : 56,
            lineHeight: 1.08,
            letterSpacing: "-0.035em",
            marginTop: 22,
            maxWidth: 860,
          }}
        >
          {pitch.length > 140 ? pitch.slice(0, 137) + "..." : pitch}
        </div>
        {link && (
          <div
            style={{
              marginTop: 26,
              display: "inline-flex",
              alignSelf: "flex-start",
              alignItems: "center",
              gap: 10,
              fontFamily: MONO,
              fontSize: 18,
              border: `1px solid ${LINE}`,
              borderLeft: `4px solid ${INK}`,
              borderRadius: 8,
              padding: "10px 16px",
            }}
          >
            {domain}
            <span style={{ color: "#8A8983", fontSize: 14 }}>{link.length > 60 ? link.slice(0, 57) + "..." : link}</span>
          </div>
        )}
        <div style={{ marginTop: "auto", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 24 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: DISPLAY, fontWeight: 700, fontSize: 24 }}>
              {profile.handle}
              <FlagImg code={profile.country} h={16} />
              <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 16, color: "#52524E" }}>{formatPin(profile.pin)}</span>
            </div>
            <div style={{ marginTop: 14 }}>
              <StampTally reactions={reactions} />
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <ShipSymbol size={40} color="#F0481F" />
            <span style={{ fontFamily: MONO, fontSize: 13, letterSpacing: "0.18em" }}>{SITE_HOST.toUpperCase()}</span>
          </div>
        </div>
        </div>
        {hero && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={hero.url}
            alt=""
            crossOrigin="anonymous"
            style={{ width: 500, height: "100%", objectFit: "cover", borderRadius: 12, border: `1px solid ${LINE}`, flex: "none" }}
          />
        )}
        </div>
      </div>
    </div>
  );
}

/** Thermal-receipt diagnostic sheet. 4:5 = 1080x1350, 16:9 = 1600x900. */
export function StatsReceiptCard({
  profile,
  stats,
  range,
  ratio,
}: {
  profile: Profile;
  stats: ProfileStats;
  range: "month" | "all";
  ratio: "4:5" | "16:9";
}) {
  const W = ratio === "4:5" ? 1080 : 1600;
  const H = ratio === "4:5" ? 1350 : 900;
  const rows: [string, string][] = [
    ["SHIPS LOGGED", String(stats.ships)],
    ["FOCUS TIME", formatMinutes(stats.focus_minutes)],
    ["PROMPTS COPIED", String(stats.prompts_copied)],
    ["TOP STAMP", stats.top_stamp ? `${stats.top_stamp.count}x ${stats.top_stamp.stamp.toUpperCase()}` : "--"],
    ["HOME ROOM", stats.home_room ? `#${stats.home_room}` : "--"],
  ];
  const wide = ratio === "16:9";
  const country = getCountry(profile.country)?.name ?? "";
  return (
    <div
      style={{
        width: W,
        height: H,
        background: DARK_ART_THEMES.has(profile.card_theme) ? "#121214" : PAPER,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: MONO,
      }}
    >
      <div className="pcard" data-theme-card={profile.card_theme} style={{ width: wide ? 1240 : 760, borderRadius: 16 }}>
        <div className="pcard-band" style={{ height: 22 }} />
        <div style={{ padding: wide ? "40px 56px 36px" : "44px 52px 40px", color: "var(--ink)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 30, letterSpacing: "-0.04em" }}>Gone Shipping</span>
            <span style={{ fontSize: 13, letterSpacing: "0.2em", color: "var(--ink-3)" }}>
              DIAGNOSTIC · {range === "month" ? "THIS MONTH" : "ALL TIME"}
            </span>
          </div>
          <div style={{ borderTop: "2px dashed var(--line-strong)", margin: "24px 0" }} />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 20 }}>
            <div>
              <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 44, letterSpacing: "-0.03em", lineHeight: 1 }}>
                {profile.handle}
              </div>
              <div style={{ marginTop: 10, fontSize: 15, color: "var(--ink-3)" }}>
                {country} · {profile.status}
              </div>
            </div>
            <div style={{ fontWeight: 700, fontSize: 30 }}>{formatPin(profile.pin)}</div>
          </div>
          <div style={{ borderTop: "2px dashed var(--line-strong)", margin: "24px 0 8px" }} />
          <div style={wide ? { display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 56 } : undefined}>
            {rows.map(([k, v]) => (
              <div
                key={k}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  padding: wide ? "16px 0" : "20px 0",
                  borderBottom: "1px solid var(--line)",
                  gap: 16,
                }}
              >
                <span style={{ fontSize: 16, letterSpacing: "0.14em", color: "var(--ink-3)" }}>{k}</span>
                <span style={{ fontSize: wide ? 30 : 34, fontWeight: 700, color: "var(--ink)" }}>{v}</span>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 32 }}>
            <Barcode seed={`${profile.handle}-${stats.ships}-${stats.focus_minutes}`} width={260} height={44} color="currentColor" />
            <div style={{ textAlign: "right", fontSize: 13, letterSpacing: "0.2em", color: "var(--ink-3)" }}>
              <div>{new Date().toISOString().slice(0, 10)}</div>
              <div style={{ marginTop: 6, color: "var(--ink)", fontWeight: 700 }}>{SITE_HOST.toUpperCase()}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
