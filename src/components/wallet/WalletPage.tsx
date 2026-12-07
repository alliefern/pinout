"use client";

import { useEffect, useState } from "react";
import { APPS } from "@/apps/registry";
import { PACK, PLANS, dollars, type Purchasable } from "@/lib/billing/plans";
import { appPost } from "@/lib/apps/client";
import { toPinoutError } from "@/lib/errors";
import { wallet, WALLET_EVENT, type LedgerRow, type PlanId } from "@/lib/wallet";
import { demoTopUp } from "@/lib/wallet/demo";
import { useToast } from "../ui";
import { useWallet } from "./WalletProvider";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const signed = (n: number) => (n > 0 ? `+${n}` : n === 0 ? "·" : String(n));

function describe(r: LedgerRow): string {
  // your own ledger, so a private app you used still gets its name
  const app = r.app_id ? (APPS.find((a) => a.id === r.app_id)?.name ?? r.app_id) : null;
  const what = app && r.action ? `${app}: ${r.action.replace(/_/g, " ")}` : app;
  switch (r.reason) {
    case "starter":
      return "Starter credits";
    case "plan_grant":
      return "Monthly plan credits";
    case "pack_purchase":
      return "Top-up pack";
    case "spend":
      return what ?? "Spent";
    case "refund":
      return `Refund${what ? `, ${what}` : ""}${r.note ? ` (${r.note.replace(/_/g, " ")})` : ""}`;
    case "prize":
      return `Prize${r.note ? `: ${r.note}` : ""}`;
    case "adjust":
      return `Adjustment${r.note ? `: ${r.note}` : ""}`;
    case "expire":
      return "Unused plan credits expired";
  }
}

export function WalletPage({ billingEnabled }: { billingEnabled: boolean }) {
  const toast = useToast();
  const { wallet: w, off, refresh } = useWallet();
  const [rows, setRows] = useState<LedgerRow[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // back from Stripe Checkout: the webhook usually lands within a few seconds
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("checkout");
    if (!q) return;
    toast(q === "done" ? "Paid. Credits land in a few seconds." : "Checkout canceled. Nothing was charged.");
    window.history.replaceState(null, "", "/wallet");
    const t = setTimeout(() => void refresh(), 4000);
    return () => clearTimeout(t);
  }, [toast, refresh]);

  useEffect(() => {
    const load = () => wallet.ledger(100).then(setRows).catch(() => setRows([]));
    load();
    window.addEventListener(WALLET_EVENT, load);
    return () => window.removeEventListener(WALLET_EVENT, load);
  }, []);

  const go = async (key: string, url: string, body: unknown = {}) => {
    setBusy(key);
    try {
      const { url: next } = await appPost<{ url: string }>(url, body);
      window.location.assign(next);
    } catch (e) {
      toast(toPinoutError(e).message);
      setBusy(null);
    }
  };
  const buy = (kind: Purchasable) => go(kind, "/api/billing/checkout", { kind });

  const plan: PlanId = w?.plan ?? "free";
  const paid = plan !== "free";

  if (off)
    return (
      <div className="mx-auto max-w-[960px] px-4 py-16 text-center sm:px-6">
        <h1 className="text-[22px]">Wallet</h1>
        <p className="mt-2 text-[13.5px] text-ink-2">The wallet isn&apos;t switched on yet. Check back soon.</p>
      </div>
    );

  return (
    <div className="mx-auto max-w-[960px] space-y-8 px-4 py-8 sm:px-6">
      <header>
        <h1 className="text-[22px]">Wallet</h1>
        <p className="mt-1 max-w-[60ch] text-[13.5px] text-ink-2">
          Credits pay for app generations. You see the cost before you click, plan credits go first, and anything that fails comes straight back.
        </p>
      </header>

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Balances">
        <div className="wallet-tile">
          <div className="micro">Plan credits</div>
          <div className="wallet-num mt-2">{w ? w.plan_credits : "–"}</div>
          <p className="mt-2 text-[12px] text-ink-3">
            {w?.plan_period_end && paid ? `Reset to ${PLANS[plan].monthlyCredits} on ${day(w.plan_period_end)}. Unused ones don't roll over.` : "Come with a plan. Reset each month."}
          </p>
        </div>
        <div className="wallet-tile">
          <div className="micro">Pack credits</div>
          <div className="wallet-num mt-2">{w ? w.pack_credits : "–"}</div>
          <p className="mt-2 text-[12px] text-ink-3">Starter credits, top-ups and prizes. They never expire.</p>
        </div>
        <div className="wallet-tile">
          <div className="micro">Plan</div>
          <div className="mt-2 text-[20px] font-semibold leading-tight">{PLANS[plan].name}</div>
          <p className="mt-2 text-[12px] text-ink-3">
            {w?.cancel_at_period_end && w.plan_period_end
              ? `Canceled. Drops to Free on ${day(w.plan_period_end)}.`
              : w?.plan_status === "past_due"
                ? "Last payment didn't go through. No new credits until it does."
                : paid
                  ? `${dollars(PLANS[plan].priceCents)} a month.`
                  : "No subscription."}
          </p>
        </div>
      </section>

      <section aria-labelledby="plans-h">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="plans-h" className="text-[16px]">
            Plans and top-ups
          </h2>
          <button
            type="button"
            className="key-btn" data-variant="ghost"
            disabled={!billingEnabled || !paid || busy !== null}
            onClick={() => go("portal", "/api/billing/portal")}
            title={!billingEnabled ? "Coming soon" : paid ? "Change plan, update your card or cancel" : "You'll need a plan first"}
          >
            {busy === "portal" ? "Opening…" : "Manage subscription"}
          </button>
        </div>
        {!billingEnabled && (
          <p className="mono mt-2 text-[11px] text-ink-3">Payments aren&apos;t switched on yet. Plans are coming soon; your starter credits work now.</p>
        )}
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(["free", "studio", "power"] as const).map((id) => {
            const p = PLANS[id];
            const current = id === plan;
            return (
              <div key={id} className="plan-card" data-current={current || undefined}>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[15px]">{p.name}</h3>
                  <span className="mono text-[12px] text-ink-2">{p.priceCents ? `${dollars(p.priceCents)}/mo` : "$0"}</span>
                </div>
                <p className="flex-1 text-[12.5px] text-ink-2">{p.blurb}</p>
                {current ? (
                  <span className="mono text-[11px] text-ink-3">Your plan</span>
                ) : id === "free" ? (
                  <span className="mono text-[11px] text-ink-3">{paid ? "Cancel any time from Manage subscription" : ""}</span>
                ) : (
                  <button
                    type="button"
                    className="key-btn"
                    disabled={!billingEnabled || busy !== null}
                    // an existing subscriber switches plans in Stripe's portal, so proration is Stripe's job, not ours
                    onClick={() => (paid ? go("portal", "/api/billing/portal") : buy(id))}
                  >
                    {!billingEnabled ? "Coming soon" : busy === id ? "Opening checkout…" : paid ? `Switch to ${p.name}` : `Get ${p.name}`}
                  </button>
                )}
              </div>
            );
          })}
          <div className="plan-card">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-[15px]">{PACK.name}</h3>
              <span className="mono text-[12px] text-ink-2">{dollars(PACK.priceCents)} once</span>
            </div>
            <p className="flex-1 text-[12.5px] text-ink-2">{PACK.blurb}</p>
            <button type="button" className="key-btn" disabled={!billingEnabled || busy !== null} onClick={() => buy("pack")}>
              {!billingEnabled ? "Coming soon" : busy === "pack" ? "Opening checkout…" : `Buy ${PACK.credits} credits`}
            </button>
          </div>
        </div>
        {wallet.mode === "demo" && (
          <p className="mt-3 flex flex-wrap items-center gap-3 text-[12px] text-ink-3">
            <span className="mono">Demo board: no real money anywhere.</span>
            <button
              type="button"
              className="text-link mono text-[11px] underline"
              onClick={async () => {
                await demoTopUp(20);
                await refresh();
              }}
            >
              Add 20 demo credits
            </button>
          </p>
        )}
      </section>

      <section aria-labelledby="ledger-h">
        <h2 id="ledger-h" className="text-[16px]">
          History
        </h2>
        <p className="mt-1 text-[12px] text-ink-3">Every credit in and out, newest first.</p>
        <div className="panel mt-3 overflow-x-auto">
          <table className="ledger-table">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">What</th>
                <th scope="col" className="text-right">
                  Plan
                </th>
                <th scope="col" className="text-right">
                  Pack
                </th>
                <th scope="col" className="text-right">
                  Balance
                </th>
              </tr>
            </thead>
            <tbody>
              {rows === null && (
                <tr>
                  <td colSpan={5} className="mono text-[11px] text-ink-3">
                    Loading…
                  </td>
                </tr>
              )}
              {rows?.length === 0 && (
                <tr>
                  <td colSpan={5} className="mono text-[11px] text-ink-3">
                    Nothing yet.
                  </td>
                </tr>
              )}
              {rows?.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap text-ink-3">{when(r.created_at)}</td>
                  <td>{describe(r)}</td>
                  <td className="num">{signed(r.plan_delta)}</td>
                  <td className="num">{signed(r.pack_delta)}</td>
                  <td className="num">{r.plan_credits_after + r.pack_credits_after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
