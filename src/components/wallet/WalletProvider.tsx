"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { WALLET_EVENT, balanceOf, wallet, type Wallet } from "@/lib/wallet";

type WalletCtx = {
  /** null until the first read finishes (or if it failed) */
  wallet: Wallet | null;
  balance: number | null;
  refresh: () => Promise<void>;
};

const Ctx = createContext<WalletCtx>({ wallet: null, balance: null, refresh: async () => {} });
export const useWallet = () => useContext(Ctx);

/**
 * Loads the signed-in user's wallet once (creating it, and the starter credits,
 * on first visit) and re-reads it whenever a paid call finishes, another tab
 * spends, or the tab comes back into focus.
 */
export function WalletProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [w, setW] = useState<Wallet | null>(null);

  const refresh = useCallback(async () => {
    try {
      setW(await wallet.ensure());
    } catch {
      // keep the last good read; the chip just shows a dash before the first one
    }
  }, []);

  useEffect(() => {
    setW(null);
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
  }, [userId, refresh]);

  const value = useMemo(() => ({ wallet: w, balance: w ? balanceOf(w) : null, refresh }), [w, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
