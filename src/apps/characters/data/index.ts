"use client";

import { isSupabaseConfigured } from "@/lib/backend";
import { demoStudio } from "./demo";
import { supabaseStudio } from "./supabase";
import type { StudioClient } from "./types";

/** The real studio when Supabase is configured, the in-browser demo otherwise. */
export const studio: StudioClient = isSupabaseConfigured ? supabaseStudio : demoStudio;
export * from "./types";
