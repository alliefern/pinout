export type Stamp = "hype" | "relatable" | "smart" | "cooking" | "shipped";
export type MessageKind = "text" | "ship" | "prompt" | "poll" | "feedback" | "studio";
export type CardTheme =
  | "plain"
  | "cherry"
  | "cornsnake"
  | "wildflowers"
  | "evergreens"
  | "moss"
  | "nightsky"
  | "1990s"
  | "2000s"
  | "rainbow"
  | "progress"
  | "trans"
  | "bi"
  | "lesbian"
  | "pan"
  | "nonbinary"
  | "ace"
  | "queer";

export type Socials = Partial<
  Record<"site" | "instagram" | "threads" | "facebook" | "x" | "youtube" | "linkedin" | "github", string>
>;

export type AvatarFrame =
  | "none"
  | "signal"
  | "glass"
  | "chrome"
  | "lace"
  | "aurora"
  | "sunset"
  | "mint"
  | "blush"
  | "rainbow"
  | "founding";
export type ProfileAccent = "blue" | "sky" | "lilac" | "rose" | "amber" | "gold" | "graphite";

export interface Profile {
  id: string;
  pin: number;
  handle: string | null;
  country: string | null;
  timezone: string | null;
  avatar_url: string | null;
  status: string;
  wiring_note: string | null;
  wiring_note_at: string | null;
  stack_tags: string[];
  socials: Socials;
  card_theme: CardTheme;
  /** up to 200 characters, shown on the profile and hover card */
  bio?: string | null;
  /** optional, up to 24 characters, e.g. "she/her" */
  pronouns?: string | null;
  /** custom header photo for the card and profile; fades into the card color */
  header_url?: string | null;
  /** full-page background photo on the profile page */
  page_bg_url?: string | null;
  /** personal: a heavily faded photo behind your own chat panel */
  chat_bg_url?: string | null;
  /** custom profile accent (#rrggbb); overrides profile_accent when set */
  accent_color?: string | null;
  /** personal chat accent (#rrggbb): your bubbles and highlights */
  chat_accent?: string | null;
  avatar_frame?: AvatarFrame;
  profile_accent?: ProfileAccent;
  /** personal: the mouse cursor you see across the site (a preset from lib/cursors.ts) */
  cursor?: string;
  is_admin: boolean;
  banned_at: string | null;
  last_seen_at: string | null;
  created_at: string;
}

export interface Room {
  id: string;
  slug: string;
  description: string;
  position: number;
  /** "feedback" rooms only accept /feedback cards */
  /** "feedback": cards only. "announce": everyone reads, only admins post. */
  mode?: "chat" | "feedback" | "announce";
}

export interface Attachment {
  id: string;
  url: string;
  name: string;
  mime: string;
  size: number;
}

export interface FeedbackData {
  url: string;
  domain?: string;
  title?: string;
  description?: string;
  image?: string;
}

export interface FeedbackRating {
  message_id: string;
  user_id: string;
  stars: number;
}

export interface FeedbackNote {
  id: string;
  message_id: string;
  user_id: string;
  body: string;
  created_at: string;
}

/** A Character Builder image dropped into chat: the milestone or prompt title, and the prompt if shared. */
export interface StudioData {
  label: string;
  prompt?: string;
  app?: "characters";
}

export interface PollData {
  question: string;
  options: string[];
}

export interface Message {
  id: string;
  room_id: string;
  user_id: string;
  kind: MessageKind;
  body: string;
  data: Partial<PollData> & Partial<FeedbackData> & Partial<StudioData> & Record<string, unknown>;
  reply_to: string | null;
  attachment: Attachment | null;
  deleted_at: string | null;
  created_at: string;
  /** "I'm stuck": when it was flagged, when it was solved, and who helped */
  stuck_at?: string | null;
  unstuck_at?: string | null;
  unstuck_by?: string[] | null;
}

export interface Reaction {
  message_id: string;
  user_id: string;
  stamp: Stamp;
}

export interface PollVote {
  message_id: string;
  user_id: string;
  option_index: number;
}

export interface Sprint {
  id: string;
  room_id: string;
  created_by: string;
  minutes: number;
  ends_at: string;
  created_at: string;
  participants: string[];
}

export interface Idea {
  id: string;
  kind: "room" | "feature";
  title: string;
  pitch: string;
  user_id: string;
  status: "open" | "shipped";
  votes: number;
  created_at: string;
}

export interface Sponsor {
  id: string;
  name: string;
  url: string;
  description: string;
  icon_url: string | null;
  active: boolean;
  impressions: number;
  clicks: number;
  /** Mainboard sponsors are named on the homepage */
  featured?: boolean;
  /** our own product filling the spot: labeled OURS, not AD */
  house?: boolean;
}

export type SponsorPackage = "launch_week" | "signal" | "mainboard";

export interface SponsorInquiry {
  id: string;
  tool_name: string;
  url: string;
  pitch: string;
  email: string;
  package?: SponsorPackage | null;
  notes?: string | null;
  status: "new" | "approved" | "declined";
  created_at: string;
}

export interface ProfileStats {
  ships: number;
  focus_minutes: number;
  prompts_copied: number;
  top_stamp: { stamp: Stamp; count: number } | null;
  home_room: string | null;
}

export type PromptCategory = "coding" | "writing" | "research" | "design" | "agents" | "marketing" | "data" | "productivity" | "other";

/** A /prompt card that passed the safety check and lives in the library. */
export interface LibraryPrompt {
  id: string;
  message_id: string;
  user_id: string;
  title: string;
  body: string;
  category: PromptCategory;
  created_at: string;
  copies: number;
  copies_week: number;
  status?: "live" | "review" | "removed";
  review_note?: string | null;
}

/** One entry on a profile's build log. */
export type BuildLogEntry =
  | { kind: "ship" | "feedback"; at: string; message: Message }
  | { kind: "checkin"; at: string; id: string; note: string };

export interface LinkPreview {
  url: string;
  title: string | null;
  description: string | null;
  domain: string;
  image?: string | null;
}

/** Live presence, one entry per connected user (last tab wins). */
export interface PresenceState {
  user_id: string;
  room_id: string | null;
  idle: boolean;
  /**
   * The shell tool you're in when you're not looking at chat ("characters",
   * "prompts", ...). room_id keeps your last chat room so you stay on its roster
   * and LED. Missing or null means you're in chat (older tabs never send it).
   */
  app?: string | null;
}

/** Ephemeral events broadcast over realtime. Never written to the database. */
export type BroadcastEvent =
  | { type: "typing"; user_id: string; room_id: string }
  | { type: "enter"; user_id: string; room_id: string }
  | { type: "leave"; user_id: string; room_id: string };

export type ChangeEvent =
  | { table: "messages"; row: Message }
  | { table: "reactions"; row: Reaction; deleted?: boolean }
  | { table: "poll_votes"; row: PollVote; deleted?: boolean }
  | { table: "sprints"; row: Sprint }
  | { table: "profiles"; row: Profile }
  | { table: "ideas"; row: Idea }
  | { table: "feedback_ratings"; row: FeedbackRating; deleted?: boolean }
  | { table: "feedback_notes"; row: FeedbackNote; deleted?: boolean };

/* ---------- follows + Sum up ---------- */
export interface SumUpPerson {
  handle: string;
  summary: string;
}
export interface SumUpResult {
  /** nobody you follow posted in the window */
  empty: boolean;
  /** false when the digest was built without the AI (no key, or the call failed) */
  ai: boolean;
  count: number;
  headline: string;
  people: SumUpPerson[];
  generated_at: string;
}
/** what the client sends in demo mode (no database for the server to read) */
export interface SumUpInputMessage {
  handle: string;
  room: string;
  kind: string;
  body: string;
  at: string;
}

/* ---------- admin ---------- */
export interface AdminNote {
  id: string;
  author_id: string | null;
  room_id: string | null;
  body: string;
  done: boolean;
  created_at: string;
}
export interface BreakerEvent {
  id: string;
  user_id: string | null;
  kind: string;
  detail: Record<string, unknown> | null;
  created_at: string;
}
export interface AdminDigest {
  empty: boolean;
  ai: boolean;
  headline: string;
  from_notes: string[];
  needs_you: string[];
  breakers: string[];
  pulse: string;
  generated_at: string;
}
export interface AdminDigestInput {
  notes: { body: string; at: string; done: boolean }[];
  breakers: { kind: string; who: string | null; detail: string; at: string }[];
  mentions: { handle: string; room: string; body: string; at: string }[];
  ideas: { kind: string; title: string; pitch: string; votes: number; at: string }[];
  activity: { messages: number; posters: number; ships: number; new_members: number };
}

/** A row on your profile page: square picture left, words right. */
export interface ProfileLink {
  id: string;
  user_id: string;
  position: number;
  title: string;
  note: string | null;
  url: string;
  /** from our own storage (scanned), never another site */
  image_url: string | null;
  created_at: string;
}

export type FeedKind = "youtube" | "blog";

/** The latest video or post, as the server read it. Pictures are copies in our storage. */
export interface ProfileFeedItem {
  title: string;
  url: string;
  video_id?: string;
  image_url?: string;
  published_at?: string;
  summary?: string;
  site?: string;
  author?: string;
}

export interface ProfileFeed {
  user_id: string;
  kind: FeedKind;
  source: string;
  item: ProfileFeedItem | null;
  fetched_at: string | null;
  refresh_after: string;
  updated_at: string;
}
