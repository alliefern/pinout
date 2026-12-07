import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getRequestUser, type RequestUser } from "@/lib/apps/server";
import { PinoutError } from "@/lib/errors";
import { getAdminSupabase } from "@/lib/supabase/server";

export type Studio = { user: RequestUser; admin: SupabaseClient; token: string };

/**
 * Who's asking, plus a service-role client. Demo mode never reaches these routes
 * (the whole studio runs in the browser there), so a demo user gets not_found.
 */
export async function studioRequest(req: Request): Promise<Studio> {
  const user = await getRequestUser(req);
  if (!user) throw new PinoutError("not_signed_in");
  if (user.demo) throw new PinoutError("not_found");
  const admin = getAdminSupabase();
  if (!admin) throw new PinoutError("ai_unavailable");
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  return { user, admin, token };
}

/** A client that acts as the signed-in person, for RPCs that check auth.uid() (post_message). */
export function asUser(token: string): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const body = await req.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function uuid(v: unknown): string {
  if (typeof v !== "string" || !UUID.test(v)) throw new PinoutError("not_found");
  return v;
}

/** 'edit' | 'view' | 'none': a downgraded account keeps its extra characters read-only. */
export async function access(admin: SupabaseClient, userId: string, characterId: string) {
  const { data, error } = await admin.rpc("character_access", { p_user: userId, p_character: characterId });
  if (error) throw error;
  return data as "edit" | "view" | "none";
}

export async function requireEdit(admin: SupabaseClient, userId: string, characterId: string) {
  const a = await access(admin, userId, characterId);
  if (a === "none") throw new PinoutError("not_found");
  if (a === "view") throw new PinoutError("slot_limit");
}

/** The studio is a dev app until launch: its routes 404 wherever the arcade hides it. */
export async function studioOpen(): Promise<boolean> {
  const { runnableApps } = await import("@/apps/registry");
  return runnableApps().some((a) => a.id === "characters");
}
