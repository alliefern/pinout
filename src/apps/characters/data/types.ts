import type { Dna } from "../dna";
import type { Tier } from "../models";
import type { StoryBrief } from "../story";
import type { ChatMessage, ChatReply } from "../chat";

export type StudioEntitlements = {
  plan: string;
  max_characters: number | null;
  max_timelines_per_character: number | null;
  max_nodes: number;
  max_reference_photos: number;
  max_locked_refs: number;
  concurrent_jobs: number;
  daily_generations: number;
};

export type Character = {
  id: string;
  name: string;
  dna: Dna;
  created_at: string;
  /** "view" when a downgraded plan has more characters than slots; the server enforces it too */
  access: "edit" | "view";
  /** a thumbnail: the newest finished image, else the first reference */
  cover: string | null;
};

/** portrait: the auto reference portrait, reshot when the DNA is saved. Removing it leaves the image in the Gallery. */
export type Ref = { id: string; character_id: string; locked: boolean; position: number; url: string; name: string; portrait: boolean };

export type NodePrompt = { id: string; text: string; edited: boolean };
export type TimelineNode = { id: string; timeline_id: string; position: number; title: string; beat: string; wardrobe: string; prompts: NodePrompt[] };
export type Timeline = { id: string; character_id: string; title: string; pitch: string; model: string; created_at: string; nodes: TimelineNode[] };

export type GenStatus = "queued" | "running" | "succeeded" | "failed" | "refunded";
export type Generation = {
  id: string;
  character_id: string;
  node_id: string | null;
  prompt: string;
  prompt_source: "node" | "library" | "custom" | "chat" | "portrait";
  tier: Tier;
  model_key: string;
  status: GenStatus;
  credits_spent: number;
  est_cost_usd: number;
  error: string | null;
  created_at: string;
  /** a short-lived URL for the finished image; null until it's done */
  url: string | null;
  mime: string | null;
};

export type Pin = { node_id: string; generation_id: string; position: number };

export type GenerateRequest = {
  characterId: string;
  scene: string;
  tier: Tier;
  source: Generation["prompt_source"];
  nodeId?: string | null;
  libraryPromptId?: string | null;
};

/** Everything the studio UI does. Supabase mode talks to Postgres and the API routes; demo mode keeps it all in this browser. */
export interface StudioClient {
  mode: "supabase" | "demo";
  entitlements(): Promise<StudioEntitlements>;

  listCharacters(): Promise<Character[]>;
  createCharacter(name: string, dna: Dna): Promise<Character>;
  saveDna(id: string, dna: Dna): Promise<void>;
  rename(id: string, name: string): Promise<void>;
  deleteCharacter(id: string): Promise<void>;

  hasConsent(): Promise<boolean>;
  giveConsent(): Promise<void>;
  listRefs(characterId: string): Promise<Ref[]>;
  addRef(characterId: string, file: File): Promise<void>;
  setLocked(refId: string, locked: boolean): Promise<void>;
  deleteRef(refId: string): Promise<void>;

  /** the character's timelines, newest first, with their nodes in order */
  listTimelines(characterId: string): Promise<Timeline[]>;
  /** the brief is the answers to the questions asked first; all optional */
  createTimeline(characterId: string, pitch: string, brief?: StoryBrief): Promise<void>;
  /** a milestone written by hand: free, no AI */
  addNode(timelineId: string, node: { title: string; beat: string; prompts: string[] }): Promise<void>;
  editNode(nodeId: string, patch: { title?: string; promptId?: string; promptText?: string }): Promise<void>;
  reorderNodes(timelineId: string, order: string[]): Promise<void>;
  deleteNode(nodeId: string): Promise<void>;
  regenerateNode(nodeId: string): Promise<void>;

  /** the prompt chat: free, capped per day, nothing stored. left is today's messages remaining (null in demo) */
  chat(characterId: string, messages: ChatMessage[]): Promise<ChatReply & { left: number | null }>;

  /** queue an image; poll() until it isn't queued or running */
  generate(req: GenerateRequest): Promise<Generation>;
  poll(id: string): Promise<Generation>;
  listGenerations(characterId: string): Promise<Generation[]>;
  deleteGeneration(id: string): Promise<void>;
  listPins(timelineId: string): Promise<Pin[]>;
  setPin(nodeId: string, generationId: string, pinned: boolean): Promise<void>;

  /** room is the slug (for copy), roomId is what chat reopens to */
  dropToChat(generationId: string, opts: { sharePrompt: boolean; room?: string }): Promise<{ room: string; roomId: string }>;
}

/** Fired when studio data changes, so the sidebar roster and the workspace stay in step. */
export const STUDIO_EVENT = "goneshipping:studio";
export const announceStudio = () => {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(STUDIO_EVENT));
};

/** Rank characters by creation order; past the plan's slot count they're view-only. */
export function withAccess<T extends { id: string }>(rows: T[], maxCharacters: number | null): (T & { access: "edit" | "view" })[] {
  return rows.map((r, i) => ({ ...r, access: maxCharacters === null || i < maxCharacters ? "edit" : "view" }));
}
