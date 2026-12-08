/* ---------------------------------------------------------------------------
   Chat videos: recognizing them by their bytes, and reading the scanner's
   verdict. Pure functions, no network, so they're all testable. The upload
   route (app/api/moderate) does the fetching.
   ------------------------------------------------------------------------- */

export type VideoMime = "video/mp4" | "video/quicktime" | "video/webm";

const ascii = (buf: Uint8Array, start: number, s: string) => [...s].every((c, i) => buf[start + i] === c.charCodeAt(0));

/**
 * MP4 and MOV start with an "ftyp" box naming a brand; WebM is an EBML file
 * whose doctype says "webm". Anything else (audio-only M4A, HEIC photos,
 * Matroska, random bytes with a .mp4 name) is refused.
 */
export function sniffVideo(buf: Uint8Array): VideoMime | null {
  if (buf.length >= 12 && ascii(buf, 4, "ftyp")) {
    const brand = String.fromCharCode(...buf.slice(8, 12));
    if (brand === "qt  ") return "video/quicktime";
    // photos and audio wear the same box: HEIC/AVIF stills, M4A/M4B audio
    if (/^(heic|heix|heim|heis|hevc|hevx|mif1|msf1|avif|avis|M4A |M4B |M4P )$/.test(brand)) return null;
    if (/^[\x20-\x7e]{4}$/.test(brand)) return "video/mp4";
    return null;
  }
  if (buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    // the DocType element (0x42 0x82) sits in the first few dozen bytes
    const head = buf.slice(0, 64);
    for (let i = 0; i < head.length - 6; i++) {
      if (head[i] === 0x42 && head[i + 1] === 0x82 && ascii(head, i + 3, "webm")) return "video/webm";
    }
  }
  return null;
}

export interface VideoScan {
  blocked: boolean;
  /** frames the scanner looked at */
  frames: number;
  /** the highest score seen for each category, across all frames */
  scores: { sexual_activity: number; sexual_display: number; erotica: number };
}

/** Same lines as the image scan in lib/moderation.ts. */
const blockedBy = (s: VideoScan["scores"]) => s.sexual_activity > 0.5 || s.sexual_display > 0.5 || s.erotica > 0.6;

/**
 * Reads Sightengine's video/check-sync answer: { status, data: { frames: [{ info, nudity }] } }.
 * Throws on anything unexpected (an error, no frames, a frame without scores), so the
 * caller fails closed and the video never goes out unchecked.
 */
export function readVideoScan(json: unknown): VideoScan {
  const j = json as { status?: string; error?: { type?: string; message?: string }; data?: { frames?: unknown } };
  if (!j || j.status !== "success") {
    const msg = `${j?.error?.type ?? ""} ${j?.error?.message ?? ""}`.trim();
    throw new Error(msg ? `video scan failed: ${msg}` : "video scan failed");
  }
  const frames = j.data?.frames;
  if (!Array.isArray(frames) || frames.length === 0) throw new Error("video scan returned no frames");
  const scores = { sexual_activity: 0, sexual_display: 0, erotica: 0 };
  for (const f of frames as { nudity?: Record<string, unknown> }[]) {
    const n = f?.nudity;
    if (!n || typeof n !== "object") throw new Error("video scan frame without nudity scores");
    for (const k of Object.keys(scores) as (keyof typeof scores)[]) {
      const v = n[k];
      if (typeof v === "number" && v > scores[k]) scores[k] = v;
    }
  }
  return { blocked: blockedBy(scores), frames: frames.length, scores };
}

/** True when an error from the scanner means "this video is too long for a one-pass check". */
export function isTooLongError(e: unknown) {
  return /duration|too long|length/i.test(String(e));
}

/**
 * How long a video file runs, read by the browser before anything uploads.
 * Null when the browser can't tell (some MOV codecs): the scanner still
 * refuses anything over a minute, this just saves a 50 MB round trip.
 */
export function videoSeconds(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    const done = (secs: number | null) => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      v.removeAttribute("src");
      resolve(secs);
    };
    const timer = setTimeout(() => done(null), 8000);
    v.preload = "metadata";
    v.muted = true;
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : null);
    v.onerror = () => done(null);
    v.src = url;
  });
}
