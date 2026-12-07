"use client";

import Link from "next/link";

/** A row of LEDs that steps along while a job runs. Never a shimmer. */
export function RunLeds({ label = "Running" }: { label?: string }) {
  return (
    <span className="run-leds" role="status" aria-label={label}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="led" style={{ animationDelay: `${i * 0.14}s` }} />
      ))}
    </span>
  );
}

/**
 * "Generate - 3 credits". Shows the cost before you commit, your balance when
 * it's known, and swaps to a Buy credits link when you can't afford it. The
 * cost here is for display: the server looks the real price up itself.
 */
export function GenerateButton({
  cost,
  balance,
  running,
  disabled,
  onClick,
  label = "Generate",
}: {
  cost: number;
  /** null/undefined while the wallet hasn't loaded (or doesn't exist yet) */
  balance?: number | null;
  running?: boolean;
  disabled?: boolean;
  onClick: () => void;
  label?: string;
}) {
  const known = typeof balance === "number";
  const short = known && balance < cost;
  const unit = `credit${cost === 1 ? "" : "s"}`;
  return (
    <span className="flex flex-wrap items-center justify-end gap-3">
      {known && (
        <span className="mono text-[10.5px] text-ink-3">
          Balance {balance} {`credit${balance === 1 ? "" : "s"}`}
        </span>
      )}
      {short && !running ? (
        <span className="flex items-center gap-2">
          <button type="button" className="gen-btn" disabled aria-disabled="true">
            {label} - {cost} {unit}
          </button>
          <Link href="/wallet" className="text-link mono text-[11px] underline">
            Buy credits
          </Link>
        </span>
      ) : (
        <button type="button" className="gen-btn" onClick={onClick} disabled={disabled || running} aria-busy={running || undefined}>
          {running ? <RunLeds /> : `${label} - ${cost} ${unit}`}
        </button>
      )}
    </span>
  );
}
