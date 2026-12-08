"use client";

// Local demo backend: runs entirely in the browser (localStorage + BroadcastChannel)
// so the preview works before Supabase is connected. Same interface as the real one.

import { preflight } from "../commands";
import { ALLOWED_FILES, FOUNDING_PINS, FRAME_IDS, isVideoMime, maxBytesFor } from "../constants";
import { normalizeAvatar, normalizeBackground, normalizeHeader } from "../image";
import { mentionsHandle } from "../mentions";
import { describeForSummary } from "../summary";
import { mergeBuildLog } from "../buildlog";
import { fallbackTitle, guessCategory, ruleCheck } from "../promptLibrary";
import { PinoutError } from "../errors";
import { normalizeBlogInput, parseYouTube } from "../feeds";
import type {
  AdminDigestInput,
  AdminNote,
  BreakerEvent,
  BroadcastEvent,
  FeedbackNote,
  FeedbackRating,
  ChangeEvent,
  Idea,
  Message,
  LibraryPrompt,
  PollVote,
  PresenceState,
  Profile,
  ProfileFeed,
  ProfileLink,
  Reaction,
  Room,
  Sponsor,
  SponsorInquiry,
  Sprint,
} from "../types";
import type { Backend, RealtimeConnection } from "./types";

const KEY = "goneshipping-demo-db-v2";
const UID_KEY = "goneshipping-demo-uid-v2";
const CHANNEL = "goneshipping-demo";

interface DB {
  pinSeq: number;
  profiles: Record<string, Profile>;
  rooms: Room[];
  messages: Message[];
  reactions: Reaction[];
  poll_votes: PollVote[];
  prompt_copies: { message_id: string; user_id: string; created_at: string }[];
  sprints: Omit<Sprint, "participants">[];
  sprint_participants: { sprint_id: string; user_id: string }[];
  ideas: Idea[];
  idea_votes: { idea_id: string; user_id: string }[];
  sponsors: Sponsor[];
  inquiries: SponsorInquiry[];
  feedback_ratings: FeedbackRating[];
  feedback_notes: FeedbackNote[];
  follows: { follower_id: string; followee_id: string; created_at: string }[];
  admin_notes: AdminNote[];
  moderation_log: BreakerEvent[];
  checkins: { id: string; user_id: string; note: string; created_at: string }[];
  library: LibraryPrompt[];
  prompt_saves: { user_id: string; prompt_id: string }[];
  // profile page (added later; filled in by pageData() on older boards)
  profile_pages?: Record<string, string>;
  profile_links?: ProfileLink[];
  profile_feeds?: ProfileFeed[];
  top_friends?: { user_id: string; friend_id: string; position: number }[];
}

/** Top friends, with mara.builds' example four on first use. */
function topFriends(db: DB) {
  db.top_friends ??= [
    { user_id: "bot-mara", friend_id: "bot-kofi", position: 1 },
    { user_id: "bot-mara", friend_id: "bot-lin", position: 2 },
    { user_id: "bot-mara", friend_id: "bot-devon", position: 3 },
    { user_id: "bot-mara", friend_id: "bot-ren", position: 4 },
  ];
  return db.top_friends;
}

/** Profile-page tables, with mara.builds' example page on first use. */
function pageData(db: DB) {
  if (!db.profile_pages || !db.profile_links || !db.profile_feeds) {
    db.profile_pages ??= {
      "bot-mara": `<h2>hi, i'm mara <font color="hotpink">♥</font></h2>
<p>I build <b>tiny SaaS</b> from a café in Lisbon. Current obsession: onboarding emails that sound like a <i>person</i> wrote them.</p>
<ul><li>3 products shipped this year</li><li>1 still has users (hi!)</li><li>∞ coffees</li></ul>
<blockquote>Ship it ugly, fix it in public.</blockquote>
<center><marquee>✦ now playing: the sound of a Stripe webhook finally working ✦</marquee></center>`,
    };
    db.profile_links ??= [
      { id: "lnk-mara-1", user_id: "bot-mara", position: 1, title: "Inbox Whisperer", note: "Onboarding emails that don't sound like a robot", url: "https://example.com/inbox-whisperer", image_url: null, created_at: ago(9000) },
      { id: "lnk-mara-2", user_id: "bot-mara", position: 2, title: "My newsletter", note: "Every Friday: one thing I shipped, one thing I broke", url: "https://example.com/newsletter", image_url: null, created_at: ago(8000) },
      { id: "lnk-mara-3", user_id: "bot-mara", position: 3, title: "Book a teardown", note: null, url: "https://example.com/teardown", image_url: null, created_at: ago(7000) },
    ];
    db.profile_feeds ??= [
      {
        user_id: "bot-mara",
        kind: "blog",
        source: "https://example.com/blog",
        item: { title: "The trailing slash that ate my weekend", url: "https://example.com/blog/trailing-slash", published_at: ago(2 * 1440), summary: "A Stripe webhook, a 308 redirect and 41 hours I will never get back.", site: "example.com" },
        fetched_at: ago(60),
        refresh_after: ago(-300),
        updated_at: ago(60),
      },
    ];
    save(db);
  }
  return { pages: db.profile_pages!, links: db.profile_links!, feeds: db.profile_feeds! };
}

const id = () => crypto.randomUUID();
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

function botProfile(p: Partial<Profile> & { id: string; pin: number; handle: string }): Profile {
  return {
    country: null,
    timezone: null,
    avatar_url: null,
    status: "building",
    wiring_note: null,
    wiring_note_at: null,
    stack_tags: [],
    socials: {},
    card_theme: "plain",
    is_admin: false,
    banned_at: null,
    last_seen_at: ago(3),
    created_at: ago(60 * 24 * 9),
    ...p,
  };
}

const ROOMS: Room[] = [
  ["announcements", "News from the Gone Shipping crew. Read-only; stamps welcome."],
  ["lounge", "Plug in, say hi, drop what's on your bench. Off-topic welcome."],
  ["workbench", "Prompts, agents, broken builds. Talk shop until it clicks."],
  ["ship-it", "Drop your live links. Hype only, no unsolicited critiques."],
  ["feedback-wanted", "Post a /feedback card, collect stars and notes. Kind and specific."],
  ["artwork", "AI images, video, LoRAs, workflows, and fighting with weird hands."],
  ["music", "AI-assisted and AI-generated music. Share tracks, prompts and the stems that almost worked."],
].map(([slug, description], i) => ({
  id: `room-${slug}`,
  slug,
  description,
  position: i,
  mode: slug === "feedback-wanted" ? ("feedback" as const) : slug === "announcements" ? ("announce" as const) : ("chat" as const),
}));

/** One example feedback card with a few stars and notes, for the demo board. */
function seedFeedback(db: Pick<DB, "messages" | "feedback_ratings" | "feedback_notes">) {
  const minsAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString();
  const card: Message = {
    id: id(),
    room_id: "room-feedback-wanted",
    user_id: "bot-lin",
    kind: "feedback",
    body: "landing page for my n8n template pack. is the pricing section confusing? be honest",
    data: {
      url: "https://vercel.com",
      domain: "vercel.com",
      title: "n8n Template Pack",
      description: "40 ready-to-run automations for solo builders.",
    },
    reply_to: null,
    attachment: null,
    deleted_at: null,
    created_at: minsAgo(40),
  };
  db.messages.push(card);
  db.feedback_ratings.push(
    { message_id: card.id, user_id: "bot-mara", stars: 4 },
    { message_id: card.id, user_id: "bot-kofi", stars: 5 },
    { message_id: card.id, user_id: "bot-devon", stars: 3 },
  );
  db.feedback_notes.push(
    { id: id(), message_id: card.id, user_id: "bot-devon", body: "Three tiers is one too many. I couldn't tell Pro from Team without reading twice.", created_at: minsAgo(32) },
    { id: id(), message_id: card.id, user_id: "bot-mara", body: "Hero is great. Put one screenshot of a real workflow above the fold.", created_at: minsAgo(25) },
    { id: id(), message_id: card.id, user_id: "bot-lin", body: "Both fair. Collapsing to two tiers tonight.", created_at: minsAgo(18) },
  );
}

const BOTS = [
  botProfile({
    id: "bot-mara",
    pin: 1,
    handle: "mara.builds",
    country: "PT",
    timezone: "Europe/Lisbon",
    status: "shipping",
    stack_tags: ["Claude", "Next.js"],
    wiring_note: "onboarding emails that don't read like a robot wrote them",
    wiring_note_at: ago(90),
    card_theme: "cherry",
    bio: "Shipping tiny SaaS from Lisbon. Onboarding emails are my love language.",
    avatar_frame: "founding",
    profile_accent: "rose",
    socials: { site: "https://example.com", instagram: "mara.builds", threads: "mara.builds", x: "marabuilds", linkedin: "mara" },
  }),
  botProfile({
    id: "bot-devon",
    pin: 2,
    handle: "devon_ships",
    country: "US",
    timezone: "America/Chicago",
    status: "debugging",
    stack_tags: ["Cursor", "Supabase"],
    wiring_note: "auth redirect loop, day two",
    wiring_note_at: ago(200),
    card_theme: "evergreens",
    bio: "Breaking prod so you don't have to. Supabase + Cursor, mostly at 1am.",
    avatar_frame: "signal",
    profile_accent: "blue",
    socials: { x: "devonships", github: "devon" },
  }),
  botProfile({
    id: "bot-kofi",
    pin: 3,
    handle: "kofi",
    country: "GH",
    timezone: "Africa/Accra",
    status: "prompting",
    stack_tags: ["ComfyUI", "Python"],
    card_theme: "wildflowers",
    bio: "ComfyUI workflows, LoRAs, and hands with exactly five fingers.",
    avatar_frame: "rainbow",
    profile_accent: "amber",
    socials: { instagram: "kofi.makes", youtube: "kofimakes" },
  }),
  botProfile({
    id: "bot-lin",
    pin: 4,
    handle: "lin.zhao",
    country: "SG",
    timezone: "Asia/Singapore",
    status: "in the zone",
    stack_tags: ["n8n"],
    card_theme: "moss",
    bio: "n8n templates for solo builders. Automate the boring bits.",
    avatar_frame: "lace",
    profile_accent: "lilac",
  }),
  botProfile({
    id: "bot-ren",
    pin: 5,
    handle: "ren",
    country: "JP",
    timezone: "Asia/Tokyo",
    status: "sleeping zzz",
    stack_tags: ["Figma"],
    card_theme: "nightsky",
    avatar_frame: "chrome",
    profile_accent: "graphite",
    last_seen_at: ago(400),
  }),
];

/** Bots that look "online" in demo mode so the LEDs and roster have something to show. */
const BOT_PRESENCE: PresenceState[] = [
  { user_id: "bot-mara", room_id: "room-lounge", idle: false },
  { user_id: "bot-devon", room_id: "room-workbench", idle: false },
  // in the prompt library but still counted in #artwork, so the roster's "in ..." label shows in demo mode
  { user_id: "bot-kofi", room_id: "room-artwork", idle: false, app: "prompts" },
  { user_id: "bot-lin", room_id: "room-lounge", idle: true },
];

function seed(): DB {
  const m = (room: string, user: string, minAgo: number, body: string, extra: Partial<Message> = {}): Message => ({
    id: id(),
    room_id: `room-${room}`,
    user_id: user,
    kind: "text",
    body,
    data: {},
    reply_to: null,
    attachment: null,
    deleted_at: null,
    created_at: ago(minAgo),
    ...extra,
  });
  const ship = m("ship-it", "bot-mara", 50, "waitlist page is live https://vercel.com", { kind: "ship" });
  const prompt = m(
    "workbench",
    "bot-kofi",
    35,
    "You are a senior reviewer. Read this diff and list only the bugs that would break prod. No style notes. No praise.",
    { kind: "prompt" },
  );
  const q = m("workbench", "bot-devon", 30, "Cursor or Claude Code for a fresh Next.js repo?");
  const reply = m("workbench", "bot-lin", 28, "Claude Code for the scaffold, Cursor for the fiddly UI stuff after.", {
    reply_to: q.id,
  });
  const poll = m("lounge", "bot-lin", 20, "Best time to ship?", {
    kind: "poll",
    data: { question: "Best time to ship?", options: ["Friday 5pm, live dangerously", "Tuesday morning", "Whenever it builds"] },
  });
  const messages = [
    m("lounge", "bot-mara", 70, "morning board. coffee #2 and a very angry stripe webhook"),
    m("artwork", "bot-kofi", 64, "hands are finally rendering with five fingers. small wins"),
    poll,
    ship,
    q,
    reply,
    prompt,
    m("workbench", "bot-devon", 15, "why does my session vanish after the oauth redirect. it was fine yesterday"),
    m("workbench", "bot-devon", 14, "oh. cookie domain. never mind. talking it out works"),
  ];
  return {
    pinSeq: BOTS.length,
    profiles: Object.fromEntries(BOTS.map((b) => [b.id, b])),
    rooms: ROOMS,
    messages,
    reactions: [
      { message_id: ship.id, user_id: "bot-devon", stamp: "hype" },
      { message_id: ship.id, user_id: "bot-kofi", stamp: "hype" },
      { message_id: ship.id, user_id: "bot-lin", stamp: "shipped" },
      { message_id: prompt.id, user_id: "bot-mara", stamp: "smart" },
      { message_id: q.id, user_id: "bot-kofi", stamp: "relatable" },
    ],
    poll_votes: [
      { message_id: poll.id, user_id: "bot-mara", option_index: 2 },
      { message_id: poll.id, user_id: "bot-kofi", option_index: 2 },
      { message_id: poll.id, user_id: "bot-devon", option_index: 0 },
    ],
    prompt_copies: [],
    sprints: [],
    sprint_participants: [],
    ideas: [
      {
        id: id(),
        kind: "room",
        title: "#music",
        pitch: "AI music, Suno prompts, stems, and beats to build to.",
        user_id: "bot-kofi",
        status: "open",
        votes: 2,
        created_at: ago(300),
      },
      {
        id: id(),
        kind: "feature",
        title: "Code blocks with syntax color",
        pitch: "Paste a snippet and have it look like code.",
        user_id: "bot-devon",
        status: "shipped",
        votes: 1,
        created_at: ago(120),
      },
    ],
    idea_votes: [],
    sponsors: [],
    inquiries: [],
    feedback_ratings: [],
    feedback_notes: [],
    follows: [],
    admin_notes: [],
    moderation_log: [],
    checkins: [],
    library: [],
    prompt_saves: [],
  };
}

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return upgrade(JSON.parse(raw) as DB);
  } catch {}
  const db = seed();
  seedFeedback(db);
  save(db);
  return db;
}

/** Bring boards saved by older builds up to date without wiping them. */
// Fresh lines the demo builders "post" so the last 24 hours are never a ghost town.
const BOT_CHATTER: [string, string, string][] = [
  ["lounge", "bot-mara", "stripe webhook finally behaving. it was a trailing slash. it is always a trailing slash"],
  ["workbench", "bot-devon", "moved auth to middleware and cut 300ms off every page. feeling unreasonably smug"],
  ["artwork", "bot-kofi", "new set of pixel icons for the onboarding flow, 16px grid, two colors max"],
  ["ship-it", "bot-lin", "pricing page down to two tiers. conversion question answered by Friday"],
  ["workbench", "bot-ren", "anyone else seeing claude code ignore .gitignore'd env files? that's the correct behavior, I just forgot"],
  ["lounge", "bot-devon", "hot take: the best feature is the one you deleted"],
  ["workbench", "bot-mara", "wrote evals before the prompt for once. found two bugs in the spec, zero in the code"],
  ["artwork", "bot-kofi", "trying a halftone texture on the hero. either genius or a printer jam"],
];

function keepBotsChatting(db: DB) {
  const botIds = new Set(BOTS.map((b) => b.id));
  const latest = Math.max(0, ...db.messages.filter((m) => botIds.has(m.user_id)).map((m) => new Date(m.created_at).getTime()));
  if (Date.now() - latest < 6 * 3_600_000) return false;
  const start = Math.floor(Math.random() * BOT_CHATTER.length);
  for (let i = 0; i < 4; i++) {
    const [room, user, body] = BOT_CHATTER[(start + i) % BOT_CHATTER.length];
    if (!db.profiles[user]) continue;
    db.messages.push({
      id: id(),
      room_id: `room-${room}`,
      user_id: user,
      kind: "text",
      body,
      data: {},
      reply_to: null,
      attachment: null,
      deleted_at: null,
      created_at: ago(200 - i * 45),
    });
  }
  db.messages.sort((a, b) => a.created_at.localeCompare(b.created_at));
  return true;
}

function upgrade(db: DB): DB {
  // boards saved before #announcements existed get the new room list
  if (!db.rooms.some((r) => r.slug === "announcements")) {
    db.rooms = ROOMS;
    save(db);
  }
  // old demo boards seeded real brands as sponsors; they never were, so drop them
  if (db.sponsors.some((s) => s.id === "sp-cursor" || s.id === "sp-apify")) {
    db.sponsors = db.sponsors.filter((s) => s.id !== "sp-cursor" && s.id !== "sp-apify");
    save(db);
  }
  // bots moved to the painted card themes; legacy paper/pcb cards go plain
  if (db.profiles["bot-mara"]?.card_theme === ("trans" as Profile["card_theme"])) {
    BOTS.forEach((b) => db.profiles[b.id] && (db.profiles[b.id].card_theme = b.card_theme));
    save(db);
  }
  Object.values(db.profiles).forEach((p) => {
    if ((p.card_theme as string) === "paper" || (p.card_theme as string) === "pcb") p.card_theme = "plain";
  });
  // frames retired: solder, gold, trans
  const retired = Object.values(db.profiles).filter((p) => p.avatar_frame && !FRAME_IDS.has(p.avatar_frame));
  if (retired.length) {
    retired.forEach((p) => {
      p.avatar_frame = BOTS.find((b) => b.id === p.id)?.avatar_frame ?? "none";
    });
    save(db);
  }
  if (!db.checkins || !db.library || !db.prompt_saves) {
    db.checkins ??= [];
    db.library ??= [];
    db.prompt_saves ??= [];
    save(db);
  }
  if (!db.follows || !db.admin_notes || !db.moderation_log) {
    db.follows ??= [];
    db.admin_notes ??= [];
    db.moderation_log ??= [];
    save(db);
  }
  if (keepBotsChatting(db)) save(db);
  // give the demo builders their bios and frames on boards saved before profiles had them
  if (BOTS.some((b) => db.profiles[b.id] && db.profiles[b.id].avatar_frame === undefined)) {
    BOTS.forEach((b) => {
      const p = db.profiles[b.id];
      if (p) Object.assign(p, { bio: b.bio, avatar_frame: b.avatar_frame, profile_accent: b.profile_accent, socials: b.socials });
    });
    save(db);
  }
  if (!db.feedback_ratings || !db.feedback_notes || db.rooms.some((r) => !r.mode)) {
    db.feedback_ratings ??= [];
    db.feedback_notes ??= [];
    db.rooms = ROOMS;
    // the feedback room is cards-only now: drop old plain messages there, add the example card
    db.messages = db.messages.filter((m) => m.room_id !== "room-feedback-wanted" || m.kind === "feedback");
    if (!db.messages.some((m) => m.kind === "feedback")) seedFeedback(db);
    save(db);
  }
  return db;
}

function save(db: DB) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    // storage full: drop the oldest half of messages and retry once
    db.messages = db.messages.slice(Math.floor(db.messages.length / 2));
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
    } catch {}
  }
}

function uid(): string | null {
  try {
    return localStorage.getItem(UID_KEY);
  } catch {
    return null;
  }
}

function requireUid() {
  const u = uid();
  if (!u) throw new PinoutError("not_signed_in");
  return u;
}

// ---- cross-tab change feed ------------------------------------------------
type Wire =
  | { kind: "change"; event: ChangeEvent }
  | { kind: "broadcast"; event: BroadcastEvent }
  | { kind: "presence"; tab: string; state: PresenceState; at: number }
  | { kind: "presence-leave"; tab: string };

const listeners = new Set<(w: Wire) => void>();
let bc: BroadcastChannel | null = null;
function wire() {
  if (!bc && typeof BroadcastChannel !== "undefined") {
    bc = new BroadcastChannel(CHANNEL);
    bc.onmessage = (e) => listeners.forEach((l) => l(e.data as Wire));
  }
  return bc;
}
function logBreaker(db: DB, userId: string | null, kind: string, detail: Record<string, unknown> = {}) {
  db.moderation_log.unshift({ id: id(), user_id: userId, kind, detail, created_at: new Date().toISOString() });
  db.moderation_log = db.moderation_log.slice(0, 300);
}

const BREAKER_CODES = new Set(["rate_limit", "duplicate", "link_spam", "nsfw", "banned"]);

function emit(event: ChangeEvent) {
  const w: Wire = { kind: "change", event };
  listeners.forEach((l) => l(w)); // this tab
  wire()?.postMessage(w); // other tabs
}

function sprintWithParticipants(db: DB, s: Omit<Sprint, "participants">): Sprint {
  return {
    ...s,
    participants: db.sprint_participants.filter((p) => p.sprint_id === s.id).map((p) => p.user_id),
  };
}

const DAY = 86_400_000;

async function callJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new PinoutError(json.code || "unknown");
  return json as T;
}

function fileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

async function demoUpload(file: File) {
  if (file.size > maxBytesFor(file.type)) throw new PinoutError("too_large");
  const ok = ALLOWED_FILES[file.type] || file.name.toLowerCase().endsWith(".md");
  if (!ok) throw new PinoutError("bad_type");
  const video = isVideoMime(file.type);
  // Mock NSFW scanner: any image or video with "nsfw" in the filename is blocked.
  if ((file.type.startsWith("image/") || video) && /nsfw/i.test(file.name)) throw new PinoutError("nsfw");
  // videos never fit in localStorage, so they only play for this tab
  const url = !video && file.size < 1_500_000 ? await fileToDataUrl(file) : URL.createObjectURL(file);
  return { id: id(), url, name: file.name, mime: file.type || "text/markdown", size: file.size };
}

/** Create this browser's demo pin if it doesn't have one yet. */
function ensureDemoPin() {
  const db = load();
  let u = uid();
  if (!u || !db.profiles[u]) {
    u = `demo-${id()}`;
    db.pinSeq += 1;
    db.profiles[u] = botProfile({
      id: u,
      pin: db.pinSeq,
      handle: null as unknown as string,
      is_admin: true, // the demo visitor can try the admin tools
      // the first 50 pins are founders, same as the real database
      avatar_frame: db.pinSeq <= FOUNDING_PINS ? "founding" : "none",
      last_seen_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    });
    db.profiles[u].handle = null;
    save(db);
    localStorage.setItem(UID_KEY, u);
  }
}

export const demoBackend: Backend = {
  mode: "demo",

  async getUserId() {
    const u = uid();
    return u && load().profiles[u] ? u : null;
  },
  async signIn() {
    ensureDemoPin();
    window.location.href = "/chat";
  },
  async signInWithEmail() {
    ensureDemoPin();
    window.location.href = "/chat";
    return "signed_in" as const;
  },
  async signOut() {
    localStorage.removeItem(UID_KEY);
  },


  async getMyProfile() {
    const u = uid();
    return u ? load().profiles[u] ?? null : null;
  },
  async updateMyProfile(patch) {
    const u = requireUid();
    const db = load();
    if (patch.handle !== undefined && patch.handle !== null) {
      if (!/^[A-Za-z0-9_.-]{2,24}$/.test(patch.handle)) throw new PinoutError("bad_handle");
      const taken = Object.values(db.profiles).some(
        (p) => p.id !== u && p.handle?.toLowerCase() === patch.handle!.toLowerCase(),
      );
      if (taken) throw new PinoutError("handle_taken");
    }
    const { id: _i, pin: _p, is_admin: _a, banned_at: _b, created_at: _c, ...safe } = patch;
    const before = db.profiles[u];
    db.profiles[u] = { ...before, ...safe };
    // same rule as the database trigger: a new check-in time with a note goes on the build log
    const after = db.profiles[u];
    if (after.wiring_note_at && after.wiring_note_at !== before.wiring_note_at && after.wiring_note?.trim()) {
      db.checkins.push({ id: id(), user_id: u, note: after.wiring_note.trim().slice(0, 80), created_at: after.wiring_note_at });
    }
    save(db);
    emit({ table: "profiles", row: db.profiles[u] });
    return db.profiles[u];
  },
  async listProfiles() {
    return Object.values(load().profiles).filter((p) => p.handle);
  },
  async getProfileByHandle(handle) {
    return Object.values(load().profiles).find((p) => p.handle?.toLowerCase() === handle.toLowerCase()) ?? null;
  },
  async uploadBackground(file) {
    return fileToDataUrl(await normalizeBackground(file));
  },
  async uploadHeader(file) {
    return fileToDataUrl(await normalizeHeader(file));
  },
  async uploadAvatar(file) {
    // already shrunk to a ~50KB square, so it always fits in localStorage
    return fileToDataUrl(await normalizeAvatar(file));
  },

  async getAboutHtml(userId) {
    return pageData(load()).pages[userId] ?? "";
  },
  async saveAboutHtml(html) {
    const u = requireUid();
    const db = load();
    pageData(db).pages[u] = html.slice(0, 5000);
    save(db);
  },
  async uploadPageImage() {
    // demo boards live in localStorage, which can't hold pictures for long
    throw new PinoutError("bad_type", "Pictures in the About box work on the live site, not in the demo.");
  },
  async listProfileLinks(userId) {
    return pageData(load())
      .links.filter((l) => l.user_id === userId)
      .sort((a, b) => a.position - b.position);
  },
  async saveProfileLink(input) {
    const u = requireUid();
    const db = load();
    const { links } = pageData(db);
    const url = normalizeBlogInput(input.url);
    if (!url) throw new PinoutError("bad_url", "That link doesn't look right. Try https://your-thing.com");
    const title = input.title.trim().slice(0, 60);
    if (!title) throw new PinoutError("empty", "Give the link a title.");
    const row = { title, note: input.note?.trim() ? input.note.trim().slice(0, 100) : null, url, image_url: input.image_url ?? null };
    let out: ProfileLink;
    if (input.id) {
      const i = links.findIndex((l) => l.id === input.id && l.user_id === u);
      if (i < 0) throw new PinoutError("not_found");
      out = links[i] = { ...links[i], ...row };
    } else {
      const mine = links.filter((l) => l.user_id === u);
      if (mine.length >= 12) throw new PinoutError("rate_limit", "12 links is the max. Make the best ones count.");
      out = { id: id(), user_id: u, position: mine.length + 1, created_at: new Date().toISOString(), ...row };
      links.push(out);
    }
    save(db);
    return out;
  },
  async deleteProfileLink(linkId) {
    const u = requireUid();
    const db = load();
    db.profile_links = pageData(db).links.filter((l) => !(l.id === linkId && l.user_id === u));
    save(db);
  },
  async reorderProfileLinks(ids) {
    const u = requireUid();
    const db = load();
    pageData(db).links.forEach((l) => {
      const i = ids.indexOf(l.id);
      if (l.user_id === u && i >= 0) l.position = i + 1;
    });
    save(db);
  },
  async uploadLinkImage(file) {
    return fileToDataUrl(await normalizeAvatar(file, 160));
  },
  async listTopFriends(userId) {
    const db = load();
    return topFriends(db)
      .filter((t) => t.user_id === userId)
      .sort((a, b) => a.position - b.position)
      .flatMap((t) => {
        const p = db.profiles[t.friend_id];
        return p && p.handle && !p.banned_at ? [p] : [];
      });
  },
  async setTopFriends(ids) {
    const u = requireUid();
    const want = [...new Set(ids)].filter((x) => x !== u);
    if (want.length > 8) throw new PinoutError("rate_limit", "8 top friends at most. Choose wisely.");
    const db = load();
    db.top_friends = [...topFriends(db).filter((t) => t.user_id !== u), ...want.map((friend_id, i) => ({ user_id: u, friend_id, position: i + 1 }))];
    save(db);
  },
  async listProfileFeeds(userId) {
    return pageData(load()).feeds.filter((f) => f.user_id === userId);
  },
  async setProfileFeed(kind, source) {
    const u = requireUid();
    const db = load();
    const { feeds } = pageData(db);
    // no server in the demo, so make up a believable latest item from what was typed
    let item: ProfileFeed["item"];
    if (kind === "youtube") {
      const yt = parseYouTube(source);
      if (!yt) throw new PinoutError("bad_source");
      const vid = yt.type === "video" ? yt.id : "aqz-KE-bpKQ";
      item = { title: yt.type === "video" ? "Your video (the live site shows its real title)" : "Your latest upload (the live site reads your channel)", url: `https://www.youtube.com/watch?v=${vid}`, video_id: vid };
    } else {
      const url = normalizeBlogInput(source);
      if (!url) throw new PinoutError("bad_source");
      const site = new URL(url).hostname.replace(/^www\./, "");
      item = { title: "Your latest post (the live site reads your feed)", url, site, published_at: new Date().toISOString(), summary: "In the demo this is a stand-in. On the live site it's the real title, summary and picture." };
    }
    const now = new Date().toISOString();
    const row: ProfileFeed = { user_id: u, kind, source, item, fetched_at: now, refresh_after: now, updated_at: now };
    db.profile_feeds = [...feeds.filter((f) => !(f.user_id === u && f.kind === kind)), row];
    save(db);
    return row;
  },
  async clearProfileFeed(kind) {
    const u = requireUid();
    const db = load();
    db.profile_feeds = pageData(db).feeds.filter((f) => !(f.user_id === u && f.kind === kind));
    save(db);
  },
  async refreshProfileFeeds(userId) {
    return pageData(load()).feeds.filter((f) => f.user_id === userId);
  },

  async listRooms() {
    return load().rooms;
  },
  async listMessages(roomId, limit = 80) {
    return load()
      .messages.filter((m) => m.room_id === roomId)
      .slice(-limit);
  },
  async postMessage(input) {
    const u = requireUid();
    const db = load();
    const me = db.profiles[u];
    if (!me?.handle) throw new PinoutError("not_onboarded");
    if (me.banned_at) throw new PinoutError("banned");
    const body = input.body.trim();
    const recent = db.messages
      .filter((m) => m.user_id === u)
      .slice(-20)
      .map((m) => ({ body: m.body, at: new Date(m.created_at).getTime() }));
    const blocked = preflight(body, recent);
    if (blocked) {
      if (BREAKER_CODES.has(blocked)) {
        logBreaker(db, u, blocked, { excerpt: body.slice(0, 140), room_id: input.roomId });
        save(db);
      }
      throw new PinoutError(blocked);
    }
    const room = db.rooms.find((r) => r.id === input.roomId);
    if (room?.mode === "announce" && !me.is_admin) throw new PinoutError("admin_only", "Only admins post in #announcements.");
    if (room?.mode === "feedback" && input.kind !== "feedback") throw new PinoutError("cards_only");
    if (input.kind === "feedback" && room?.mode !== "feedback") throw new PinoutError("wrong_room");
    if (!body && !input.attachmentId && input.kind !== "poll" && input.kind !== "feedback") throw new PinoutError("empty");
    let data = (input.data as Message["data"]) ?? {};
    if (input.kind === "feedback") {
      const url = String((input.data as { url?: string })?.url ?? "").trim();
      if (!/^https?:\/\/\S+\.\S+$/.test(url) || url.length > 500) throw new PinoutError("bad_url");
      const mine = db.messages.filter((m) => m.user_id === u && m.kind === "feedback");
      if (mine.filter((m) => Date.now() - new Date(m.created_at).getTime() < 86_400_000).length >= 3)
        throw new PinoutError("feedback_limit");
      if (mine.some((m) => m.data.url === url && Date.now() - new Date(m.created_at).getTime() < 7 * 86_400_000))
        throw new PinoutError("duplicate");
      const d = input.data as { domain?: string; title?: string; description?: string; image?: string };
      data = {
        url,
        ...(d.domain ? { domain: d.domain.slice(0, 120) } : {}),
        ...(d.title ? { title: d.title.slice(0, 140) } : {}),
        ...(d.description ? { description: d.description.slice(0, 240) } : {}),
        ...(d.image && /^https:\/\//.test(d.image) ? { image: d.image.slice(0, 1000) } : {}),
      };
    }
    const att = input.attachmentId ? pendingAttachments.get(input.attachmentId) ?? null : null;
    if (input.kind === "studio") {
      // same rules as post_message in 0019
      const d = input.data as { label?: string; prompt?: string };
      const label = String(d?.label ?? "").trim();
      if (!att || !att.mime.startsWith("image/")) throw new PinoutError("bad_type");
      if (!label || label.length > 80) throw new PinoutError("empty");
      const prompt = String(d?.prompt ?? "").trim().slice(0, 600);
      data = { label, ...(prompt ? { prompt } : {}), app: "characters" };
    }
    const msg: Message = {
      id: id(),
      room_id: input.roomId,
      user_id: u,
      kind: input.kind,
      body,
      data,
      reply_to: input.kind === "feedback" ? null : input.replyTo ?? null,
      attachment: att,
      deleted_at: null,
      created_at: new Date().toISOString(),
    };
    db.messages.push(msg);
    db.profiles[u].last_seen_at = msg.created_at;
    save(db);
    emit({ table: "messages", row: msg });
    return msg;
  },
  async uploadAttachment(file) {
    const a = await demoUpload(file).catch((e) => {
      if (e instanceof PinoutError && e.code === "nsfw") {
        const db = load();
        logBreaker(db, uid(), "nsfw", { name: file.name });
        save(db);
      }
      throw e;
    });
    pendingAttachments.set(a.id, a);
    return a;
  },
  async videoUploadsEnabled() {
    return true; // the demo's pretend scanner is always "on"
  },
  async importShareImage(image) {
    // the demo has no server to copy it through, so it shows the image straight from the site
    const host = new URL(image).hostname.replace(/^www\./, "");
    const a = { id: id(), url: image, name: `share-image-${host}.png`, mime: "image/png", size: 0 };
    pendingAttachments.set(a.id, a);
    return a;
  },
  async listBuildLog(userId, limit = 30) {
    const db = load();
    const msgs = db.messages.filter((m) => m.user_id === userId && (m.kind === "ship" || m.kind === "feedback") && !m.deleted_at);
    return mergeBuildLog(msgs, db.checkins.filter((c) => c.user_id === userId), limit);
  },
  async listLibrary() {
    const db = load();
    const week = Date.now() - 7 * 86_400_000;
    return db.library
      .filter((p) => p.status === "live" && !db.profiles[p.user_id]?.banned_at)
      .map((p) => {
        const cs = db.prompt_copies.filter((c) => c.message_id === p.message_id);
        return { ...p, copies: cs.length, copies_week: cs.filter((c) => new Date(c.created_at).getTime() > week).length };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  async listMyLibrary() {
    const u = uid();
    return u ? load().library.filter((p) => p.user_id === u) : [];
  },
  async listSavedPromptIds() {
    const u = uid();
    return u ? load().prompt_saves.filter((s) => s.user_id === u).map((s) => s.prompt_id) : [];
  },
  async setPromptSaved(promptId, on) {
    const u = requireUid();
    const db = load();
    db.prompt_saves = db.prompt_saves.filter((s) => !(s.user_id === u && s.prompt_id === promptId));
    if (on) db.prompt_saves.push({ user_id: u, prompt_id: promptId });
    save(db);
  },
  async submitToLibrary(messageIds) {
    // demo: same rule checks as the server, no AI review
    const u = requireUid();
    const db = load();
    const out: { message_id: string; status: "live" | "review"; note?: string }[] = [];
    for (const mid of messageIds.slice(0, 20)) {
      const m = db.messages.find((x) => x.id === mid && x.user_id === u && x.kind === "prompt" && !x.deleted_at);
      if (!m || db.library.some((p) => p.message_id === mid)) continue;
      const note = ruleCheck(m.body);
      const status = note ? "review" : "live";
      db.library.push({
        id: id(), message_id: m.id, user_id: u, title: fallbackTitle(m.body), body: m.body.slice(0, 4000),
        category: guessCategory(m.body), created_at: new Date().toISOString(), copies: 0, copies_week: 0, status, review_note: note,
      });
      out.push({ message_id: m.id, status, ...(note ? { note } : {}) });
    }
    save(db);
    return out;
  },
  async listMyUnlistedPrompts() {
    const u = uid();
    if (!u) return [];
    const db = load();
    const listed = new Set(db.library.map((p) => p.message_id));
    return db.messages.filter((m) => m.user_id === u && m.kind === "prompt" && !m.deleted_at && !listed.has(m.id)).reverse();
  },
  async updateMyPrompt(promptId, patch) {
    const u = requireUid();
    const db = load();
    const p = db.library.find((x) => x.id === promptId && x.user_id === u);
    if (!p) throw new PinoutError("unknown");
    if (patch.category) p.category = patch.category;
    if (patch.remove) p.status = "removed";
    save(db);
  },
  async adminListPromptReview() {
    return load().library.filter((p) => p.status === "review");
  },
  async adminReviewPrompt(promptId, status) {
    const db = load();
    const p = db.library.find((x) => x.id === promptId);
    if (p) p.status = status;
    save(db);
  },
  async listStuck() {
    const since = Date.now() - 7 * 86_400_000;
    return load()
      .messages.filter((m) => m.stuck_at && !m.unstuck_at && !m.deleted_at && new Date(m.stuck_at).getTime() > since)
      .sort((a, b) => (b.stuck_at ?? "").localeCompare(a.stuck_at ?? ""))
      .slice(0, 30);
  },
  async flagStuck(messageId) {
    const u = requireUid();
    const db = load();
    const m = db.messages.find((x) => x.id === messageId && !x.deleted_at);
    if (!m || m.user_id !== u || m.kind !== "text") throw new PinoutError("unknown");
    if (m.unstuck_at) throw new PinoutError("already_solved");
    if (db.rooms.find((r) => r.id === m.room_id)?.mode !== "chat") throw new PinoutError("wrong_room");
    const since = Date.now() - 7 * 86_400_000;
    const open = db.messages.filter((x) => x.user_id === u && x.stuck_at && !x.unstuck_at && !x.deleted_at && new Date(x.stuck_at).getTime() > since);
    if (!open.some((x) => x.id === m.id)) {
      if (open.length >= 3) throw new PinoutError("stuck_limit");
      m.stuck_at = new Date().toISOString();
      save(db);
      emit({ table: "messages", row: m });
    }
    return m;
  },
  async unflagStuck(messageId) {
    const u = requireUid();
    const db = load();
    const m = db.messages.find((x) => x.id === messageId && x.user_id === u && !x.unstuck_at);
    if (!m) throw new PinoutError("unknown");
    m.stuck_at = null;
    save(db);
    emit({ table: "messages", row: m });
    return m;
  },
  async solveStuck(messageId, helperIds) {
    const u = requireUid();
    const db = load();
    const helpers = [...new Set(helperIds)].filter((h) => h !== u && db.profiles[h]?.handle);
    if (!helpers.length) throw new PinoutError("need_helper");
    const m = db.messages.find((x) => x.id === messageId && x.user_id === u && !x.deleted_at);
    if (!m || !m.stuck_at) throw new PinoutError("unknown");
    if (m.unstuck_at) throw new PinoutError("already_solved");
    m.unstuck_at = new Date().toISOString();
    m.unstuck_by = helpers.slice(0, 10);
    save(db);
    emit({ table: "messages", row: m });
    return m;
  },
  async unstuckCount(userId) {
    return new Set(load().messages.filter((m) => m.unstuck_by?.includes(userId)).map((m) => m.user_id)).size;
  },
  async deleteCheckin(cid) {
    const u = requireUid();
    const db = load();
    db.checkins = db.checkins.filter((c) => !(c.id === cid && c.user_id === u));
    save(db);
  },
  async listShips(userId, limit = 12) {
    return load()
      .messages.filter((m) => m.user_id === userId && m.kind === "ship" && !m.deleted_at)
      .slice(-limit)
      .reverse();
  },

  async listReactions(ids) {
    const set = new Set(ids);
    return load().reactions.filter((r) => set.has(r.message_id));
  },
  async toggleReaction(messageId, stamp, on) {
    const u = requireUid();
    const db = load();
    const row: Reaction = { message_id: messageId, user_id: u, stamp };
    db.reactions = db.reactions.filter((r) => !(r.message_id === messageId && r.user_id === u && r.stamp === stamp));
    if (on) db.reactions.push(row);
    save(db);
    emit({ table: "reactions", row, deleted: !on });
  },
  async listPollVotes(ids) {
    const set = new Set(ids);
    return load().poll_votes.filter((v) => set.has(v.message_id));
  },
  async votePoll(messageId, optionIndex) {
    const u = requireUid();
    const db = load();
    db.poll_votes = db.poll_votes.filter((v) => !(v.message_id === messageId && v.user_id === u));
    const row: PollVote = { message_id: messageId, user_id: u, option_index: optionIndex ?? 0 };
    if (optionIndex !== null) db.poll_votes.push(row);
    save(db);
    emit({ table: "poll_votes", row, deleted: optionIndex === null });
  },
  async listFeedbackRatings(ids) {
    const set = new Set(ids);
    return load().feedback_ratings.filter((r) => set.has(r.message_id));
  },
  async rateFeedback(messageId, stars) {
    const u = requireUid();
    const db = load();
    const card = db.messages.find((m) => m.id === messageId && m.kind === "feedback");
    if (!card) throw new PinoutError("bad_card");
    if (card.user_id === u) return; // can't rate your own card
    db.feedback_ratings = db.feedback_ratings.filter((r) => !(r.message_id === messageId && r.user_id === u));
    const row: FeedbackRating = { message_id: messageId, user_id: u, stars: Math.max(1, Math.min(5, stars ?? 1)) };
    if (stars !== null) db.feedback_ratings.push(row);
    save(db);
    emit({ table: "feedback_ratings", row, deleted: stars === null });
  },
  async listFeedbackNotes(ids) {
    const set = new Set(ids);
    return load().feedback_notes.filter((n) => set.has(n.message_id));
  },
  async postFeedbackNote(messageId, body) {
    const u = requireUid();
    const db = load();
    const me = db.profiles[u];
    if (!me?.handle) throw new PinoutError("not_onboarded");
    if (me.banned_at) throw new PinoutError("banned");
    const text = body.trim();
    if (!text) throw new PinoutError("empty");
    if (text.length > 1000) throw new PinoutError("unknown", "Keep notes under 1000 characters.");
    if (!db.messages.some((m) => m.id === messageId && m.kind === "feedback" && !m.deleted_at)) throw new PinoutError("bad_card");
    const mine = db.feedback_notes.filter((n) => n.user_id === u);
    const now = Date.now();
    if (mine.some((n) => now - new Date(n.created_at).getTime() < 3000)) throw new PinoutError("rate_limit");
    if (mine.filter((n) => now - new Date(n.created_at).getTime() < 60_000).length >= 6) throw new PinoutError("rate_limit");
    if (mine.some((n) => n.message_id === messageId && n.body === text && now - new Date(n.created_at).getTime() < 600_000))
      throw new PinoutError("duplicate");
    const note: FeedbackNote = { id: id(), message_id: messageId, user_id: u, body: text, created_at: new Date().toISOString() };
    db.feedback_notes.push(note);
    save(db);
    emit({ table: "feedback_notes", row: note });
    return note;
  },
  async recordPromptCopy(messageId) {
    const u = uid();
    if (!u) return;
    const db = load();
    const msg = db.messages.find((m) => m.id === messageId);
    if (!msg || msg.user_id === u || msg.kind !== "prompt") return;
    if (db.prompt_copies.some((c) => c.message_id === messageId && c.user_id === u)) return;
    db.prompt_copies.push({ message_id: messageId, user_id: u, created_at: new Date().toISOString() });
    save(db);
  },

  async getActiveSprint(roomId) {
    const db = load();
    const s = db.sprints.find((x) => x.room_id === roomId && new Date(x.ends_at).getTime() > Date.now());
    return s ? sprintWithParticipants(db, s) : null;
  },
  async startSprint(roomId, minutes) {
    const u = requireUid();
    const db = load();
    if (db.sprints.some((x) => x.room_id === roomId && new Date(x.ends_at).getTime() > Date.now()))
      throw new PinoutError("sprint_running");
    const s = {
      id: id(),
      room_id: roomId,
      created_by: u,
      minutes,
      ends_at: new Date(Date.now() + minutes * 60_000).toISOString(),
      created_at: new Date().toISOString(),
    };
    db.sprints.push(s);
    db.sprint_participants.push({ sprint_id: s.id, user_id: u });
    save(db);
    const full = sprintWithParticipants(db, s);
    emit({ table: "sprints", row: full });
    return full;
  },
  async joinSprint(sprintId) {
    const u = requireUid();
    const db = load();
    const s = db.sprints.find((x) => x.id === sprintId);
    if (!s) return;
    if (!db.sprint_participants.some((p) => p.sprint_id === sprintId && p.user_id === u))
      db.sprint_participants.push({ sprint_id: sprintId, user_id: u });
    save(db);
    emit({ table: "sprints", row: sprintWithParticipants(db, s) });
  },

  async listIdeas() {
    return [...load().ideas].sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  async myIdeaVotes() {
    const u = uid();
    return load()
      .idea_votes.filter((v) => v.user_id === u)
      .map((v) => v.idea_id);
  },
  async createIdea(kind, title, pitch) {
    const u = requireUid();
    const db = load();
    const idea: Idea = {
      id: id(),
      kind,
      title: title.slice(0, 60),
      pitch: pitch.slice(0, 120),
      user_id: u,
      status: "open",
      votes: 0,
      created_at: new Date().toISOString(),
    };
    db.ideas.push(idea);
    save(db);
    emit({ table: "ideas", row: idea });
    return idea;
  },
  async toggleIdeaVote(ideaId, on) {
    const u = requireUid();
    const db = load();
    db.idea_votes = db.idea_votes.filter((v) => !(v.idea_id === ideaId && v.user_id === u));
    if (on) db.idea_votes.push({ idea_id: ideaId, user_id: u });
    const idea = db.ideas.find((i) => i.id === ideaId);
    if (idea) {
      idea.votes = Math.max(0, idea.votes + (on ? 1 : -1));
      emit({ table: "ideas", row: idea });
    }
    save(db);
  },

  async listSponsors() {
    return load().sponsors.filter((s) => s.active);
  },
  trackSponsor(sid, event) {
    const db = load();
    const s = db.sponsors.find((x) => x.id === sid);
    if (!s) return;
    if (event === "impression") s.impressions += 1;
    else s.clicks += 1;
    save(db);
  },
  async createSponsorInquiry(input) {
    const db = load();
    db.inquiries.unshift({ ...input, id: id(), status: "new", created_at: new Date().toISOString() });
    save(db);
  },

  async deleteMessage(mid) {
    const u = requireUid();
    const db = load();
    const m = db.messages.find((x) => x.id === mid);
    if (!m || m.deleted_at) return;
    const own = m.user_id === u;
    if (!own && !db.profiles[u]?.is_admin) throw new PinoutError("admin_only");
    if (!own) logBreaker(db, m.user_id, "removed", { by: u, excerpt: m.body.slice(0, 140), room_id: m.room_id });
    Object.assign(m, { deleted_at: new Date().toISOString(), body: "", attachment: null, data: own ? { self_deleted: true } : {} });
    save(db);
    emit({ table: "messages", row: m });
  },
  async adminBanUser(userId, ban) {
    const db = load();
    const p = db.profiles[userId];
    if (!p) return;
    p.banned_at = ban ? new Date().toISOString() : null;
    logBreaker(db, userId, ban ? "banned" : "unbanned", { by: uid() });
    save(db);
    emit({ table: "profiles", row: p });
  },
  async adminListInquiries() {
    return load().inquiries;
  },
  async adminApproveInquiry(iid) {
    const db = load();
    const q = db.inquiries.find((x) => x.id === iid);
    if (!q) return;
    q.status = "approved";
    db.sponsors.push({
      id: id(),
      name: q.tool_name,
      url: q.url,
      description: q.pitch.slice(0, 65),
      icon_url: null,
      active: true,
      impressions: 0,
      clicks: 0,
    });
    save(db);
  },
  async adminSetIdeaStatus(iid, status) {
    const db = load();
    const idea = db.ideas.find((x) => x.id === iid);
    if (!idea) return;
    idea.status = status;
    save(db);
    emit({ table: "ideas", row: idea });
  },
  async adminListSponsors() {
    return load().sponsors;
  },
  async adminSetSponsorFeatured(sid, featured) {
    const db = load();
    const s = db.sponsors.find((x) => x.id === sid);
    if (s) s.featured = featured;
    save(db);
  },
  async adminSetSponsorActive(sid, active) {
    const db = load();
    const s = db.sponsors.find((x) => x.id === sid);
    if (s) s.active = active;
    save(db);
  },

  async getProfileStats(userId, since) {
    const db = load();
    const t = since ? since.getTime() : -Infinity;
    const after = (iso: string) => new Date(iso).getTime() >= t;
    const mine = db.messages.filter((m) => m.user_id === userId);
    const mineIds = new Set(mine.map((m) => m.id));
    const stampCounts = new Map<string, number>();
    db.reactions
      .filter((r) => mineIds.has(r.message_id))
      .filter((r) => after(db.messages.find((m) => m.id === r.message_id)!.created_at))
      .forEach((r) => stampCounts.set(r.stamp, (stampCounts.get(r.stamp) || 0) + 1));
    const top = [...stampCounts.entries()].sort((a, b) => b[1] - a[1])[0];
    const roomCounts = new Map<string, number>();
    mine.filter((m) => after(m.created_at)).forEach((m) => roomCounts.set(m.room_id, (roomCounts.get(m.room_id) || 0) + 1));
    const home = [...roomCounts.entries()].sort((a, b) => b[1] - a[1])[0];
    const focus = db.sprints
      .filter((s) => new Date(s.ends_at).getTime() <= Date.now() && after(s.ends_at))
      .filter((s) => db.sprint_participants.some((p) => p.sprint_id === s.id && p.user_id === userId))
      .reduce((a, s) => a + s.minutes, 0);
    return {
      ships: mine.filter((m) => m.kind === "ship" && !m.deleted_at && after(m.created_at)).length,
      focus_minutes: focus,
      prompts_copied: db.prompt_copies.filter((c) => mineIds.has(c.message_id) && c.user_id !== userId && after(c.created_at))
        .length,
      top_stamp: top ? { stamp: top[0] as Reaction["stamp"], count: top[1] } : null,
      home_room: home ? db.rooms.find((r) => r.id === home[0])?.slug ?? null : null,
    };
  },
  async getLinkPreview(url) {
    try {
      const res = await fetch(`/api/unfurl?url=${encodeURIComponent(url)}`);
      if (res.ok) return await res.json();
    } catch {}
    try {
      return { url, title: null, description: null, domain: new URL(url).hostname.replace(/^www\./, "") };
    } catch {
      return null;
    }
  },

  async listFollowing() {
    const u = uid();
    return u ? load().follows.filter((f) => f.follower_id === u).map((f) => f.followee_id) : [];
  },
  async setFollow(userId, on) {
    const u = requireUid();
    if (userId === u) return;
    const db = load();
    db.follows = db.follows.filter((f) => !(f.follower_id === u && f.followee_id === userId));
    if (on) db.follows.push({ follower_id: u, followee_id: userId, created_at: new Date().toISOString() });
    save(db);
  },
  async followedActivity(ids) {
    const want = new Set(ids);
    const since = Date.now() - DAY;
    const recent = load().messages.filter((m) => want.has(m.user_id) && !m.deleted_at && new Date(m.created_at).getTime() >= since);
    return { posts: recent.length, people: new Set(recent.map((m) => m.user_id)).size };
  },
  async sumUp() {
    const u = requireUid();
    const db = load();
    const want = new Set(db.follows.filter((f) => f.follower_id === u).map((f) => f.followee_id));
    const since = Date.now() - DAY;
    const messages = db.messages
      .filter((m) => want.has(m.user_id) && !m.deleted_at && new Date(m.created_at).getTime() >= since)
      .slice(-300)
      .map((m) => ({
        handle: db.profiles[m.user_id]?.handle ?? "someone",
        room: db.rooms.find((r) => r.id === m.room_id)?.slug ?? "lounge",
        kind: m.kind,
        body: describeForSummary(m),
        at: m.created_at,
      }));
    return callJson("/api/sumup", { messages });
  },

  async adminAddNote(body, roomId) {
    const u = requireUid();
    const db = load();
    if (!db.profiles[u]?.is_admin) throw new PinoutError("admin_only");
    const text = body.trim().slice(0, 2000);
    if (!text) throw new PinoutError("empty");
    const note: AdminNote = { id: id(), author_id: u, room_id: roomId, body: text, done: false, created_at: new Date().toISOString() };
    db.admin_notes.unshift(note);
    save(db);
    return note;
  },
  async adminListNotes() {
    return load().admin_notes;
  },
  async adminSetNoteDone(nid, done) {
    const db = load();
    const n = db.admin_notes.find((x) => x.id === nid);
    if (n) n.done = done;
    save(db);
  },
  async adminDeleteNote(nid) {
    const db = load();
    db.admin_notes = db.admin_notes.filter((x) => x.id !== nid);
    save(db);
  },
  async adminListBreakers() {
    return load().moderation_log;
  },
  adminListMentions: (handle) => demoBackend.listMentions(handle),
  async listMentions(handle) {
    const since = Date.now() - 7 * DAY;
    return load()
      .messages.filter((m) => !m.deleted_at && new Date(m.created_at).getTime() >= since && mentionsHandle(m.body, handle))
      .reverse()
      .slice(0, 100);
  },
  async adminDigest() {
    const db = load();
    const since = Date.now() - DAY;
    const fresh = (iso: string) => new Date(iso).getTime() >= since;
    const name = (uid: string | null) => (uid ? db.profiles[uid]?.handle ?? null : null);
    const me = db.profiles[requireUid()];
    const mentions = me?.handle ? await demoBackend.adminListMentions(me.handle) : [];
    const recent = db.messages.filter((m) => fresh(m.created_at) && !m.deleted_at);
    const input: AdminDigestInput = {
      notes: db.admin_notes.filter((n) => fresh(n.created_at)).map((n) => ({ body: n.body, at: n.created_at, done: n.done })),
      breakers: db.moderation_log
        .filter((b) => fresh(b.created_at))
        .map((b) => ({ kind: b.kind, who: name(b.user_id), detail: String(b.detail?.excerpt ?? b.detail?.name ?? ""), at: b.created_at })),
      mentions: mentions
        .filter((m) => fresh(m.created_at))
        .map((m) => ({ handle: name(m.user_id) ?? "someone", room: db.rooms.find((r) => r.id === m.room_id)?.slug ?? "", body: m.body, at: m.created_at })),
      ideas: db.ideas
        .filter((i) => i.status === "open")
        .map((i) => ({ kind: i.kind, title: i.title, pitch: i.pitch, votes: i.votes, at: i.created_at })),
      activity: {
        messages: recent.length,
        posters: new Set(recent.map((m) => m.user_id)).size,
        ships: recent.filter((m) => m.kind === "ship").length,
        new_members: Object.values(db.profiles).filter((p) => p.handle && fresh(p.created_at)).length,
      },
    };
    return callJson("/api/admin/digest", { input });
  },

  async adminSignupTimes() {
    return Object.values(load().profiles)
      .map((p) => p.created_at)
      .sort();
  },
  async requestRemoval(messageId, reason) {
    const db = load();
    const m = db.messages.find((x) => x.id === messageId && !x.deleted_at);
    if (!m || m.kind !== "studio") throw new PinoutError("not_found");
    const u = requireUid();
    if (db.moderation_log.some((r) => r.kind === "removal_request" && r.user_id === u && r.detail?.message_id === messageId)) return;
    logBreaker(db, u, "removal_request", { message_id: messageId, room_id: m.room_id, author_id: m.user_id, excerpt: reason.trim().slice(0, 300) || "No reason given" });
    save(db);
  },
  reportBreaker(kind, excerpt, roomId) {
    if (!BREAKER_CODES.has(kind)) return;
    const db = load();
    logBreaker(db, uid(), kind, { excerpt: excerpt.slice(0, 140), room_id: roomId });
    save(db);
  },

  connect(userId, h): RealtimeConnection {
    const tab = id();
    const tabs = new Map<string, { state: PresenceState; at: number }>();
    let mine: PresenceState | null = null;
    const ch = wire();

    const publish = () => {
      const now = Date.now();
      for (const [k, v] of tabs) if (now - v.at > 12_000) tabs.delete(k);
      const byUser = new Map<string, PresenceState>();
      BOT_PRESENCE.forEach((b) => byUser.set(b.user_id, b));
      for (const v of tabs.values()) byUser.set(v.state.user_id, v.state);
      if (mine) byUser.set(userId, mine);
      h.onPresence([...byUser.values()]);
    };

    const onWire = (w: Wire) => {
      if (w.kind === "change") h.onChange(w.event);
      else if (w.kind === "broadcast") h.onBroadcast(w.event);
      else if (w.kind === "presence") {
        if (w.tab !== tab) {
          tabs.set(w.tab, { state: w.state, at: w.at });
          publish();
        }
      } else if (w.kind === "presence-leave") {
        tabs.delete(w.tab);
        publish();
      }
    };
    listeners.add(onWire);

    const beat = () => {
      if (mine) ch?.postMessage({ kind: "presence", tab, state: mine, at: Date.now() } satisfies Wire);
      publish();
    };
    const heartbeat = window.setInterval(beat, 4000);

    // Occasional bot typing so room LEDs pulse in the demo.
    const botTyping = window.setInterval(() => {
      const b = BOT_PRESENCE.filter((p) => !p.idle)[Math.floor(Math.random() * 3)];
      if (b?.room_id) h.onBroadcast({ type: "typing", user_id: b.user_id, room_id: b.room_id });
    }, 9000);

    const leave = () => ch?.postMessage({ kind: "presence-leave", tab } satisfies Wire);
    window.addEventListener("pagehide", leave);

    return {
      track(state) {
        mine = state;
        beat();
      },
      send(event) {
        ch?.postMessage({ kind: "broadcast", event } satisfies Wire);
      },
      close() {
        leave();
        listeners.delete(onWire);
        window.clearInterval(heartbeat);
        window.clearInterval(botTyping);
        window.removeEventListener("pagehide", leave);
      },
    };
  },
};

const pendingAttachments = new Map<string, Message["attachment"] & object>();

/**
 * Demo Drop to Chat: hand the chat an image the studio already has (a mock SVG
 * as a data URL). Mirrors the server's re-scan with the demo's filename rule.
 */
export function addDemoAttachment(a: { url: string; name: string; mime: string; size: number }) {
  if (/nsfw/i.test(a.name)) throw new PinoutError("nsfw");
  const att = { id: id(), ...a };
  pendingAttachments.set(att.id, att);
  return att;
}

/** Reset the local demo board (used by the tiny reset link in demo mode). */
export function resetDemo() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(UID_KEY);
}
