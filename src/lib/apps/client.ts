"use client";

import { isSupabaseConfigured } from "../backend";
import { getSupabase } from "../backend/supabase";
import { PinoutError } from "../errors";

/**
 * POST to an app's API route as the signed-in user. Sends the Supabase access
 * token as a bearer header (same as authedPost); demo mode has no token, and
 * the routes accept that only when Supabase isn't configured.
 */
export async function appPost<T>(url: string, body: unknown = {}): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (isSupabaseConfigured) {
    const { data } = await getSupabase().auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new PinoutError("not_signed_in");
    headers.authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new PinoutError(json.code || "unknown");
  return json as T;
}
