import type { LedgerRow, Wallet } from "./types";

/** What the browser can do with credits. The server does the real charging in Supabase mode. */
export interface WalletClient {
  mode: "supabase" | "demo";
  /** Creates the wallet (and the 5 starter credits) if needed, then reads it. */
  ensure(): Promise<Wallet>;
  ledger(limit?: number): Promise<LedgerRow[]>;
  /**
   * Run one paid app call. `fn` gets a fresh idempotency key to send with the
   * request, so a double click can't charge twice. Supabase mode: the route
   * charges through withCredits(). Demo mode: charged here, refunded if `fn` throws.
   */
  run<T>(appId: string, action: string, fn: (idem: string) => Promise<T>): Promise<T>;
  adminGrant(userId: string, amount: number, note: string, reason: "adjust" | "prize"): Promise<void>;
}

/** Fired on window whenever this tab's wallet may have changed. */
export const WALLET_EVENT = "goneshipping:wallet";
export const announceWallet = () => {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(WALLET_EVENT));
};
