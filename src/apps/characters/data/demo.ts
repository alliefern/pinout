"use client";

import { addDemoAttachment, demoBackend } from "@/lib/backend/demo";
import { PLANS } from "@/lib/billing/plans";
import { PinoutError } from "@/lib/errors";
import { wallet } from "@/lib/wallet";
import { cleanText, DNA_VERSION, parseDna, type Dna } from "../dna";
import { IMAGE_MODELS, MOCK_MODEL_KEY } from "../models";
import { checkScenePrompt, PORTRAIT_SCENE, SCENE_MAX } from "../prompt";
import { mockImageProvider, mockImageSvg, mockStructuredProvider, svgDataUrl } from "@/lib/ai/providers/mock";
import { briefProblem, cleanBrief, PITCH_MAX, storyRequest } from "../story";
import { chatProblem, chatRequest, cleanMessages } from "../chat";
import { announceStudio, withAccess, type Generation, type Pin, type StudioClient, type StudioEntitlements, type TimelineNode } from "./types";

/**
 * Demo mode: the whole studio in this browser, no server. Same rules as the
 * database (slots, ref caps, the one free timeline, adults-only prompt check),
 * the demo wallet charges and refunds, and the mock AI draws SVG cards.
 * References are shrunk to small JPEGs so localStorage doesn't fill up.
 *
 * To exercise refunds: localStorage["goneshipping-mock-fail-rate"] = "1".
 */

type Store = {
  v: 1;
  consent: boolean;
  characters: { id: string; name: string; dna: Dna; dna_version: number; created_at: string }[];
  refs: { id: string; character_id: string; locked: boolean; position: number; url: string; name: string; portrait?: boolean }[];
  timelines: { id: string; character_id: string; title: string; pitch: string; model: string; created_at: string }[];
  nodes: TimelineNode[];
  generations: Generation[];
  pins: Pin[];
};

const empty = (): Store => ({ v: 1, consent: false, characters: [], refs: [], timelines: [], nodes: [], generations: [], pins: [] });
const keyFor = (uid: string) => `goneshipping-demo-studio-v1:${uid}`;

async function me() {
  const uid = await demoBackend.getUserId();
  if (!uid) throw new PinoutError("not_signed_in");
  return uid;
}
function read(uid: string): Store {
  try {
    const raw = localStorage.getItem(keyFor(uid));
    return raw ? { ...empty(), ...JSON.parse(raw) } : empty();
  } catch {
    return empty();
  }
}
function write(uid: string, s: Store) {
  try {
    localStorage.setItem(keyFor(uid), JSON.stringify(s));
  } catch {
    throw new PinoutError("too_large", "The demo's local storage is full. Delete a character or some images.");
  }
}
async function change<T>(fn: (s: Store) => T): Promise<T> {
  const uid = await me();
  const s = read(uid);
  const out = fn(s);
  write(uid, s);
  announceStudio();
  return out;
}
const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function ent(): Promise<StudioEntitlements> {
  const w = await wallet.ensure().catch(() => null);
  const plan = PLANS[w?.plan ?? "free"] ?? PLANS.free;
  const e = plan.entitlements;
  return {
    plan: plan.id,
    max_characters: e.maxCharacters,
    max_timelines_per_character: e.maxTimelinesPerCharacter,
    max_nodes: e.maxNodes,
    max_reference_photos: e.maxReferencePhotos,
    max_locked_refs: e.maxLockedRefs,
    concurrent_jobs: e.concurrentJobs,
    daily_generations: e.dailyGenerations,
  };
}

function requireEdit(s: Store, e: StudioEntitlements, characterId: string) {
  const i = s.characters.findIndex((c) => c.id === characterId);
  if (i < 0) throw new PinoutError("not_found");
  if (e.max_characters !== null && i >= e.max_characters) throw new PinoutError("slot_limit");
  return s.characters[i];
}
function rules(text: string, max = SCENE_MAX) {
  const why = checkScenePrompt(text, max);
  if (why) throw new PinoutError("bad_prompt", why);
}

/** Shrink a photo to a small JPEG data URL. Also proves it's an image the browser can decode. */
async function shrink(file: File, max = 384): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new PinoutError("bad_type");
  if (file.size > 10 * 1024 * 1024) throw new PinoutError("too_large");
  const bmp = await createImageBitmap(file).catch(() => {
    throw new PinoutError("bad_type");
  });
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.8);
}

const failRate = () => Number(typeof localStorage !== "undefined" ? localStorage.getItem("goneshipping-mock-fail-rate") ?? 0 : 0) || 0;

export const demoStudio: StudioClient = {
  mode: "demo",
  entitlements: ent,

  async listCharacters() {
    const s = read(await me());
    const e = await ent();
    return withAccess(s.characters, e.max_characters).map((c) => ({
      id: c.id,
      name: c.name,
      dna: c.dna,
      created_at: c.created_at,
      access: c.access,
      cover: s.generations.find((g) => g.character_id === c.id && g.status === "succeeded")?.url ?? s.refs.find((r) => r.character_id === c.id)?.url ?? null,
    }));
  },
  async createCharacter(rawName, dna) {
    const name = cleanText(rawName).slice(0, 40);
    if (!name) throw new PinoutError("empty");
    rules(name, 40);
    const p = parseDna(dna);
    if (!p.ok) throw new PinoutError("bad_dna");
    if (p.dna.signature.extra) rules(p.dna.signature.extra);
    const e = await ent();
    return change((s) => {
      if (e.max_characters !== null && s.characters.length >= e.max_characters) throw new PinoutError("slot_limit");
      const c = { id: id(), name, dna: p.dna, dna_version: DNA_VERSION, created_at: now() };
      s.characters.push(c);
      return { ...c, access: "edit" as const, cover: null };
    });
  },
  async saveDna(characterId, dna) {
    const p = parseDna(dna);
    if (!p.ok) throw new PinoutError("bad_dna");
    if (p.dna.signature.extra) rules(p.dna.signature.extra);
    const e = await ent();
    await change((s) => {
      requireEdit(s, e, characterId).dna = p.dna;
    });
  },
  async rename(characterId, raw) {
    const name = cleanText(raw).slice(0, 40);
    if (!name) throw new PinoutError("empty");
    rules(name, 40);
    await change((s) => {
      const c = s.characters.find((x) => x.id === characterId);
      if (!c) throw new PinoutError("not_found");
      c.name = name;
    });
  },
  async deleteCharacter(characterId) {
    await change((s) => {
      const tl = new Set(s.timelines.filter((t) => t.character_id === characterId).map((t) => t.id));
      const nodes = new Set(s.nodes.filter((n) => tl.has(n.timeline_id)).map((n) => n.id));
      s.characters = s.characters.filter((c) => c.id !== characterId);
      s.refs = s.refs.filter((r) => r.character_id !== characterId);
      s.timelines = s.timelines.filter((t) => !tl.has(t.id));
      s.nodes = s.nodes.filter((n) => !nodes.has(n.id));
      s.generations = s.generations.filter((g) => g.character_id !== characterId);
      s.pins = s.pins.filter((p) => !nodes.has(p.node_id));
    });
  },

  async hasConsent() {
    return read(await me()).consent;
  },
  async giveConsent() {
    await change((s) => {
      s.consent = true;
    });
  },
  async listRefs(characterId) {
    return read(await me())
      .refs.filter((r) => r.character_id === characterId)
      .sort((a, b) => a.position - b.position)
      .map((r) => ({ ...r, portrait: Boolean(r.portrait), name: r.portrait ? "Reference portrait" : r.name }));
  },
  async addRef(characterId, file) {
    const e = await ent();
    const s0 = read(await me());
    if (!s0.consent) throw new PinoutError("needs_consent");
    requireEdit(s0, e, characterId);
    if (/nsfw/i.test(file.name)) throw new PinoutError("nsfw"); // the demo scanner's rule
    const url = await shrink(file);
    await change((s) => {
      const mine = s.refs.filter((r) => r.character_id === characterId);
      if (mine.length >= e.max_reference_photos) throw new PinoutError("too_many_refs");
      s.refs.push({ id: id(), character_id: characterId, locked: mine.filter((r) => r.locked).length < e.max_locked_refs, position: mine.length, url, name: file.name.slice(0, 80) });
    });
  },
  async setLocked(refId, locked) {
    const e = await ent();
    await change((s) => {
      const r = s.refs.find((x) => x.id === refId);
      if (!r) throw new PinoutError("not_found");
      if (locked && s.refs.filter((x) => x.character_id === r.character_id && x.locked && x.id !== refId).length >= e.max_locked_refs) throw new PinoutError("too_many_refs");
      r.locked = locked;
    });
  },
  async deleteRef(refId) {
    await change((s) => {
      s.refs = s.refs.filter((r) => r.id !== refId);
    });
  },

  async listTimelines(characterId) {
    const s = read(await me());
    return s.timelines
      .filter((t) => t.character_id === characterId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((t) => ({ ...t, nodes: s.nodes.filter((n) => n.timeline_id === t.id).sort((a, b) => a.position - b.position) }));
  },
  async createTimeline(characterId, rawPitch, rawBrief) {
    const pitch = cleanText(rawPitch).slice(0, PITCH_MAX);
    rules(pitch, PITCH_MAX);
    const brief = cleanBrief(rawBrief);
    const why = briefProblem(brief);
    if (why) throw new PinoutError("bad_prompt", why);
    const e = await ent();
    const s0 = read(await me());
    const ch = requireEdit(s0, e, characterId);
    if (e.max_timelines_per_character !== null && s0.timelines.filter((t) => t.character_id === characterId).length >= e.max_timelines_per_character) throw new PinoutError("timeline_limit");
    await wallet.run("characters", "timeline", async () => {
      const plan = await mockStructuredProvider().generateStructured(storyRequest({ name: ch.name, pitch, maxNodes: e.max_nodes, brief }));
      await change((s) => {
        const t = { id: id(), character_id: characterId, title: plan.title, pitch, model: `mock:${MOCK_MODEL_KEY}`, created_at: now() };
        s.timelines.push(t);
        plan.nodes.slice(0, e.max_nodes).forEach((n, i) =>
          s.nodes.push({ id: id(), timeline_id: t.id, position: i, title: n.title, beat: n.beat, wardrobe: n.wardrobe, prompts: n.prompts.map((text) => ({ id: id().slice(0, 8), text, edited: false })) }),
        );
      });
    });
  },
  async addNode(timelineId, node) {
    const title = cleanText(node.title).slice(0, 80);
    if (!title) throw new PinoutError("empty");
    rules(title, 80);
    const beat = cleanText(node.beat).slice(0, 600);
    if (beat) rules(beat, 600);
    const prompts = node.prompts.map((p) => cleanText(p)).filter(Boolean);
    if (prompts.length < 3 || prompts.length > 4) throw new PinoutError("bad_timeline");
    prompts.forEach((p) => rules(p));
    const e = await ent();
    await change((s) => {
      const t = s.timelines.find((x) => x.id === timelineId);
      if (!t) throw new PinoutError("not_found");
      requireEdit(s, e, t.character_id);
      const mine = s.nodes.filter((n) => n.timeline_id === timelineId);
      if (mine.length >= e.max_nodes) throw new PinoutError("node_limit");
      s.nodes.push({ id: id(), timeline_id: timelineId, position: mine.length, title, beat, wardrobe: "", prompts: prompts.map((text) => ({ id: id().slice(0, 8), text, edited: true })) });
    });
  },
  async editNode(nodeId, patch) {
    await change((s) => {
      const n = s.nodes.find((x) => x.id === nodeId);
      if (!n) throw new PinoutError("not_found");
      if (patch.title !== undefined) {
        const t = cleanText(patch.title).slice(0, 80);
        if (!t) throw new PinoutError("empty");
        n.title = t;
      }
      if (patch.promptId) {
        const p = n.prompts.find((x) => x.id === patch.promptId);
        if (!p) throw new PinoutError("not_found");
        const text = cleanText(patch.promptText ?? "");
        if (!text || text.length > SCENE_MAX) throw new PinoutError("empty");
        p.text = text;
        p.edited = true;
      }
    });
  },
  async reorderNodes(timelineId, order) {
    await change((s) => {
      order.forEach((nid, i) => {
        const n = s.nodes.find((x) => x.id === nid && x.timeline_id === timelineId);
        if (n) n.position = i;
      });
    });
  },
  async chat(characterId, raw) {
    const s = read(await me());
    const c = s.characters.find((x) => x.id === characterId);
    if (!c) throw new PinoutError("not_found");
    const messages = cleanMessages(raw);
    const why = chatProblem(messages);
    if (why) throw new PinoutError("bad_prompt", why);
    const reply = await mockStructuredProvider().generateStructured(chatRequest({ name: c.name, messages }));
    return { ...reply, left: null };
  },
  async deleteNode(nodeId) {
    await change((s) => {
      const n = s.nodes.find((x) => x.id === nodeId);
      if (!n) throw new PinoutError("not_found");
      s.nodes = s.nodes.filter((x) => x.id !== nodeId);
      s.pins = s.pins.filter((p) => p.node_id !== nodeId);
      s.generations.forEach((g) => g.node_id === nodeId && (g.node_id = null));
      s.nodes.filter((x) => x.timeline_id === n.timeline_id).sort((a, b) => a.position - b.position).forEach((x, i) => (x.position = i));
    });
  },
  async regenerateNode(nodeId) {
    const s0 = read(await me());
    const n = s0.nodes.find((x) => x.id === nodeId);
    const t = n && s0.timelines.find((x) => x.id === n.timeline_id);
    if (!n || !t) throw new PinoutError("not_found");
    const e = await ent();
    const ch = requireEdit(s0, e, t.character_id);
    await wallet.run("characters", "timeline", async () => {
      // the mock has one arc, so a fresh take is the next step's scenes
      const plan = await mockStructuredProvider().generateStructured(storyRequest({ name: ch.name, pitch: `${t.pitch} ${n.title}`, maxNodes: 6 }));
      const fresh = plan.nodes[(n.position + 1) % plan.nodes.length];
      await change((s) => {
        const x = s.nodes.find((y) => y.id === nodeId);
        if (!x) throw new PinoutError("not_found");
        x.beat = fresh.beat;
        x.wardrobe = fresh.wardrobe;
        x.prompts = fresh.prompts.map((text) => ({ id: id().slice(0, 8), text, edited: false }));
      });
    });
  },

  async generate(req) {
    const portrait = req.source === "portrait";
    if (portrait) req = { ...req, tier: "standard", nodeId: null, libraryPromptId: null };
    const scene = portrait ? PORTRAIT_SCENE : cleanText(req.scene).slice(0, SCENE_MAX);
    if (!portrait) rules(scene);
    const e = await ent();
    const s0 = read(await me());
    const ch = requireEdit(s0, e, req.characterId);
    const today = s0.generations.filter((g) => Date.now() - new Date(g.created_at).getTime() < 86_400_000 && g.status !== "refunded").length;
    if (today >= e.daily_generations) throw new PinoutError("daily_cap");
    const model = IMAGE_MODELS[req.tier];
    return wallet.run("characters", model.action, async () => {
      // the demo runs the job in the tab; the delay keeps the LEDs honest
      const adapter = mockImageProvider({ delayMs: 1200, failRate: failRate() });
      const job = { prompt: scene, refUrls: [], mockTitle: ch.name, mockCaption: scene };
      const rid = await adapter.submit(job);
      await sleep(1250);
      const st = await adapter.status(rid, job);
      if (st.state !== "done") throw new PinoutError("generation_failed");
      const g: Generation = {
        id: id(),
        character_id: ch.id,
        node_id: req.nodeId ?? null,
        prompt: scene,
        prompt_source: req.source,
        tier: req.tier,
        model_key: MOCK_MODEL_KEY,
        status: "succeeded",
        credits_spent: model.credits,
        est_cost_usd: 0,
        error: null,
        created_at: now(),
        url: svgDataUrl(mockImageSvg({ title: ch.name, prompt: scene })),
        mime: "image/svg+xml",
      };
      await change((s) => {
        s.generations.unshift(g);
        s.generations = s.generations.slice(0, 120);
        if (portrait) {
          // same rule as set_portrait_ref: replace the old portrait, lock it if there's room
          s.refs = s.refs.filter((r) => !(r.character_id === ch.id && r.portrait));
          const mine = s.refs.filter((r) => r.character_id === ch.id);
          if (mine.length < e.max_reference_photos) {
            const first = Math.min(0, ...mine.map((r) => r.position));
            s.refs.push({ id: id(), character_id: ch.id, locked: mine.filter((r) => r.locked).length < e.max_locked_refs, position: first - 1, url: g.url!, name: "Reference portrait", portrait: true });
          }
        }
      });
      return g;
    });
  },
  async poll(genId) {
    const g = read(await me()).generations.find((x) => x.id === genId);
    if (!g) throw new PinoutError("not_found");
    return g;
  },
  async listGenerations(characterId) {
    return read(await me()).generations.filter((g) => g.character_id === characterId);
  },
  async deleteGeneration(genId) {
    await change((s) => {
      s.generations = s.generations.filter((g) => g.id !== genId);
      s.pins = s.pins.filter((p) => p.generation_id !== genId);
    });
  },
  async listPins(timelineId) {
    const s = read(await me());
    const nodes = new Set(s.nodes.filter((n) => n.timeline_id === timelineId).map((n) => n.id));
    return s.pins.filter((p) => nodes.has(p.node_id));
  },
  async setPin(nodeId, generationId, pinned) {
    await change((s) => {
      const g = s.generations.find((x) => x.id === generationId && x.status === "succeeded");
      if (!g || !s.nodes.some((n) => n.id === nodeId)) throw new PinoutError("not_found");
      s.pins = s.pins.filter((p) => !(p.node_id === nodeId && p.generation_id === generationId));
      if (pinned) s.pins.push({ node_id: nodeId, generation_id: generationId, position: s.pins.filter((p) => p.node_id === nodeId).length });
    });
  },

  async dropToChat(generationId, opts) {
    const s = read(await me());
    const g = s.generations.find((x) => x.id === generationId && x.status === "succeeded");
    if (!g?.url) throw new PinoutError("not_found");
    const room = (await demoBackend.listRooms()).find((r) => r.slug === (opts.room ?? "artwork"));
    if (!room) throw new PinoutError("not_found");
    const node = g.node_id ? s.nodes.find((n) => n.id === g.node_id) : null;
    const label = (node?.title ?? g.prompt).slice(0, 80);
    const att = addDemoAttachment({ url: g.url, name: `${label}.svg`, mime: g.mime ?? "image/svg+xml", size: g.url.length });
    await demoBackend.postMessage({ roomId: room.id, kind: "studio", body: "", data: { label, ...(opts.sharePrompt ? { prompt: g.prompt } : {}) }, attachmentId: att.id });
    return { room: room.slug, roomId: room.id };
  },
};
