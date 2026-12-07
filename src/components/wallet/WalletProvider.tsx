"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { toPinoutError } from "@/lib/errors";
import { WALLET_EVENT, balanceOf, wallet, type Wallet } from "@/lib/wallet";

type WalletCtx = {
  /** null until the first read finishes (or if it failed) */
  wallet: Wallet | null;
  balance: number | null;
  /** hide it: the database doesn't have the wallet yet, or there's nothing this person could spend credits on */
  off: boolean;
  refresh: () => Promise<void>;
};

const Ctx = createContext<WalletCtx>({ wallet: null, balance: null, off: false, refresh: async () => {} });
export const useWallet = () => useContext(Ctx);

/**
 * Loads the signed-in user's wallet once (creating it, and the starter credits,
 * on first visit) and re-reads it whenever a paid call finishes, another tab
 * spends, or the tab comes back into focus. When `enabled` is false (no app this
 * person can open costs credits) it reads nothing, creates nothing and stays off.
 */
export function WalletProvider({ userId, enabled = true, children }: { userId: string; enabled?: boolean; children: ReactNode }) {
  const [w, setW] = useState<Wallet | null>(null);
  const [off, setOff] = useState(false);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      setW(await wallet.ensure());
      setOff(false);
    } catch (e) {
      if (toPinoutError(e).code === "wallet_off") setOff(true);
      // otherwise keep the last good read; the chip just shows a dash before the first one
    }
  }, [enabled]);

  useEffect(() => {
    setW(null);
    if (!enabled) return;
    void refresh();
    const onStorage = (e: StorageEvent) => {
      if (e.key?.startsWith("goneshipping-demo-wallet")) void refresh();
    };
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    window.addEventListener(WALLET_EVENT, refresh);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(WALLET_EVENT, refresh);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId, enabled, refresh]);

  const hidden = off || !enabled;
  const value = useMemo(() => ({ wallet: hidden ? null : w, balance: !hidden && w ? balanceOf(w) : null, off: hidden, refresh }), [w, hidden, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
