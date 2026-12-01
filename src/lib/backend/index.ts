"use client";

import { demoBackend } from "./demo";
import { supabaseBackend } from "./supabase";
import type { Backend } from "./types";

export const isSupabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

/** Real backend when Supabase env vars exist, local demo board otherwise. */
export const backend: Backend = isSupabaseConfigured ? supabaseBackend : demoBackend;

export type { Backend } from "./types";
