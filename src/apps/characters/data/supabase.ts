"use client";

import { getSupabase } from "@/lib/backend/supabase";
import { PinoutError, toPinoutError } from "@/lib/errors";
import { wallet } from "@/lib/wallet";
import { parseDna, defaultDna } from "../dna";
import { IMAGE_MODELS } from "../models";
import type { ChatReply } from "../chat";
import { announceStudio, withAccess, type Character, type Generation, type StudioClient, type StudioEntitlements, type Timeline, type TimelineNode } from "./types";

const SIGNED_SECONDS = 600;

async function api<T>(method: "POST" | "PATCH" | "DELETE" | "GET", url: string, body?: unknown): Promise<T> {
  const { data: auth } = await getSupabase().auth.getSession();
  const token = auth.session?.access_token;
  if (!token) throw new PinoutError("not_signed_in");
  const res = await fetch(url, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new PinoutError(json.code || "unknown", json.message || undefined);
  return json as T;
}

/** One round trip for a page of private images. */
async function sign(paths: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const list = [...new Set(paths.filter(Boolean))];
  if (!list.length) return out;
  const { data, error } = await getSupabase().storage.from("studio").createSignedUrls(list, SIGNED_SECONDS);
  if (error) throw toPinoutError(error);
  for (const d of data ?? []) if (d.path && d.signedUrl) out.set(d.path, d.signedUrl);
  return out;
}

type GenRow = Omit<Generation, "url" | "mime"> & { assets: { storage_path: string; mime: string } | null };
const toGen = (r: GenRow, urls: Map<string, string>): Generation => {
  const { assets, ...rest } = r;
  return { ...rest, est_cost_usd: Number(rest.est_cost_usd), url: assets ? urls.get(assets.storage_path) ?? null : null, mime: assets?.mime ?? null };
};

const sb = () => getSupabase();
const check = <T>(r: { data: T; error: unknown }) => {
  if (r.error) throw toPinoutError(r.error);
  return r.data;
};

export const supabaseStudio: StudioClient = {
  mode: "supabase",

  async entitlements() {
    const ent = check(await sb().rpc("my_entitlements").single<StudioEntitlements>());
    if (!ent) throw new PinoutError("unknown");
    return ent;
  },

  async listCharacters() {
    const [ent, rows] = await Promise.all([
      this.entitlements(),
      sb().from("characters").select("id, name, dna, created_at, seq").order("seq").then(check),
    ]);
    const ids = (rows as { id: string }[]).map((r) => r.id);
    if (!ids.length) return [];
    // covers: newest finished image per character, else the first reference
    const [gens, refs] = await Promise.all([
      sb().from("generations").select("character_id, assets(storage_path)").in("character_id", ids).eq("status", "succeeded").order("created_at", { ascending: false }).limit(200).then(check),
      sb().from("character_refs").select("character_id, position, assets(storage_path)").in("character_id", ids).order("position").then(check),
    ]);
    const cover = new Map<string, string>();
    for (const g of [...(gens as unknown as { character_id: string; assets: { storage_path: string } | null }[]), ...(refs as unknown as { character_id: string; assets: { storage_path: string } | null }[])]) {
      if (g.assets && !cover.has(g.character_id)) cover.set(g.character_id, g.assets.storage_path);
    }
    const urls = await sign([...cover.values()]);
    return withAccess(rows as { id: string; name: string; dna: unknown; created_at: string }[], ent.max_characters).map((r) => {
      const dna = parseDna(r.dna);
      return { id: r.id, name: r.name, created_at: r.created_at, access: r.access, dna: dna.ok ? dna.dna : defaultDna(), cover: urls.get(cover.get(r.id) ?? "") ?? null } satisfies Character;
    });
  },

  async createCharacter(name, dna) {
    const { character } = await api<{ character: { id: string; name: string; created_at: string } }>("POST", "/api/apps/characters/characters", { name, dna });
    announceStudio();
    return { ...character, dna, access: "edit", cover: null };
  },
  async saveDna(id, dna) {
    await api("PATCH", "/api/apps/characters/characters", { id, dna });
    announceStudio();
  },
  async rename(id, name) {
    check(await sb().rpc("rename_character", { p_character: id, p_name: name }));
    announceStudio();
  },
  async deleteCharacter(id) {
    await api("DELETE", `/api/apps/characters/characters?id=${encodeURIComponent(id)}`);
    announceStudio();
  },

  async hasConsent() {
    const rows = check(await sb().from("app_consents").select("consent").eq("consent", "reference_photos"));
    return (rows ?? []).length > 0;
  },
  async giveConsent() {
    await api("POST", "/api/apps/characters/consent");
  },
  async listRefs(characterId) {
    const rows = check(await sb().from("character_refs").select("id, character_id, locked, position, portrait, assets(storage_path)").eq("character_id", characterId).order("position")) as unknown as {
      id: string; character_id: string; locked: boolean; position: number; portrait: boolean; assets: { storage_path: string } | null;
    }[];
    const urls = await sign(rows.map((r) => r.assets?.storage_path ?? ""));
    return rows.map((r, i) => ({ id: r.id, character_id: r.character_id, locked: r.locked, position: r.position, portrait: r.portrait, name: r.portrait ? "Reference portrait" : `Reference ${i + 1}`, url: urls.get(r.assets?.storage_path ?? "") ?? "" }));
  },
  async addRef(characterId, file) {
    const { data: auth } = await sb().auth.getSession();
    const uid = auth.session?.user.id;
    if (!uid) throw new PinoutError("not_signed_in");
    // same road as chat uploads: quarantine first, the server checks and moves it
    const path = `${uid}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, "_").slice(-60)}`;
    const up = await sb().storage.from("quarantine").upload(path, file, { contentType: file.type, upsert: false });
    if (up.error) throw toPinoutError(up.error);
    await api("POST", "/api/apps/characters/refs", { characterId, path, name: file.name });
    announceStudio();
  },
  async setLocked(refId, locked) {
    check(await sb().rpc("set_ref_locked", { p_ref: refId, p_locked: locked }));
    announceStudio();
  },
  async deleteRef(refId) {
    await api("DELETE", `/api/apps/characters/refs?id=${encodeURIComponent(refId)}`);
    announceStudio();
  },

  async listTimelines(characterId) {
    const rows = check(
      await sb().from("timelines").select("id, character_id, title, pitch, model, created_at, timeline_nodes(id, timeline_id, position, title, beat, wardrobe, prompts)").eq("character_id", characterId).order("created_at", { ascending: false }),
    ) as unknown as (Omit<Timeline, "nodes"> & { timeline_nodes: TimelineNode[] })[];
    return rows.map(({ timeline_nodes, ...t }) => ({ ...t, nodes: [...timeline_nodes].sort((a, b) => a.position - b.position) }));
  },
  async createTimeline(characterId, pitch, brief) {
    await wallet.run("characters", "timeline", (idem) => api("POST", "/api/apps/characters/timelines", { characterId, pitch, brief, idem }));
    announceStudio();
  },
  async addNode(timelineId, node) {
    check(await sb().rpc("add_node", { p_timeline: timelineId, p_title: node.title, p_beat: node.beat, p_prompts: node.prompts }));
    announceStudio();
  },
  async chat(characterId, messages) {
    return api<ChatReply & { left: number | null }>("POST", "/api/apps/characters/chat", { characterId, messages });
  },
  async editNode(nodeId, patch) {
    check(await sb().rpc("edit_node", { p_node: nodeId, p_title: patch.title ?? null, p_prompt_id: patch.promptId ?? null, p_prompt_text: patch.promptText ?? null }));
    announceStudio();
  },
  async reorderNodes(timelineId, order) {
    check(await sb().rpc("reorder_nodes", { p_timeline: timelineId, p_order: order }));
    announceStudio();
  },
  async deleteNode(nodeId) {
    check(await sb().rpc("delete_node", { p_node: nodeId }));
    announceStudio();
  },
  async regenerateNode(nodeId) {
    await wallet.run("characters", "timeline", (idem) => api("POST", "/api/apps/characters/nodes", { nodeId, idem }));
    announceStudio();
  },

  async generate(req) {
    const { generation } = await wallet.run("characters", IMAGE_MODELS[req.tier].action, (idem) =>
      api<{ generation: GenRow }>("POST", "/api/apps/characters/generate", { ...req, idem }),
    );
    return { ...generation, est_cost_usd: Number(generation.est_cost_usd), url: null, mime: null };
  },
  async poll(id) {
    const { generation } = await api<{ generation: Omit<GenRow, "assets"> & { asset_id: string | null } }>("GET", `/api/apps/characters/generations/${id}`);
    if (generation.status === "failed" || generation.status === "refunded" || generation.status === "succeeded") {
      // the wallet changed (a refund) or the image is ready: re-read the row with its asset
      const row = check(await sb().from("generations").select("*, assets(storage_path, mime)").eq("id", id).single()) as unknown as GenRow;
      const urls = await sign(row.assets ? [row.assets.storage_path] : []);
      return toGen(row, urls);
    }
    return { ...generation, est_cost_usd: Number(generation.est_cost_usd), url: null, mime: null } as Generation;
  },
  async listGenerations(characterId) {
    const rows = check(await sb().from("generations").select("*, assets(storage_path, mime)").eq("character_id", characterId).order("created_at", { ascending: false }).limit(120)) as unknown as GenRow[];
    const urls = await sign(rows.map((r) => r.assets?.storage_path ?? ""));
    return rows.map((r) => toGen(r, urls));
  },
  async deleteGeneration(id) {
    await api("DELETE", `/api/apps/characters/generations/${id}`);
    announceStudio();
  },
  async listPins(timelineId) {
    const rows = check(await sb().from("node_pins").select("node_id, generation_id, position, timeline_nodes!inner(timeline_id)").eq("timeline_nodes.timeline_id", timelineId)) as unknown as { node_id: string; generation_id: string; position: number }[];
    return rows.map(({ node_id, generation_id, position }) => ({ node_id, generation_id, position }));
  },
  async setPin(nodeId, generationId, pinned) {
    check(await sb().rpc("set_pin", { p_node: nodeId, p_generation: generationId, p_pinned: pinned }));
    announceStudio();
  },

  async dropToChat(generationId, opts) {
    const { room, roomId } = await api<{ room: string; roomId: string }>("POST", "/api/apps/characters/drop", { generationId, sharePrompt: opts.sharePrompt, room: opts.room });
    return { room, roomId };
  },
};
