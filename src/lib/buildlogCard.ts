import { SITE_HOST } from "./constants";
import type { BuildLogEntry, FeedbackData } from "./types";

/* Build log card: the latest few ships, feedback cards and check-ins as an SVG for READMEs and sites. */

export const LOG_CARD_ROWS = 5;
const W = 480;
const ROW = 46;

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
function clip(s: string, n: number) {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > n ? one.slice(0, n - 1).trimEnd() + "…" : one;
}
function text(e: BuildLogEntry) {
  if (e.kind === "checkin") return e.note;
  if (e.kind === "feedback") {
    const d = (e.message.data ?? {}) as FeedbackData;
    return d.title || d.domain || "Asked for feedback";
  }
  return e.message.body || "Shipped.";
}
const LABEL = { ship: "SHIPPED", feedback: "FEEDBACK", checkin: "WIRING" } as const;

export function buildLogCard(handle: string, pin: string, entries: BuildLogEntry[], theme: "paper" | "pcb") {
  const c =
    theme === "pcb"
      ? { bg: "#121214", fg: "#F2F2F3", line: "#2A2A2E", sig: "#8CC4E0", sub: "#B9B9BF", dim: "#8A8A90" }
      : { bg: "#FFFFFF", fg: "#18181B", line: "#E2E0D8", sig: "#2F6FB0", sub: "#52524E", dim: "#7A7A75" };
  const top = 58;
  const n = Math.max(1, entries.length);
  const H = top + n * ROW + 34;
  const mono = "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace";
  const sans = "Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif";
  const rows = entries
    .map((e, i) => {
      const y = top + i * ROW;
      const pad =
        e.kind === "ship"
          ? `<circle cx="27" cy="${y + 6}" r="5" fill="${c.sig}"/>`
          : e.kind === "feedback"
            ? `<rect x="22.5" y="${y + 1.5}" width="9" height="9" rx="2" fill="${c.bg}" stroke="${c.sig}" stroke-width="2"/>`
            : `<circle cx="27" cy="${y + 6}" r="3.5" fill="${c.bg}" stroke="${c.dim}" stroke-width="1.5"/>`;
      const date = new Date(e.at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
      return `${pad}
<text x="44" y="${y + 10}" font-family="${mono}" font-size="9.5" font-weight="700" letter-spacing="1.3" fill="${e.kind === "ship" ? c.sig : c.sub}">${LABEL[e.kind]}</text>
<text x="${W - 20}" y="${y + 10}" text-anchor="end" font-family="${mono}" font-size="10" fill="${c.dim}">${esc(date)}</text>
<text x="44" y="${y + 28}" font-family="${sans}" font-size="13.5" fill="${c.fg}">${esc(clip(text(e), 58))}</text>`;
    })
    .join("\n");
  const empty = entries.length
    ? ""
    : `<text x="44" y="${top + 10}" font-family="${mono}" font-size="11" fill="${c.dim}">Nothing logged yet.</text>`;
  const label = `${handle}'s build log on Gone Shipping`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="${c.bg}" stroke="${c.line}"/>
<text x="20" y="33" font-family="${sans}" font-size="16" font-weight="700" fill="${c.fg}">${esc(clip(handle, 24))}</text>
<text x="${W - 20}" y="32" text-anchor="end" font-family="${mono}" font-size="11" font-weight="700" fill="${c.sub}">PIN #${esc(pin)}</text>
<line x1="27" y1="${top + 8}" x2="27" y2="${top + (n - 1) * ROW + 4}" stroke="${c.line}" stroke-width="1.5"/>
${rows}${empty}
<text x="20" y="${H - 14}" font-family="${mono}" font-size="10" fill="${c.dim}">${esc(`${SITE_HOST}/u/${handle}`)}</text>
</svg>`;
}

