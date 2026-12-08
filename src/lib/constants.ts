import type { CardTheme, Stamp } from "./types";

/**
 * The canonical site. Everything that prints or links the domain (share cards,
 * badges, metadata, the old-domain redirect) follows NEXT_PUBLIC_SITE_URL, so
 * the domain switch is one env var change, not a code change.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://goneshipping.io").replace(/\/$/, "");
export const SITE_HOST = new URL(SITE_URL).hostname.replace(/^www\./, "");
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "hello@goneshipping.io";

/** Where new people land, and where the daily check-in shows. */
export const DEFAULT_ROOM = "lounge";

export const STATUSES = [
  "building",
  "shipping",
  "wiring",
  "debugging",
  "prompting",
  "caffeinating",
  "in the zone",
  "breaking prod",
  "sleeping zzz",
  "unplugged",
] as const;

export const AWAY_MESSAGES = [
  "AFK: unplugged",
  "AFK: touching grass",
  "AFK: waiting on a build",
  "AFK: refilling iced coffee",
  "AFK: staring at a wall",
];

export const TYPING_LINES = [
  "{name} is wiring things up...",
  "{name} is cooking...",
  "{name} is prompting...",
  "{name} is transmitting...",
];

export const STAMPS: { id: Stamp; label: string }[] = [
  { id: "hype", label: "HYPE" },
  { id: "relatable", label: "RELATABLE" },
  { id: "smart", label: "SMART" },
  { id: "cooking", label: "COOKING" },
  { id: "shipped", label: "SHIPPED" },
];

export const STACK_SUGGESTIONS = [
  "Claude",
  "Cursor",
  "ComfyUI",
  "Next.js",
  "Python",
  "Figma",
  "Supabase",
  "n8n",
];

export const THEMES: { id: CardTheme; label: string }[] = [
  { id: "plain", label: "Plain" },
  { id: "cherry", label: "Cherry blossom" },
  { id: "cornsnake", label: "Corn snake" },
  { id: "wildflowers", label: "Wildflowers" },
  { id: "evergreens", label: "Evergreens" },
  { id: "moss", label: "Moss" },
  { id: "nightsky", label: "Night sky" },
  { id: "1990s", label: "1990s" },
  { id: "2000s", label: "2000s" },
  { id: "rainbow", label: "Rainbow" },
  { id: "progress", label: "Progress Pride" },
  { id: "trans", label: "Trans" },
  { id: "bi", label: "Bi" },
  { id: "lesbian", label: "Lesbian" },
  { id: "pan", label: "Pan" },
  { id: "nonbinary", label: "Non-Binary" },
  { id: "ace", label: "Ace" },
  { id: "queer", label: "Queer" },
];

/** Card themes with painted header art that fades into the card color. */
export const ART_THEMES = new Set<string>(["cherry", "cornsnake", "wildflowers", "evergreens", "moss", "nightsky"]);
export const DARK_ART_THEMES = new Set<string>(["cornsnake", "evergreens", "moss", "nightsky"]);

/** "site" is the primary link (shown on its own line); the rest show as icons. */
export const SOCIALS = [
  { id: "site", label: "Website", prefix: "" },
  { id: "instagram", label: "Instagram", prefix: "https://instagram.com/" },
  { id: "threads", label: "Threads", prefix: "https://threads.net/@" },
  { id: "facebook", label: "Facebook", prefix: "https://facebook.com/" },
  { id: "x", label: "X / Twitter", prefix: "https://x.com/" },
  { id: "youtube", label: "YouTube", prefix: "https://youtube.com/@" },
  { id: "linkedin", label: "LinkedIn", prefix: "https://linkedin.com/in/" },
  { id: "github", label: "GitHub", prefix: "https://github.com/" },
] as const;

/** Avatar frames: pure CSS, so they cost nothing to store or serve. */
export const FRAMES: { id: import("./types").AvatarFrame; label: string; foundingOnly?: boolean }[] = [
  { id: "none", label: "None" },
  { id: "signal", label: "Signal" },
  { id: "glass", label: "Glass" },
  { id: "chrome", label: "Chrome" },
  { id: "lace", label: "Lace" },
  { id: "aurora", label: "Aurora" },
  { id: "sunset", label: "Sunset" },
  { id: "mint", label: "Mint" },
  { id: "blush", label: "Blush" },
  { id: "rainbow", label: "Rainbow" },
  { id: "founding", label: "Founding", foundingOnly: true },
];
export const FRAME_IDS = new Set<string>(FRAMES.map((f) => f.id));

/** Profile accent: tints the stats sheet and links on the profile page. */
export const ACCENTS: { id: import("./types").ProfileAccent; label: string }[] = [
  { id: "blue", label: "Blue" },
  { id: "sky", label: "Sky" },
  { id: "lilac", label: "Lilac" },
  { id: "rose", label: "Rose" },
  { id: "amber", label: "Amber" },
  { id: "gold", label: "Gold" },
  { id: "graphite", label: "Graphite" },
];

/** Pins at or below this number are Founding pins. */
/** The first 50 signups are founders: they wear the crown, always. */
export const FOUNDING_PINS = 50;
export const isFounder = (pin: number | null | undefined) => typeof pin === "number" && pin >= 1 && pin <= FOUNDING_PINS;

export const COPY = {
  placeholder: "Drop a signal (or type /ship, /prompt, /poll, /sprint)...",
  checkin: "What's on your bench today?",
  emptyRoom: "Open circuit in here. Break the silence or drop what you're building.",
  rateLimit: "Signal overload. Wait a few seconds before sending again.",
  nsfw: "Blocked. That one tripped our NSFW filter. Keep the board clean.",
  tooLarge: "Too heavy. Files up to 10MB, videos up to 50MB.",
  badType: "That file type isn't on the board. PNG, JPG, GIF, WebP, MP4, MOV, WebM, JSON, MD or PDF.",
  duplicate: "Already sent that one.",
  linkSpam: "Too many links at once. Ease off the URLs.",
  banned: "This account is unplugged from Gone Shipping.",
  voteBoxSub: "Want a new room or a shiny feature? Pitch it here. Top signals get built.",
  voteBoxEmpty: "No pitches yet. Drop the first one.",
  sprintDone: "* Sprint complete. Drop what you wired up.",
  fuse: "* system: blew a fuse. resetting board...",
};

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Videos get more room: 50 MB is also the most the video scanner takes in one go. */
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
/** The scanner checks short videos in one pass; longer ones would need a slower queue. */
export const MAX_VIDEO_SECONDS = 60;

export const VIDEO_FILES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
};

export const ALLOWED_FILES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "application/json": "json",
  "text/markdown": "md",
  "application/pdf": "pdf",
  ...VIDEO_FILES,
};

export const isVideoMime = (mime: string | null | undefined) => Boolean(mime && mime in VIDEO_FILES);
export const maxBytesFor = (mime: string | null | undefined) => (isVideoMime(mime) ? MAX_VIDEO_BYTES : MAX_FILE_BYTES);

export function formatPin(pin: number) {
  return `PIN #${String(pin).padStart(4, "0")}`;
}

/** Small stable hash for picking away messages / typing lines. */
export function hashString(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function awayMessageFor(userId: string) {
  const day = new Date().toISOString().slice(0, 10);
  return AWAY_MESSAGES[hashString(userId + day) % AWAY_MESSAGES.length];
}
