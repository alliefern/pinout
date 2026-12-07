import "server-only";
/**
 * fal.ai image provider, plain fetch over fal's queue API. No SDK: one less
 * dependency, and the queue is three calls. Read off fal's docs on December 7, 2026
 * (docs.fal.ai/model-apis/model-endpoints/queue):
 *
 *   submit  POST https://queue.fal.run/{endpoint}             -> { request_id, ... }
 *   status  GET  https://queue.fal.run/{owner/app}/requests/{id}/status
 *           -> { status: IN_QUEUE | IN_PROGRESS | COMPLETED, error?, error_type? }
 *   result  GET  https://queue.fal.run/{owner/app}/requests/{id}
 *   auth    Authorization: Key $FAL_KEY
 *
 * Status and result URLs use only owner/app ("fal-ai/flux-2"), never the full
 * endpoint path, which answers 405. Result image URLs are temporary, so the
 * studio copies the bytes into its own storage straight away (finalize.ts).
 */
import { PinoutError } from "@/lib/errors";
import type { ImageMime, ImageProvider, ImageRequest, ImageStatus } from "./types";

const QUEUE = "https://queue.fal.run";
const MAX_BYTES = 20 * 1024 * 1024;
const MIMES: ImageMime[] = ["image/png", "image/jpeg", "image/webp"];

export type FalConfig = {
  key: string;
  modelKey: string;
  editEndpoint: string;
  textEndpoint: string;
  maxRefs: number;
  input: (prompt: string, refUrls: string[]) => Record<string, unknown>;
  /** for tests */
  fetchImpl?: typeof fetch;
};

const appPath = (endpoint: string) => endpoint.split("/").slice(0, 2).join("/");

export function falImageProvider(cfg: FalConfig): ImageProvider {
  if (appPath(cfg.editEndpoint) !== appPath(cfg.textEndpoint)) throw new Error("fal edit and text endpoints must share owner/app");
  const f = cfg.fetchImpl ?? fetch;
  const headers = { Authorization: `Key ${cfg.key}`, "Content-Type": "application/json" };
  const base = (id: string) => `${QUEUE}/${appPath(cfg.editEndpoint)}/requests/${encodeURIComponent(id)}`;

  return {
    provider: "fal",
    modelKey: cfg.modelKey,

    async submit(req: ImageRequest) {
      const refs = req.refUrls.slice(0, cfg.maxRefs);
      const endpoint = refs.length ? cfg.editEndpoint : cfg.textEndpoint;
      const res = await f(`${QUEUE}/${endpoint}`, { method: "POST", headers, body: JSON.stringify(cfg.input(req.prompt, refs)), signal: AbortSignal.timeout(20_000) });
      if (!res.ok) {
        // 401/403: bad key; 402/429: out of balance or rate limited. Never log the key.
        console.error(`[fal] submit to ${endpoint} answered ${res.status}: ${(await res.text().catch(() => "")).slice(0, 300)}`);
        throw new PinoutError(res.status === 401 || res.status === 403 ? "ai_unavailable" : "generation_failed");
      }
      const body = (await res.json().catch(() => null)) as { request_id?: unknown } | null;
      if (!body || typeof body.request_id !== "string" || !body.request_id) throw new PinoutError("generation_failed");
      return body.request_id;
    },

    async status(id: string): Promise<ImageStatus> {
      const res = await f(`${base(id)}/status`, { headers, signal: AbortSignal.timeout(15_000) });
      if (res.status === 404) return { state: "failed", error: "fal_not_found" };
      // anything else unexpected is treated as a blip: finalize retries, then times out and refunds
      if (!res.ok) throw new Error(`fal status ${res.status}`);
      const s = (await res.json()) as { status?: string; error?: string; error_type?: string };
      if (s.status === "IN_QUEUE" || s.status === "IN_PROGRESS") return { state: "running" };
      if (s.status !== "COMPLETED") throw new Error(`fal status ${String(s.status)}`);
      if (s.error || s.error_type) return { state: "failed", error: `fal_${s.error_type ?? "error"}` };

      const out = await f(base(id), { headers, signal: AbortSignal.timeout(15_000) });
      if (!out.ok) {
        console.error(`[fal] result answered ${out.status}: ${(await out.text().catch(() => "")).slice(0, 300)}`);
        return { state: "failed", error: `fal_result_${out.status}` };
      }
      const r = (await out.json()) as { images?: { url?: string }[]; has_nsfw_concepts?: boolean[] };
      // FLUX's own checker returns a black image and flags it: that's a refusal, not a picture
      if (r.has_nsfw_concepts?.[0]) return { state: "failed", error: "nsfw" };
      const url = r.images?.[0]?.url;
      if (!url || !/^https:\/\//.test(url)) return { state: "failed", error: "fal_no_image" };

      const img = await f(url, { signal: AbortSignal.timeout(30_000) });
      if (!img.ok) throw new Error(`fal image download ${img.status}`);
      const mime = (img.headers.get("content-type") ?? "").split(";")[0].trim() as ImageMime;
      if (!MIMES.includes(mime)) return { state: "failed", error: "fal_bad_type" };
      const bytes = new Uint8Array(await img.arrayBuffer());
      if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) return { state: "failed", error: "fal_bad_size" };
      return { state: "done", bytes, mime };
    },
  };
}
