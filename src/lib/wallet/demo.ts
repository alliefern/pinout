"use client";

import { APPS } from "@/apps/registry";
import { demoBackend } from "../backend/demo";
import { PinoutError, toPinoutError } from "../errors";
import { announceWallet, type WalletClient } from "./client";
import * as R from "./rules";
import { EMPTY_WALLET } from "./types";

/**
 * The demo board's wallet: the same rules as migration 0016 (src/lib/wallet/rules.ts),
 * kept in localStorage per demo user. Demo mode has no server to trust, so the
 * charge happens here, before the app route runs, and is refunded if it fails.
 */
const keyFor = (uid: string) => `goneshipping-demo-wallet-v1:${uid}`;

function read(uid: string): R.WalletState {
  try {
    const raw = localStorage.getItem(keyFor(uid));
    return raw ? { ...R.emptyState(), ...JSON.parse(raw) } : R.emptyState();
  } catch {
    return R.emptyState();
  }
}
const write = (uid: string, s: R.WalletState) => localStorage.setItem(keyFor(uid), JSON.stringify({ ...s, ledger: s.ledger.slice(0, 200) }));

/** Read-modify-write under a cross-tab lock, so two tabs can't both spend the last credit. */
async function update<T>(uid: string, fn: (s: R.WalletState) => { state: R.WalletState; out: T }): Promise<T> {
  const go = () => {
    const { state, out } = fn(read(uid));
    write(uid, state);
    return out;
  };
  try {
    const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
    return locks ? await locks.request(keyFor(uid), go) : go();
  } catch (e) {
    throw e instanceof R.WalletRuleError ? toPinoutError(e) : e;
  }
}

async function me() {
  const uid = await demoBackend.getUserId();
  if (!uid) throw new PinoutError("not_signed_in");
  return uid;
}

export const demoWallet: WalletClient = {
  mode: "demo",

  async ensure() {
    const uid = await me();
    const p = await demoBackend.getMyProfile();
    const s = await update(uid, (s0) => {
      const st = R.expireIfDue(R.ensureStarter(s0, Boolean(p?.handle)));
      return { state: st, out: st };
    });
    return { ...EMPTY_WALLET, plan_credits: s.plan_credits, pack_credits: s.pack_credits, plan_period_end: s.plan_period_end };
  },

  async ledger(limit = 50) {
    return read(await me()).ledger.slice(0, limit);
  },

  async run(appId, action, fn) {
    const uid = await me();
    // the price list, not who can see the app: AppHost already gated the door
    const cost = APPS.find((a) => a.id === appId)?.costs[action];
    const idem = crypto.randomUUID();
    const charged = await update(uid, (s) => {
      const r = R.spend(s, { cost, app: appId, action, idem });
      return { state: r.state, out: r.row };
    });
    announceWallet();
    try {
      return await fn(idem);
    } catch (e) {
      await update(uid, (s) => ({ state: R.refund(s, charged.id, toPinoutError(e).code).state, out: null }));
      announceWallet();
      throw e;
    }
  },

  async adminGrant(userId, amount, note, reason) {
    await update(userId, (s) => ({ state: R.adminGrant(s, { amount, note, reason }), out: null }));
    announceWallet();
  },
};

/** Demo only: a quick top-up so the paid flows can be clicked through without Stripe. */
export async function demoTopUp(amount = 20) {
  const uid = await me();
  await update(uid, (s) => ({ state: R.adminGrant(s, { amount, note: "demo top-up" }), out: null }));
  announceWallet();
}
