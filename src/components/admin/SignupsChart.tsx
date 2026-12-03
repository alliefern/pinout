"use client";

import { useMemo, useRef, useState } from "react";
import { Segmented } from "../ui";

type Range = "7" | "30" | "90";

const DAY = 86_400_000;

/** Local calendar day, e.g. "2026-12-03". */
function dayKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function niceMax(n: number) {
  if (n <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(n));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => n <= s * 4) ?? pow * 10;
  return step * 4;
}

/**
 * Signups per day: one bar per calendar day (your local time), one color,
 * hover a bar for its number. Empty days are real zeros, not gaps.
 */
export function SignupsChart({ times }: { times: string[] }) {
  const [range, setRange] = useState<Range>("30");
  const [hover, setHover] = useState<number | null>(null);
  const wrap = useRef<HTMLDivElement>(null);

  const days = useMemo(() => {
    const counts = new Map<string, number>();
    times.forEach((t) => {
      const k = dayKey(new Date(t));
      counts.set(k, (counts.get(k) ?? 0) + 1);
    });
    const n = Number(range);
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    return Array.from({ length: n }, (_, i) => {
      const d = new Date(today.getTime() - (n - 1 - i) * DAY);
      return { date: d, key: dayKey(d), count: counts.get(dayKey(d)) ?? 0 };
    });
  }, [times, range]);

  const total = days.reduce((a, d) => a + d.count, 0);
  const today = days[days.length - 1]?.count ?? 0;
  const max = niceMax(Math.max(1, ...days.map((d) => d.count)));

  // geometry (viewBox units; the SVG scales to the card width)
  const W = 720;
  const H = 220;
  const pad = { l: 34, r: 8, t: 10, b: 26 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const slot = plotW / days.length;
  const barW = Math.min(18, Math.max(2, slot - 2)); // ~24px on screen at full card width, 2px surface gap between bars
  const y = (v: number) => pad.t + plotH - (v / max) * plotH;
  const ticks = [0, max / 2, max];
  const fmt = (d: Date, long = false) => d.toLocaleDateString(undefined, long ? { weekday: "short", month: "short", day: "numeric" } : { month: "short", day: "numeric" });
  const labelEvery = days.length <= 7 ? 1 : days.length <= 30 ? 7 : 15;

  const h = hover !== null ? days[hover] : null;
  const tipLeft = hover !== null ? ((pad.l + slot * hover + slot / 2) / W) * 100 : 0;

  return (
    <section className="panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px]">Signups per day</h2>
          <div className="mt-2 flex items-baseline gap-4">
            <span>
              <span className="display text-[28px] leading-none">{total}</span>
              <span className="ml-1.5 text-[12.5px] text-ink-3">in the last {range} days</span>
            </span>
            <span>
              <span className="display text-[20px] leading-none">{today}</span>
              <span className="ml-1.5 text-[12.5px] text-ink-3">today</span>
            </span>
            <span>
              <span className="display text-[20px] leading-none">{times.length}</span>
              <span className="ml-1.5 text-[12.5px] text-ink-3">all time</span>
            </span>
          </div>
        </div>
        <Segmented<Range>
          value={range}
          onChange={setRange}
          options={[
            { id: "7", label: "7 DAYS" },
            { id: "30", label: "30 DAYS" },
            { id: "90", label: "90 DAYS" },
          ]}
        />
      </div>

      <div ref={wrap} className="signups-chart relative mt-4" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`Signups per day, last ${range} days: ${total} total`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="signups-grid" />
              <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className="signups-axis">
                {Number.isInteger(t) ? t : t.toFixed(1)}
              </text>
            </g>
          ))}
          {days.map((d, i) => {
            const x = pad.l + slot * i + (slot - barW) / 2;
            const top = y(d.count);
            const hgt = pad.t + plotH - top;
            const r = Math.min(4, barW / 2, hgt);
            return (
              <g key={d.key}>
                {d.count > 0 && (
                  // 4px rounded top, square at the baseline
                  <path
                    d={`M${x},${pad.t + plotH} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${pad.t + plotH} Z`}
                    className="signups-bar"
                    data-on={hover === i ? "true" : undefined}
                  />
                )}
                {/* hit target: the whole column, wider than the bar */}
                <rect
                  x={pad.l + slot * i}
                  y={pad.t}
                  width={slot}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  tabIndex={0}
                  aria-label={`${fmt(d.date, true)}: ${d.count} ${d.count === 1 ? "signup" : "signups"}`}
                />
                {(i === days.length - 1 || (i % labelEvery === 0 && days.length - 1 - i >= labelEvery / 2)) && (
                  <text x={pad.l + slot * i + slot / 2} y={H - 8} textAnchor="middle" className="signups-axis">
                    {fmt(d.date)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {h && (
          <div className="signups-tip" style={{ left: `${tipLeft}%` }} role="status">
            <div className="text-[11.5px] text-ink-3">{fmt(h.date, true)}</div>
            <div className="text-[13px] font-semibold">
              {h.count} {h.count === 1 ? "signup" : "signups"}
            </div>
          </div>
        )}
      </div>

      {/* the same numbers as a table, for screen readers */}
      <table className="sr-only">
        <caption>Signups per day, last {range} days</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Signups</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.key}>
              <td>{fmt(d.date, true)}</td>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
