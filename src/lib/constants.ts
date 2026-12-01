import type { CardTheme, Stamp } from "./types";

export const SITE_HOST = "pinout.chat";

/** Where new people land, and where the daily check-in shows. */
export const DEFAULT_ROOM = "lounge";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://pinout.chat";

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
  { id: "paper", label: "Paper" },
  { id: "pcb", label: "PCB" },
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

export const SOCIALS = [
  { id: "github", label: "GitHub", prefix: "https://github.com/" },
  { id: "x", label: "X", prefix: "https://x.com/" },
  { id: "threads", label: "Threads", prefix: "https://threads.net/@" },
  { id: "instagram", label: "Instagram", prefix: "https://instagram.com/" },
  { id: "youtube", label: "YouTube", prefix: "https://youtube.com/@" },
  { id: "site", label: "Site", prefix: "" },
] as const;

export const COPY = {
  placeholder: "Drop a signal (or type /ship, /prompt, /poll, /sprint)...",
  checkin: "What's on your bench today?",
  emptyRoom: "Open circuit in here. Break the silence or drop what you're building.",
  rateLimit: "Signal overload. Wait a few seconds before sending again.",
  nsfw: "Blocked. That image tripped our NSFW filter. Keep the board clean.",
  tooLarge: "Too heavy. Keep files under 10MB.",
  badType: "That file type isn't on the board. PNG, JPG, GIF, WebP, JSON, MD or PDF.",
  duplicate: "Already sent that one.",
  linkSpam: "Too many links at once. Ease off the URLs.",
  banned: "This account is unplugged from Pinout.",
  voteBoxSub: "Want a new room or a shiny feature? Pitch it here. Top signals get built.",
  voteBoxEmpty: "No pitches yet. Drop the first one.",
  sprintDone: "* Sprint complete. Drop what you wired up.",
  fuse: "* system: blew a fuse. resetting board...",
};

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const ALLOWED_FILES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "application/json": "json",
  "text/markdown": "md",
  "application/pdf": "pdf",
};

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
