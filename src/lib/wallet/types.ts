/** Shapes shared by the wallet's Supabase and demo implementations. Mirrors migration 0014. */

export type LedgerReason = "starter" | "plan_grant" | "pack_purchase" | "spend" | "refund" | "prize" | "adjust" | "expire";
export type LedgerBucket = "plan" | "pack" | "mixed";
export type PlanId = "free" | "studio" | "power";

export type LedgerRow = {
  id: string;
  delta: number;
  plan_delta: number;
  pack_delta: number;
  bucket: LedgerBucket;
  reason: LedgerReason;
  app_id: string | null;
  action: string | null;
  refund_of: string | null;
  idempotency_key: string | null;
  plan_credits_after: number;
  pack_credits_after: number;
  note: string | null;
  created_at: string;
};

export type Wallet = {
  plan_credits: number;
  pack_credits: number;
  /** when this period's plan credits stop (null on the free plan) */
  plan_period_end: string | null;
  plan: PlanId;
  /** Stripe status of the subscription, if there is one */
  plan_status: string | null;
  cancel_at_period_end: boolean;
};

export const EMPTY_WALLET: Wallet = {
  plan_credits: 0,
  pack_credits: 0,
  plan_period_end: null,
  plan: "free",
  plan_status: null,
  cancel_at_period_end: false,
};

export const balanceOf = (w: Pick<Wallet, "plan_credits" | "pack_credits">) => w.plan_credits + w.pack_credits;
