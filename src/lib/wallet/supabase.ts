"use client";

import { getSupabase } from "../backend/supabase";
import { PinoutError, toPinoutError } from "../errors";
import { announceWallet, type WalletClient } from "./client";
import { notSetUp } from "./notSetUp";
import { EMPTY_WALLET, type LedgerRow, type PlanId, type Wallet } from "./types";

const PLAN_IDS: PlanId[] = ["studio", "power"];

export const supabaseWallet: WalletClient = {
  mode: "supabase",

  async ensure() {
    const sb = getSupabase();
    const made = await sb.rpc("ensure_wallet");
    if (made.error) throw notSetUp(made.error) ? new PinoutError("wallet_off") : toPinoutError(made.error);
    const { data: w, error } = await sb.from("wallets").select("plan_credits, pack_credits, plan_period_end").maybeSingle();
    if (error) throw toPinoutError(error);
    // the subscription row arrives with migration 0017; until then everyone is on free
    const sub = await sb.from("subscriptions").select("plan, status, cancel_at_period_end").maybeSingle();
    const s = sub.error ? null : sub.data;
    const live = s && ["active", "trialing", "past_due"].includes(s.status);
    const out: Wallet = {
      ...EMPTY_WALLET,
      ...(w ?? {}),
      plan: live && PLAN_IDS.includes(s.plan) ? (s.plan as PlanId) : "free",
      plan_status: s?.status ?? null,
      cancel_at_period_end: Boolean(s?.cancel_at_period_end),
    };
    return out;
  },

  async ledger(limit = 50) {
    const { data, error } = await getSupabase()
      .from("credit_ledger")
      .select("id, delta, plan_delta, pack_delta, bucket, reason, app_id, action, refund_of, idempotency_key, plan_credits_after, pack_credits_after, note, created_at")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw toPinoutError(error);
    return (data ?? []) as LedgerRow[];
  },

  async run(_appId, _action, fn) {
    try {
      return await fn(crypto.randomUUID());
    } finally {
      announceWallet();
    }
  },

  async adminGrant(userId, amount, note, reason) {
    const { error } = await getSupabase().rpc("admin_grant_credits", { p_user: userId, p_amount: amount, p_note: note, p_reason: reason });
    if (error) throw toPinoutError(error);
    announceWallet();
  },
};
