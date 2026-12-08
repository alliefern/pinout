import "server-only";
import { readVideoScan, sniffVideo, type VideoMime, type VideoScan } from "./video";

/* File validation + NSFW scanning for the upload pipeline. */

export type SniffedType =
  | "image/png"
  | "image/jpeg"
  | "image/gif"
  | "image/webp"
  | "application/pdf"
  | "application/json"
  | "text/markdown"
  | VideoMime;

/** Identify a file by its bytes, never by the name or the client's MIME type. */
export function sniff(buf: Uint8Array, name: string): SniffedType | null {
  const b = (i: number) => buf[i];
  const ascii = (start: number, s: string) => [...s].every((c, i) => buf[start + i] === c.charCodeAt(0));
  if (b(0) === 0x89 && ascii(1, "PNG")) return "image/png";
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return "image/jpeg";
  if (ascii(0, "GIF87a") || ascii(0, "GIF89a")) return "image/gif";
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) return "image/webp";
  if (ascii(0, "%PDF-")) return "application/pdf";
  const video = sniffVideo(buf);
  if (video) return video;

  // text formats: must be valid UTF-8 with no NUL bytes
  if (buf.includes(0)) return null;
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return null;
  }
  const lower = name.toLowerCase();
  if (lower.endsWith(".json")) {
    try {
      JSON.parse(text);
      return "application/json";
    } catch {
      return null;
    }
  }
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "text/markdown";
  return null;
}

export interface ScanResult {
  blocked: boolean;
  provider: string;
  scores?: Record<string, number>;
}

/**
 * NSFW_PROVIDER=mock (default): blocks images whose filename contains "nsfw",
 *   or every image when NSFW_MOCK_BLOCK_ALL=true. Lets you test the flow locally.
 * NSFW_PROVIDER=sightengine: real scan via Sightengine's nudity-2.1 model.
 *   Needs SIGHTENGINE_USER and SIGHTENGINE_SECRET.
 */
export async function scanImage(buf: Uint8Array, name: string, mime: string): Promise<ScanResult> {
  const provider = (process.env.NSFW_PROVIDER || "mock").toLowerCase();

  if (provider === "sightengine") {
    const user = process.env.SIGHTENGINE_USER;
    const secret = process.env.SIGHTENGINE_SECRET;
    if (!user || !secret) throw new Error("Sightengine keys missing");
    const form = new FormData();
    form.append("media", new Blob([buf as BlobPart], { type: mime }), name);
    form.append("models", "nudity-2.1");
    form.append("api_user", user);
    form.append("api_secret", secret);
    const res = await fetch("https://api.sightengine.com/1.0/check.json", { method: "POST", body: form });
    const json = (await res.json()) as {
      status: string;
      nudity?: Record<string, number | Record<string, number>>;
    };
    if (json.status !== "success" || !json.nudity) throw new Error("NSFW scan failed");
    const n = json.nudity as Record<string, number>;
    const scores = {
      sexual_activity: n.sexual_activity ?? 0,
      sexual_display: n.sexual_display ?? 0,
      erotica: n.erotica ?? 0,
    };
    const blocked = scores.sexual_activity > 0.5 || scores.sexual_display > 0.5 || scores.erotica > 0.6;
    return { blocked, provider, scores };
  }

  // mock
  const blockAll = process.env.NSFW_MOCK_BLOCK_ALL === "true";
  return { blocked: blockAll || /nsfw/i.test(name), provider: "mock" };
}

/**
 * Videos only go out when a real scanner checks them. With the mock (local
 * development only), a filename containing "nsfw" is blocked, same as images.
 * On production without Sightengine keys, videos are switched off entirely.
 */
export function videoScanReady() {
  const provider = (process.env.NSFW_PROVIDER || "mock").toLowerCase();
  if (provider === "sightengine") return Boolean(process.env.SIGHTENGINE_USER && process.env.SIGHTENGINE_SECRET);
  return provider === "mock" && process.env.VERCEL_ENV !== "production" && process.env.NODE_ENV !== "production";
}

/** Nudity check for a whole video: every frame the scanner samples has to pass. */
export async function scanVideo(buf: Uint8Array, name: string, mime: string): Promise<VideoScan & { provider: string }> {
  const provider = (process.env.NSFW_PROVIDER || "mock").toLowerCase();
  if (provider === "sightengine") {
    const user = process.env.SIGHTENGINE_USER;
    const secret = process.env.SIGHTENGINE_SECRET;
    if (!user || !secret) throw new Error("Sightengine keys missing");
    const form = new FormData();
    form.append("media", new Blob([buf as BlobPart], { type: mime }), name);
    form.append("models", "nudity-2.1");
    form.append("api_user", user);
    form.append("api_secret", secret);
    const res = await fetch("https://api.sightengine.com/1.0/video/check-sync.json", { method: "POST", body: form });
    return { ...readVideoScan(await res.json()), provider };
  }
  if (!videoScanReady()) throw new Error("no video scanner on this server");
  const blocked = /nsfw/i.test(name);
  return { blocked, provider: "mock", frames: 0, scores: { sexual_activity: blocked ? 1 : 0, sexual_display: 0, erotica: 0 } };
}
