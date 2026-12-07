import "server-only";
import { getAdminSupabase, supabaseConfigured } from "../supabase/server";

export type RequestUser = { id: string; demo: boolean };

/** The user behind an app API request, from its bearer token. Demo mode has one anonymous local user. */
export async function getRequestUser(req: Request): Promise<RequestUser | null> {
  if (!supabaseConfigured) return { id: "demo", demo: true };
  const admin = getAdminSupabase();
  if (!admin) return null;
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data.user ? { id: data.user.id, demo: false } : null;
}
