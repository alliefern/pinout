import "server-only";
import { PinoutError, toPinoutError } from "../errors";
import { getAdminSupabase } from "../supabase/server";
import type { RequestUser } from "../apps/server";

export type Charge = {
  /** the spend's ledger row, or null in demo mode (the browser charged locally) */
  ledgerId: string | null;
  credits: number | null;
  balance: { plan_credits: number; pack_credits: number } | null;
};

type Spend = {
  user: RequestUser;
  appId: string;
  action: string;
  /** the client's per-click key; namespaced by user here so keys can't collide across people */
  idem: unknown;
  refType?: string;
  refId?: string | null;
};

const KEY = /^[A-Za-z0-9_-]{8,100}$/;

/**
 * The only way generation code spends credits: charge the price in
 * credit_costs, run `fn`, and refund exactly that charge if `fn` throws.
 *
 * - A repeated key is refused (`duplicate`) instead of running `fn` for free.
 * - Demo mode passes straight through: there's no database, and the demo
 *   wallet already charged in the browser and refunds there on failure.
 * - If the refund itself fails the original error still goes back to the
 *   caller; the ledger keeps the unpaired spend for the stuck-job sweeper.
 */
export async function withCredits<T>(p: Spend, fn: (charge: Charge) => Promise<T>): Promise<T> {
  if (p.user.demo) return fn({ ledgerId: null, credits: null, balance: null });
  if (typeof p.idem !== "string" || !KEY.test(p.idem)) throw new PinoutError("unknown", "bad_idempotency_key");
  const admin = getAdminSupabase();
  if (!admin) throw new PinoutError("ai_unavailable");

  const { data, error } = await admin
    .rpc("spend_credits", {
      p_user: p.user.id,
      p_app: p.appId,
      p_action: p.action,
      p_ref: p.refId ?? null,
      p_idem: `${p.user.id}:${p.idem}`,
      p_ref_type: p.refType ?? null,
    })
    .single<{ ledger_id: string; credits: number; plan_credits: number; pack_credits: number; replayed: boolean }>();
  if (error) throw toPinoutError(error);
  if (data.replayed) throw new PinoutError("duplicate");

  const charge: Charge = { ledgerId: data.ledger_id, credits: data.credits, balance: { plan_credits: data.plan_credits, pack_credits: data.pack_credits } };
  try {
    return await fn(charge);
  } catch (e) {
    const reason = e instanceof PinoutError ? e.code : "generation_failed";
    const refund = await admin.rpc("refund_credits", { p_ledger_id: data.ledger_id, p_reason: reason });
    if (refund.error) console.error("[wallet] refund failed for ledger", data.ledger_id, refund.error.message);
    throw e;
  }
}
