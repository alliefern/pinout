/**
 * Mock AI: free, deterministic, obviously fake. Used whenever AI_MODE isn't
 * exactly "live", in demo mode and in tests. No secrets and no server-only
 * imports, so demo mode runs it in the browser too.
 *
 * Mock image jobs are stateless (serverless functions remember nothing between
 * requests): the request id carries when the job was queued and whether it's one
 * of the MOCK_FAIL_RATE failures.
 */
import type { ImageProvider, ImageRequest, ImageStatus, StructuredProvider, StructuredRequest } from "./types";

/** The model key mock work is logged under, so /stats can tell it apart. */
export const MOCK_MODEL_KEY = "mock";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** FNV-1a, so the same input always draws the same picture. */
export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Wrap text onto lines of about `width` characters, at most `max` lines. */
function wrap(text: string, width: number, max: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > width) {
      if (line) lines.push(line);
      line = w;
    } else line = (line + " " + w).trim();
    if (lines.length >= max) break;
  }
  if (line && lines.length < max) lines.push(line);
  return lines;
}

/**
 * A small deterministic SVG standing in for a generated image: the title, the
 * prompt, a MOCK mark and colors seeded from the input. Same input, same picture.
 */
export function mockImageSvg({ title, prompt, size = 512 }: { title: string; prompt: string; size?: number }) {
  const h = hash(`${title}|${prompt}`);
  const hue = h % 360;
  const bg = `hsl(${hue} 22% 16%)`;
  const ink = `hsl(${hue} 30% 92%)`;
  const accent = `hsl(${(hue + 40) % 360} 55% 62%)`;
  const lines = wrap(prompt, 34, 6);
  const text = lines
    .map((l, i) => `<text x="40" y="${250 + i * 26}" font-family="monospace" font-size="17" fill="${ink}" opacity=".82">${esc(l)}</text>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
<rect width="512" height="512" fill="${bg}"/>
<path d="M0 128h512M0 384h512M128 0v512M384 0v512" stroke="${ink}" stroke-opacity=".07"/>
<circle cx="452" cy="60" r="7" fill="${accent}"/>
<text x="40" y="70" font-family="monospace" font-size="14" letter-spacing="3" fill="${accent}">MOCK</text>
<text x="40" y="190" font-family="sans-serif" font-weight="700" font-size="34" fill="${ink}">${esc(title.slice(0, 22))}</text>
${text}
<text x="40" y="472" font-family="monospace" font-size="12" fill="${ink}" opacity=".5">not a real render · ${h.toString(16)}</text>
</svg>`;
}

export const svgDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export type MockImageOptions = { delayMs?: number; failRate?: number; now?: () => number; random?: () => number };

export function mockImageProvider(opts: MockImageOptions = {}): ImageProvider {
  const delay = Math.max(0, opts.delayMs ?? 2500);
  const failRate = Math.min(1, Math.max(0, opts.failRate ?? 0));
  const now = opts.now ?? Date.now;
  const random = opts.random ?? Math.random;
  return {
    provider: "mock",
    modelKey: MOCK_MODEL_KEY,
    async submit() {
      const fail = failRate > 0 && random() < failRate;
      return `mock-${now()}-${fail ? "f" : "s"}-${Math.floor(random() * 1e9).toString(36)}`;
    },
    async status(requestId: string, req: ImageRequest): Promise<ImageStatus> {
      const m = /^mock-(\d+)-([fs])-/.exec(requestId);
      if (!m) return { state: "failed", error: "unknown mock request" };
      if (now() - Number(m[1]) < delay) return { state: "running" };
      if (m[2] === "f") return { state: "failed", error: "mock failure (MOCK_FAIL_RATE)" };
      return { state: "done", mime: "image/svg+xml", bytes: new TextEncoder().encode(mockImageSvg({ title: req.mockTitle, prompt: req.mockCaption })) };
    },
  };
}

/** Returns the request's own fixture, through the same validator a real reply gets. */
export function mockStructuredProvider(): StructuredProvider {
  return {
    provider: "mock",
    modelKey: MOCK_MODEL_KEY,
    async generateStructured<T>(req: StructuredRequest<T>) {
      return req.validate(req.fixture());
    },
  };
}
