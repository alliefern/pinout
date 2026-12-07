/**
 * The wallet rules from migration 0016, as pure functions over a plain state
 * object. Demo mode runs on these (src/lib/wallet/demo.ts) and test/wallet-rules
 * checks them against the same cases as supabase/tests/wallet.test.sql.
 *
 * No runtime imports on purpose: Node runs the tests straight off this file.
 */
import type { LedgerReason, LedgerRow } from "./types";

export type WalletState = {
  plan_credits: number;
  pack_credits: number;
  plan_period_end: string | null;
  starter_granted: boolean;
  ledger: LedgerRow[];
};

export const STARTER_CREDITS = 5;
/** plan credits stay spendable for a day past the period end, in case the renewal webhook is late */
export const PLAN_GRACE_MS = 86_400_000;

export const emptyState = (): WalletState => ({ plan_credits: 0, pack_credits: 0, plan_period_end: null, starter_granted: false, ledger: [] });

export class WalletRuleError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

type Move = { plan: number; pack: number; reason: LedgerReason; idem?: string | null; app?: string | null; action?: string | null; refundOf?: string | null; note?: string | null };

function move(s: WalletState, m: Move, now: Date): { state: WalletState; row: LedgerRow } {
  const plan = s.plan_credits + m.plan;
  const pack = s.pack_credits + m.pack;
  if (plan < 0 || pack < 0) throw new WalletRuleError("insufficient_credits");
  const row: LedgerRow = {
    id: crypto.randomUUID(),
    delta: m.plan + m.pack,
    plan_delta: m.plan,
    pack_delta: m.pack,
    bucket: m.plan !== 0 && m.pack !== 0 ? "mixed" : m.plan !== 0 ? "plan" : "pack",
    reason: m.reason,
    app_id: m.app ?? null,
    action: m.action ?? null,
    refund_of: m.refundOf ?? null,
    idempotency_key: m.idem ?? null,
    plan_credits_after: plan,
    pack_credits_after: pack,
    note: m.note ? m.note.slice(0, 200) : null,
    created_at: now.toISOString(),
  };
  return { state: { ...s, plan_credits: plan, pack_credits: pack, ledger: [row, ...s.ledger] }, row };
}

const byKey = (s: WalletState, idem: string) => s.ledger.find((r) => r.idempotency_key === idem);

/** Expire plan credits whose period ended more than a day ago. */
export function expireIfDue(s: WalletState, now = new Date()): WalletState {
  if (s.plan_credits > 0 && s.plan_period_end && new Date(s.plan_period_end).getTime() < now.getTime() - PLAN_GRACE_MS) {
    return move(s, { plan: -s.plan_credits, pack: 0, reason: "expire", note: "plan period ended" }, now).state;
  }
  return s;
}

/** 5 starter pack credits, once. Needs a handle, same as the database. */
export function ensureStarter(s: WalletState, hasHandle: boolean, now = new Date()): WalletState {
  if (!hasHandle) throw new WalletRuleError("not_onboarded");
  if (s.starter_granted) return s;
  const { state } = move(s, { plan: 0, pack: STARTER_CREDITS, reason: "starter", idem: "starter" }, now);
  return { ...state, starter_granted: true };
}

export type SpendResult = { state: WalletState; row: LedgerRow; replayed: boolean };

/** Plan credits first, then pack. Same key twice charges once. */
export function spend(s: WalletState, p: { cost: number | undefined; app: string; action: string; idem: string }, now = new Date()): SpendResult {
  if (p.idem.length < 8 || p.idem.length > 200) throw new WalletRuleError("bad_idempotency_key");
  if (p.cost === undefined || !Number.isInteger(p.cost) || p.cost <= 0) throw new WalletRuleError("unknown_action");
  const prior = byKey(s, p.idem);
  if (prior) {
    if (prior.reason !== "spend") throw new WalletRuleError("idempotency_conflict");
    return { state: s, row: prior, replayed: true };
  }
  const fresh = expireIfDue(s, now);
  const fromPlan = Math.min(fresh.plan_credits, p.cost);
  const fromPack = p.cost - fromPlan;
  if (fromPack > fresh.pack_credits) throw new WalletRuleError("insufficient_credits");
  const { state, row } = move(fresh, { plan: -fromPlan, pack: -fromPack, reason: "spend", idem: p.idem, app: p.app, action: p.action }, now);
  return { state, row, replayed: false };
}

/** Give back exactly what a spend took, once. Plan credits from a period that has since reset come back as pack credits. */
export function refund(s: WalletState, ledgerId: string, reason: string, now = new Date()): { state: WalletState; row: LedgerRow } {
  const sp = s.ledger.find((r) => r.id === ledgerId);
  if (!sp || sp.reason !== "spend") throw new WalletRuleError("not_a_spend");
  const prior = s.ledger.find((r) => r.refund_of === ledgerId);
  if (prior) return { state: s, row: prior };
  // the ledger is newest first, so everything before the spend happened after it
  const reset = s.ledger.slice(0, s.ledger.indexOf(sp)).some((r) => r.reason === "plan_grant" || r.reason === "expire");
  const plan = reset ? 0 : -sp.plan_delta;
  const pack = reset ? -sp.delta : -sp.pack_delta;
  return move(s, { plan, pack, reason: "refund", idem: `refund:${ledgerId}`, app: sp.app_id, action: sp.action, refundOf: ledgerId, note: reason }, now);
}

/** A period's allowance. "reset" replaces what's left (no rollover); "topup" adds an upgrade's difference. */
export function grantPlan(s: WalletState, p: { amount: number; periodEnd: string | null; idem: string; mode?: "reset" | "topup" }, now = new Date()): WalletState {
  if (byKey(s, p.idem)) return s;
  let st = s;
  if ((p.mode ?? "reset") === "reset" && st.plan_credits > 0) {
    st = move(st, { plan: -st.plan_credits, pack: 0, reason: "expire", note: "new plan period" }, now).state;
  }
  st = move(st, { plan: p.amount, pack: 0, reason: "plan_grant", idem: p.idem }, now).state;
  return { ...st, plan_period_end: p.periodEnd ?? st.plan_period_end };
}

export function grantPack(s: WalletState, p: { amount: number; idem: string }, now = new Date()): WalletState {
  if (byKey(s, p.idem)) return s;
  return move(s, { plan: 0, pack: p.amount, reason: "pack_purchase", idem: p.idem }, now).state;
}

export function endPlan(s: WalletState, idem: string, now = new Date()): WalletState {
  if (byKey(s, idem)) return s;
  const st = move(s, { plan: -s.plan_credits, pack: 0, reason: "expire", idem, note: "plan ended" }, now).state;
  return { ...st, plan_period_end: null };
}

export function adminGrant(s: WalletState, p: { amount: number; note: string; reason?: "adjust" | "prize" }, now = new Date()): WalletState {
  const reason = p.reason ?? "adjust";
  if (!Number.isInteger(p.amount) || p.amount === 0 || Math.abs(p.amount) > 10_000) throw new WalletRuleError("bad_amount");
  if (reason === "prize" && p.amount < 0) throw new WalletRuleError("bad_amount");
  return move(s, { plan: 0, pack: p.amount, reason, note: p.note.trim() }, now).state;
}
