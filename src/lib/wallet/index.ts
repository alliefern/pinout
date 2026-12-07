"use client";

import { isSupabaseConfigured } from "../backend";
import type { WalletClient } from "./client";
import { demoWallet } from "./demo";
import { supabaseWallet } from "./supabase";

/** Real wallet when Supabase is configured, the localStorage demo wallet otherwise. */
export const wallet: WalletClient = isSupabaseConfigured ? supabaseWallet : demoWallet;
export { WALLET_EVENT, announceWallet } from "./client";
export * from "./types";
