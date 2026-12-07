"use client";

import Link from "next/link";
import { CoinIcon } from "../Icons";
import { useWallet } from "./WalletProvider";

/** The header's credit counter. Links to /wallet. */
export function WalletChip({ active }: { active?: boolean }) {
  const { balance, off } = useWallet();
  if (off) return null;
  const label = balance === null ? "Wallet" : `${balance} credit${balance === 1 ? "" : "s"}, open wallet`;
  return (
    <Link href="/wallet" className="wallet-chip" aria-label={label} aria-current={active ? "page" : undefined} data-tip="Wallet">
      <CoinIcon size={13} />
      <span className="tabular-nums">{balance ?? "–"}</span>
    </Link>
  );
}
