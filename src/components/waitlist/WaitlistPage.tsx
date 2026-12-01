"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PinoutLogo, PinoutMark } from "../PinoutLogo";
import { ThemeToggle } from "../HeaderToggles";
import { ArrowRightIcon, BoltIcon, CopyIcon, FireIcon, ThreadsIcon, XIcon } from "../Icons";
import { FlipButton } from "../ui";

const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "hello@pinout.chat";
const SHARE_TEXT =
  "Just grabbed a spot on Pinout, a quiet AOL-style chat room for AI builders. One room at a time, no DMs, no sneaky link-farming, just shipping. Come claim a low pin number:";
const STACK = ["Claude", "Cursor", "Lovable", "v0", "Replit", "n8n", "ComfyUI"];

/* ---------------- left: the board ---------------- */
function BoardPanel() {
  return (
    <aside
      className="relative flex flex-col overflow-hidden px-6 py-6 sm:px-10 sm:py-8 lg:min-h-dvh"
      style={{
        background: "var(--wl-board)",
        color: "#F4F4F0",
        // light-on-dark logo tokens, whatever the page theme is
        ["--logo-ink" as string]: "#F4F4F0",
        ["--logo-micro" as string]: "rgba(217,138,78,.55)",
        ["--logo-ring1" as string]: "#8E8E8A",
        ["--logo-ring2" as string]: "#6E6E6A",
        ["--logo-via" as string]: "var(--wl-board)",
      }}
    >
      {/* solder-dot grid, fading out toward the edges */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: "radial-gradient(circle, rgba(244,244,240,.16) 1.3px, transparent 1.7px)",
          backgroundSize: "15px 15px",
          maskImage: "radial-gradient(ellipse 75% 70% at 55% 55%, #000 30%, transparent 80%)",
          WebkitMaskImage: "radial-gradient(ellipse 75% 70% at 55% 55%, #000 30%, transparent 80%)",
        }}
      />
      {/* oversized mark as board art */}
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-[30%] -right-[38%] hidden opacity-[0.07] lg:block">
        <PinoutMark size={820} />
      </div>

      <div className="relative flex items-center justify-between">
        <PinoutLogo variant="navbar" size={26} />
        <span className="lg:hidden">
          <ThemeToggle />
        </span>
      </div>

      <div className="relative my-10 lg:my-auto">
        <div className="mono text-[11px] tracking-[0.2em]" style={{ color: "rgba(244,244,240,.6)" }}>
          FIRST 500 BUILDERS GET
        </div>
        <div
          className="mt-3 leading-[0.9]"
          style={{ fontFamily: "var(--font-display)", fontWeight: 800, fontSize: "clamp(64px, 8.6vw, 132px)", letterSpacing: "-0.05em" }}
        >
          PIN
          <br />
          #0001
        </div>
        <div className="mono mt-4 text-[15px] font-medium tracking-wide" style={{ color: "#D98A4E" }}>
          through PIN #0500
        </div>
        <p className="mt-5 max-w-[300px] text-[14px]" style={{ color: "rgba(244,244,240,.7)" }}>
          Permanent. Low. Yours forever.
        </p>
      </div>

      <div className="relative hidden lg:block">
        <span
          className="mono inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[10.5px] tracking-wider"
          style={{ borderColor: "rgba(244,244,240,.18)", color: "rgba(244,244,240,.75)" }}
        >
          <span className="led" data-on="true" style={{ animation: "led-pulse 1.6s ease-out infinite" }} />
          BOARD STATUS: WIRING UP
        </span>
      </div>
    </aside>
  );
}

/* little trace motif: pad, solid trace, 45° jog, dashed run to an empty pad */
function TraceRule() {
  return (
    <svg width="168" height="18" viewBox="0 0 168 18" aria-hidden="true" className="block">
      <circle cx="5" cy="13" r="3.5" fill="var(--ink)" />
      <path d="M5 13H62L70 5H86" stroke="var(--ink)" strokeWidth="1.5" fill="none" />
      <circle cx="90" cy="5" r="4" fill="var(--copper)" />
      <path d="M94 5H160" stroke="var(--ink-3)" strokeWidth="1.5" strokeDasharray="3 4" fill="none" />
      <circle cx="163" cy="5" r="3" fill="none" stroke="var(--ink-3)" strokeWidth="1.5" />
    </svg>
  );
}

/* ---------------- signup card ---------------- */
function SignupCard({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState(""); // honeypot
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, company }),
      });
      if (res.ok) return onDone();
      const { error } = await res.json().catch(() => ({ error: "x" }));
      setErr(
        error === "bad_email"
          ? "That email looks off. Try again?"
          : error === "rate_limit"
            ? "Easy there. Give it a minute."
            : "Couldn't save your spot. Try again in a sec.",
      );
    } catch {
      setErr("Couldn't save your spot. Try again in a sec.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="wl-card">
      <div className="flex items-start justify-between">
        <span className="wl-icon" aria-hidden="true">
          <PinoutLogo variant="favicon" size={20} />
        </span>
        <span className="pill">ONE EMAIL. NO NEWSLETTER.</span>
      </div>
      <h2 className="mt-5 text-[19px]">Claim a pin</h2>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <label htmlFor="wl-email" className="sr-only">
          Email
        </label>
        <input
          id="wl-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          className="field h-11 flex-1"
          placeholder="you@domain.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          tabIndex={-1}
          aria-hidden="true"
          autoComplete="off"
          className="absolute -left-[9999px] h-0 w-0 opacity-0"
          name="company"
          value={company}
          onChange={(e) => setCompany(e.target.value)}
        />
        <FlipButton
          type="submit"
          size="lg"
          label="Claim a pin"
          hoverLabel={
            <>
              Get on the list <ArrowRightIcon />
            </>
          }
          disabled={busy || !email.includes("@")}
          className="sm:min-w-[172px]"
        />
      </div>
      {err && (
        <p className="mono mt-2.5 text-[11.5px]" style={{ color: "var(--danger)" }} role="alert">
          {err}
        </p>
      )}
    </form>
  );
}

function ConfirmationCard() {
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState("https://pinout.chat");
  useEffect(() => setUrl(window.location.origin + window.location.pathname), []);
  const share = `${SHARE_TEXT} ${url}`;
  const copy = async () => {
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };
  return (
    <div className="wl-card" role="status" style={{ animation: "pop-in-flat .25s ease" }}>
      <div className="flex items-start justify-between">
        <span className="wl-icon" aria-hidden="true">
          <span className="led" data-on="true" />
        </span>
        <span className="pill">SPOT SAVED</span>
      </div>
      <h2 className="mt-5 text-[19px]">You&apos;re on the board.</h2>
      <p className="mt-1.5 text-[13.5px] text-ink-2">Watch your inbox for the invite. Bring a builder while you wait.</p>
      <div className="mt-4 flex items-center gap-2 rounded-lg border px-3 py-2" style={{ borderColor: "var(--line)", background: "var(--surface-2)" }}>
        <span className="mono min-w-0 flex-1 truncate text-[12px]">{url.replace(/^https?:\/\//, "")}</span>
        <button type="button" className="icon-btn h-7 w-7" onClick={copy} aria-label="Copy link" data-tip={copied ? "Copied!" : "Copy link"}>
          <CopyIcon size={14} />
        </button>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <FlipButton label={copied ? "Copied!" : "Bring a builder"} hoverLabel={copied ? "Copied!" : "Copy link"} flipped={copied} onClick={copy} />
        <a className="icon-btn h-[34px] w-[34px] border" style={{ borderColor: "var(--line)" }} href={`https://x.com/intent/post?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer" aria-label="Post to X">
          <XIcon />
        </a>
        <a className="icon-btn h-[34px] w-[34px] border" style={{ borderColor: "var(--line)" }} href={`https://www.threads.net/intent/post?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer" aria-label="Post to Threads">
          <ThreadsIcon />
        </a>
      </div>
    </div>
  );
}

/* one line of the board, so people see what it is in two seconds */
function ShipPeek() {
  return (
    <div className="wl-card py-4">
      <div className="flex items-center gap-2 text-[12.5px]">
        <span className="font-semibold">allie</span>
        <span className="mono text-[10.5px] text-ink-3">PIN #0001 · #ship-it</span>
      </div>
      <div className="ship mt-2" style={{ maxWidth: "none", boxShadow: "2px 2px 0 var(--line)" }}>
        <span className="ship-stamp">SHIPPED</span>
        <div className="pr-20 text-[13.5px] leading-snug">Just wired up a new prompt studio. Only broke prod twice.</div>
      </div>
      <div className="mt-2 flex gap-1">
        <button type="button" className="stamp-chip" data-tip="HYPE" aria-label="HYPE 12">
          <BoltIcon size={13} />
          12
        </button>
        <button type="button" className="stamp-chip" data-tip="COOKING" aria-label="COOKING 8">
          <FireIcon size={13} />8
        </button>
      </div>
    </div>
  );
}

/* ---------------- page ---------------- */
export function WaitlistPage() {
  const [joined, setJoined] = useState(false);

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(380px,40%)_1fr]">
      <BoardPanel />

      <main className="relative flex flex-col px-5 py-6 sm:px-10 lg:min-h-dvh">
        <div className="hidden justify-end lg:flex">
          <ThemeToggle />
        </div>

        <div className="mx-auto my-8 w-full max-w-[500px] lg:my-auto">
          <TraceRule />
          <h1 className="wl-head mt-6">
            Building alone <del className="strike">is lonely.</del> doesn&apos;t have to be.
          </h1>
          <p className="mt-4 text-[15.5px] text-ink-2">A chill chat room for AI builders, vibe coders and late-night shippers.</p>
          <div className="mt-3 flex flex-wrap gap-1">
            {STACK.map((t) => (
              <span key={t} className="tag">
                {t}
              </span>
            ))}
          </div>

          <div className="mt-7 space-y-3">
            {joined ? <ConfirmationCard /> : <SignupCard onDone={() => setJoined(true)} />}
            <ShipPeek />
          </div>

          <div className="mt-6 flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/founder.webp" alt="" width={28} height={28} className="h-7 w-7 rounded-full object-cover" style={{ boxShadow: "0 0 0 1px var(--line)" }} />
            <span className="text-[12.5px] text-ink-3">
              Built by <span className="font-medium text-ink-2">Allie</span>, <span className="mono text-[11.5px]">PIN #0001</span>
            </span>
          </div>
        </div>

        <footer className="mono flex flex-wrap items-center justify-between gap-3 text-[10.5px] text-ink-3">
          <a className="text-link" href={`mailto:${CONTACT}?subject=${encodeURIComponent("Pinout sidebar sponsor slot")}`}>
            Sponsor a sidebar slot
          </a>
          <span className="flex gap-4">
            <Link className="text-link" href="/terms">
              Terms
            </Link>
            <Link className="text-link" href="/privacy">
              Privacy
            </Link>
          </span>
        </footer>
      </main>
    </div>
  );
}
