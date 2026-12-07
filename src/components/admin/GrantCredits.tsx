"use client";

import { useState } from "react";
import { toPinoutError } from "@/lib/errors";
import type { Profile } from "@/lib/types";
import { wallet } from "@/lib/wallet";
import { useToast } from "../ui";

/**
 * Prizes and corrections. Goes through admin_grant_credits, which checks the
 * caller is an admin, writes a ledger row with your id on it, and won't take
 * anyone below zero.
 */
export function GrantCredits({ people }: { people: Map<string, Profile> }) {
  const toast = useToast();
  const [handle, setHandle] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState<"prize" | "adjust">("prize");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const who = [...people.values()].find((p) => p.handle?.toLowerCase() === handle.trim().replace(/^@/, "").toLowerCase());
    if (!who) return toast("No one by that name.");
    const n = Number(amount);
    if (!note.trim()) return toast("Say why. It goes on their history.");
    setBusy(true);
    try {
      await wallet.adminGrant(who.id, n, note.trim(), reason);
      toast(`${n > 0 ? "Gave" : "Took"} ${Math.abs(n)} credit${Math.abs(n) === 1 ? "" : "s"} ${n > 0 ? "to" : "from"} ${who.handle}.`);
      setAmount("");
      setNote("");
    } catch (err) {
      toast(toPinoutError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <h2 className="text-[16px]">Credits</h2>
      <p className="mt-1 text-[12px] text-ink-3">Prizes and fixes. Shows up on their wallet history with your note. Negative numbers take credits back, never below zero.</p>
      <form onSubmit={submit} className="panel mt-3 flex flex-wrap items-end gap-3 p-3">
        <label className="block">
          <span className="micro mb-1 block">Handle</span>
          <input className="field w-[160px]" value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="ada" list="grant-people" required />
          <datalist id="grant-people">
            {[...people.values()].filter((p) => p.handle).map((p) => (
              <option key={p.id} value={p.handle!} />
            ))}
          </datalist>
        </label>
        <label className="block">
          <span className="micro mb-1 block">Credits</span>
          <input className="field w-[96px]" type="number" step={1} min={reason === "prize" ? 1 : -10000} max={10000} value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </label>
        <label className="block">
          <span className="micro mb-1 block">Type</span>
          <select className="field" value={reason} onChange={(e) => setReason(e.target.value as "prize" | "adjust")}>
            <option value="prize">Prize</option>
            <option value="adjust">Adjustment</option>
          </select>
        </label>
        <label className="block min-w-[200px] flex-1">
          <span className="micro mb-1 block">Note</span>
          <input className="field w-full" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Won the weekly challenge" required />
        </label>
        <button type="submit" className="key-btn" disabled={busy}>
          {busy ? "Sending…" : "Grant"}
        </button>
      </form>
    </section>
  );
}
