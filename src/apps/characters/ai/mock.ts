/**
 * Mock AI. Free, deterministic, obviously fake. Used whenever AI_MODE isn't
 * exactly "live", in demo mode, and in tests. Pure: no server-only imports, so
 * demo mode runs it in the browser too.
 *
 * Mock jobs are stateless (serverless functions don't remember anything between
 * requests): the request id carries when the job was queued and whether it's
 * one of the MOCK_FAIL_RATE failures.
 */
import { cleanText } from "../dna";
import { MOCK_MODEL_KEY } from "../models";
import { MIN_NODES, parseStoryPlan, type StoryNode } from "../story";
import type { ImageAdapter, ImageJob, ImageStatus, StoryAdapter, StoryInput } from "./types";
import { PinoutError } from "@/lib/errors";

/** FNV-1a, so the same prompt always draws the same picture. */
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function wrap(text: string, width: number, lines: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of text.split(" ")) {
    if ((cur + " " + w).trim().length > width) {
      out.push(cur.trim());
      cur = w;
      if (out.length === lines) break;
    } else cur += " " + w;
  }
  if (out.length < lines && cur.trim()) out.push(cur.trim());
  if (out.length === lines && text.length > out.join(" ").length) out[lines - 1] = out[lines - 1].replace(/.{0,3}$/, "...");
  return out;
}

/** A small SVG card: name, scene, a MOCK stamp, colors seeded from the prompt. Under 2 KB. */
export function mockSvg(name: string, scene: string, seed = hash(`${name}|${scene}`)): string {
  const hue = seed % 360;
  const bg = `hsl(${hue} 32% 86%)`;
  const ink = `hsl(${hue} 40% 22%)`;
  const accent = `hsl(${(hue + 150) % 360} 45% 48%)`;
  const lines = wrap(cleanText(scene), 30, 4)
    .map((l, i) => `<text x="32" y="${214 + i * 22}" font-size="15">${esc(l)}</text>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512" font-family="ui-monospace,Menlo,monospace" fill="${ink}"><rect width="512" height="512" fill="${bg}"/><circle cx="256" cy="120" r="56" fill="${accent}" opacity=".55"/><rect x="200" y="176" width="112" height="8" rx="4" fill="${accent}" opacity=".55"/><text x="32" y="56" font-size="20" font-weight="700">${esc(cleanText(name).slice(0, 28))}</text>${lines}<g transform="translate(352 440) rotate(-8)"><rect width="128" height="40" rx="6" fill="none" stroke="${ink}" stroke-width="3"/><text x="64" y="27" font-size="20" font-weight="700" text-anchor="middle">MOCK</text></g></svg>`;
}

export type MockOptions = { delayMs?: number; failRate?: number; now?: () => number; random?: () => number };

export function mockImageAdapter(opts: MockOptions = {}): ImageAdapter {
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
    async status(requestId: string, job: ImageJob): Promise<ImageStatus> {
      const m = /^mock-(\d+)-([fs])-/.exec(requestId);
      if (!m) return { state: "failed", error: "unknown mock request" };
      if (now() - Number(m[1]) < delay) return { state: "running" };
      if (m[2] === "f") return { state: "failed", error: "mock failure (MOCK_FAIL_RATE)" };
      return { state: "done", mime: "image/svg+xml", bytes: new TextEncoder().encode(mockSvg(job.characterName, job.scene)) };
    },
  };
}

const STOP = new Set(
  "a an and are as at be but by for from has have her his how i in into is it its map me my of on or our out over she so that the their them then they this to up was we what when who will with you your first last next out about after before during plan story arc starting start begins beginning going getting trying".split(
    " ",
  ),
);

/** Words from the pitch worth reusing, in order, no repeats. */
export function pitchWords(pitch: string): string[] {
  const seen = new Set<string>();
  return cleanText(pitch)
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOP.has(w) && !seen.has(w) && seen.add(w));
}

const ARC: { title: string; beat: string; wardrobe: string; shots: string[] }[] = [
  { title: "Day One", beat: "{name} shows up for the start of {topic}, nervous and trying not to look it.", wardrobe: "Their best first-impression outfit, a little too new.", shots: ["Wide shot arriving at the entrance with a bag over one shoulder, morning light.", "Close-up checking a phone for directions, crowd blurred behind.", "Medium shot pausing at a doorway, taking a breath."] },
  { title: "Finding the Rhythm", beat: "The routine of {topic} starts to click, one small win at a time.", wardrobe: "Comfortable everyday layers.", shots: ["Over-the-shoulder shot at a cluttered desk, warm lamp light.", "Candid laugh with someone just out of frame, golden hour.", "Top-down shot of hands at work on {thing}."] },
  { title: "The Setback", beat: "Something about {thing} goes wrong and {name} has to decide whether to push on.", wardrobe: "Rumpled version of yesterday's clothes.", shots: ["Low-light shot sitting alone on steps, city lights behind.", "Tight close-up, eyes down, rain on the window.", "Wide empty room, {name} small in the frame."] },
  { title: "Late Night", beat: "{name} puts in the hours nobody sees, working on {thing}.", wardrobe: "Hoodie and sweatpants, sleeves pushed up.", shots: ["Single desk lamp in a dark room, focused profile.", "Coffee cup and notes in the foreground, {name} soft-focus behind.", "Clock on the wall reading 2 a.m., {name} still going."] },
  { title: "The Big Moment", beat: "Everything about {topic} comes down to this.", wardrobe: "The outfit they planned weeks ago.", shots: ["Backstage-style shot, waiting in the wings, dramatic side light.", "Medium shot mid-action, sharp focus, background crowd blurred.", "Wide shot of the room from behind {name}, every face turned their way."] },
  { title: "Looking Back", beat: "{name} takes stock of how far {topic} has brought them.", wardrobe: "Relaxed and finally comfortable.", shots: ["Walking away down a path at sunset, shot from behind.", "Quiet portrait by a window, soft smile.", "Group photo energy: {name} in the middle, friends half out of frame."] },
];

export function mockStoryAdapter(): StoryAdapter {
  return {
    provider: "mock",
    modelKey: MOCK_MODEL_KEY,
    async plan({ name, pitch, maxNodes }: StoryInput) {
      const nameWords = new Set(pitchWords(name));
      const words = pitchWords(pitch).filter((w) => !nameWords.has(w));
      const topic = words.slice(0, 3).join(" ") || "something new";
      const thing = words[1] ?? words[0] ?? "the work";
      const who = cleanText(name).slice(0, 40) || "They";
      const fill = (s: string) => s.replaceAll("{name}", who).replaceAll("{topic}", topic).replaceAll("{thing}", thing);
      const nodes: StoryNode[] = ARC.slice(0, Math.max(3, Math.min(maxNodes, ARC.length))).map((n) => ({
        title: n.title,
        beat: fill(n.beat),
        wardrobe: n.wardrobe,
        prompts: n.shots.map(fill),
      }));
      const parsed = parseStoryPlan({ title: words.length ? `${who}: ${words.slice(0, 2).join(" ")}` : `${who}'s story`, nodes }, Math.max(maxNodes, MIN_NODES));
      if (!parsed.ok) throw new PinoutError("bad_timeline");
      return parsed.plan;
    },
  };
}
