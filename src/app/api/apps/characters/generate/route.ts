import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/apps/server";
import { PinoutError } from "@/lib/errors";
import { isTier } from "@/apps/characters/models";
import { readJson, studioOpen, studioRequest, uuid } from "@/apps/characters/server/context";
import { startGeneration } from "@/apps/characters/server/generate";

export const runtime = "nodejs";

const SOURCES = new Set(["node", "library", "custom", "chat"]);

/**
 * Queue one image. The client sends ids, the scene text and a tier; the server
 * builds the real prompt from the character's DNA, attaches the locked
 * references, spends the credits and returns the queued job. Poll
 * /generations/<id> for the result.
 */
export async function POST(req: NextRequest) {
  if (!(await studioOpen())) return NextResponse.json({ code: "not_found" }, { status: 404 });
  try {
    const s = await studioRequest(req);
    const b = await readJson(req);
    const source = String(b.source ?? "custom");
    if (!SOURCES.has(source)) throw new PinoutError("bad_type");
    if (!isTier(b.tier)) throw new PinoutError("bad_type");
    const generation = await startGeneration(s, {
      characterId: uuid(b.characterId),
      scene: String(b.scene ?? ""),
      tier: b.tier,
      source: source as "node" | "library" | "custom" | "chat",
      nodeId: b.nodeId ? uuid(b.nodeId) : null,
      libraryPromptId: source === "library" && b.libraryPromptId ? uuid(b.libraryPromptId) : null,
      idem: b.idem,
    });
    return NextResponse.json({ generation });
  } catch (e) {
    return errorResponse(e);
  }
}
