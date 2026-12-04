"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GoneShippingLogo, ShipGlyph } from "../GoneShippingLogo";
import { ThemeToggle } from "../HeaderToggles";
import { ArrowRightIcon, CopyIcon, ThreadsIcon, XIcon } from "../Icons";
import { FlipButton } from "../ui";
import { FEATURED } from "@/lib/featured";
import { CONTACT_EMAIL, SITE_URL } from "@/lib/constants";

const CONTACT = CONTACT_EMAIL;
const SHARE_TEXT =
  "Just grabbed a spot on Gone Shipping, a quiet AOL-style chat room for AI builders. One room at a time, no DMs, no sneaky link-farming, just shipping. Come claim a low pin number:";

/* ---------------- hero art: the Gone Shipping chip wired out to four pads ---------------- */
const ARMS = [
  // chip corner -> 45° jog -> long horizontal run
  "M252 88L214 52H70",
  "M252 152L214 188H70",
  "M368 88L406 52H550",
  "M368 152L406 188H550",
];

function ChipArt() {
  const teeth = Array.from({ length: 22 }, (_, i) => 258 + i * 5);
  return (
    <svg viewBox="0 0 620 240" className="mx-auto block h-auto w-full max-w-[620px]" aria-hidden="true">
      {/* traces */}
      <g fill="none" stroke="var(--line-strong)" strokeWidth="1.25">
        {ARMS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      {/* solder pads on each trace + faint test pads at the ends */}
      {[52, 188].map((y) =>
        [140, 480].map((x) => (
          <g key={`${x}-${y}`}>
            <circle cx={x} cy={y} r="5" fill="var(--ink)" />
            <circle cx={x} cy={y} r="2" fill="var(--bg)" />
          </g>
        )),
      )}
      {[52, 188].map((y) =>
        [
          [48, 60],
          [560, 572],
        ].map(([a, b]) => (
          <g key={`${a}-${y}`} fill="var(--line-strong)">
            <rect x={a - 4} y={y - 4} width="8" height="8" />
            <rect x={b - 4} y={y - 4} width="8" height="8" />
          </g>
        )),
      )}
      {/* signals running along the traces */}
      <g className="wl-signal" fill="var(--signal)">
        {ARMS.map((d, i) => (
          <circle key={d} r="2.6">
            <animateMotion dur="3.2s" begin={`-${i * 0.8}s`} repeatCount="indefinite" path={d} keyPoints="0;1" keyTimes="0;1" />
          </circle>
        ))}
      </g>
      {/* chip package with pins on every side */}
      <g fill="var(--ink-3)" opacity="0.55">
        {teeth.map((x) => (
          <g key={x}>
            <rect x={x} y="58" width="2" height="7" />
            <rect x={x} y="175" width="2" height="7" />
            <rect x="248" y={x - 198} width="7" height="2" />
            <rect x="365" y={x - 198} width="7" height="2" />
          </g>
        ))}
      </g>
      <rect x="252" y="62" width="116" height="116" fill="var(--wl-chip)" stroke="var(--line-strong)" />
      <rect x="264" y="74" width="92" height="92" fill="var(--surface)" stroke="var(--line)" />
      <foreignObject x="280" y="94" width="60" height="54">
        <div style={{ display: "flex", justifyContent: "center" }}>
          <ShipGlyph size={50} />
        </div>
      </foreignObject>
    </svg>
  );
}

/* halftone dot fields fading in from the bottom corners */
function DotFields() {
  const dots = {
    backgroundImage: "radial-gradient(circle, var(--wl-dot) 1.6px, transparent 2px)",
    backgroundSize: "16px 16px",
  };
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[46vh] min-h-[280px]">
      <div
        className="absolute bottom-0 left-0 h-full w-[34%]"
        style={{ ...dots, maskImage: "linear-gradient(to top right, #000 0%, transparent 62%)", WebkitMaskImage: "linear-gradient(to top right, #000 0%, transparent 62%)" }}
      />
      <div
        className="absolute bottom-0 right-0 h-full w-[34%]"
        style={{ ...dots, maskImage: "linear-gradient(to top left, #000 0%, transparent 62%)", WebkitMaskImage: "linear-gradient(to top left, #000 0%, transparent 62%)" }}
      />
    </div>
  );
}

/* a few loose solder specks around the page */
const SPECKS = [
  [8, 34],
  [37, 9],
  [62, 7],
  [93, 46],
  [5, 58],
  [96, 22],
];

/* ---------------- form + confirmation ---------------- */
function Signup({ onDone }: { onDone: () => void }) {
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
    <form onSubmit={submit} noValidate className="mx-auto mt-8 w-full max-w-[420px]">
      <div className="flex">
        <label htmlFor="wl-email" className="sr-only">
          Email
        </label>
        <input
          id="wl-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          className="wl-input"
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
          className="wl-submit"
          label="Claim a pin"
          hoverLabel={
            <>
              Get on the list <ArrowRightIcon />
            </>
          }
          disabled={busy || !email.includes("@")}
        />
      </div>
      <p className="mono mt-3 text-[11px]" style={{ color: err ? "var(--danger)" : "var(--ink-3)" }} role={err ? "alert" : undefined}>
        {err ?? "One email when the doors open. That's it."}
      </p>
    </form>
  );
}

function Confirmation() {
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState(SITE_URL);
  useEffect(() => setUrl(window.location.origin + window.location.pathname), []);
  const share = `${SHARE_TEXT} ${url}`;
  const copy = async () => {
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };
  return (
    <div className="mx-auto mt-8 w-full max-w-[420px]" role="status" style={{ animation: "pop-in-flat .25s ease" }}>
      <p className="flex items-center justify-center gap-2 text-[15px] font-medium">
        <span className="led" data-on="true" />
        You&apos;re on the board.
      </p>
      <div className="mt-4 flex">
        <span className="wl-input mono flex items-center truncate text-[12.5px]">{url.replace(/^https?:\/\//, "")}</span>
        <FlipButton
          size="lg"
          className="wl-submit"
          label={copied ? "Copied!" : "Bring a builder"}
          hoverLabel={
            copied ? (
              "Copied!"
            ) : (
              <>
                <CopyIcon size={14} /> Copy link
              </>
            )
          }
          flipped={copied}
          onClick={copy}
        />
      </div>
      <div className="mt-3 flex items-center justify-center gap-1">
        <a className="icon-btn" href={`https://x.com/intent/post?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer" aria-label="Post to X">
          <XIcon />
        </a>
        <a className="icon-btn" href={`https://www.threads.net/intent/post?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer" aria-label="Post to Threads">
          <ThreadsIcon />
        </a>
      </div>
    </div>
  );
}

/* ---------------- pixel icons for the feature columns ---------------- */
// each string is a row of an 11x11 grid; "#" = filled pixel
const PIXELS: Record<string, string[]> = {
  room: [
    "...........",
    ".#########.",
    ".#.......#.",
    ".#.#####.#.",
    ".#.#...#.#.",
    ".#.#...#.#.",
    ".#.#..##.#.",
    ".#.#...#.#.",
    ".#.#...#.#.",
    "##########.",
    "...........",
  ],
  noDm: [
    "...........",
    ".########..",
    ".#......#.#",
    ".#.####.#.#",
    ".#......#.#",
    ".#.##...#.#",
    ".########.#",
    ".#.......#.",
    "##......#..",
    "#......#...",
    "...........",
  ],
  ship: [
    ".....#.....",
    "....###....",
    "....#.#....",
    "...##.##...",
    "...#...#...",
    "...#.#.#...",
    "...#...#...",
    "..##...##..",
    ".#.#####.#.",
    ".....#.....",
    "....#.#....",
  ],
};

function PixelIcon({ name }: { name: keyof typeof PIXELS }) {
  const rows = PIXELS[name];
  return (
    <svg viewBox="0 0 11 11" width="30" height="30" shapeRendering="crispEdges" aria-hidden="true">
      {rows.flatMap((row, y) => [...row].map((c, x) => (c === "#" ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="var(--ink)" /> : null)))}
    </svg>
  );
}

const COLUMNS: { icon: keyof typeof PIXELS; title: string; body: string }[] = [
  { icon: "room", title: "One room at a time.", body: "Pick a room, pull up a chair. AOL-style enter and leave logs, minus the dial-up screech." },
  { icon: "noDm", title: "No DMs. Ever.", body: "Everything happens in the open. No cold pitches, no unread inbox guilt." },
  { icon: "ship", title: "Built for shipping.", body: "/ship cards, copyable /prompt cards, shared /sprint timers and a monthly proof-of-work sheet." },
];

function FeaturedStrip() {
  if (!FEATURED.length) return null;
  return (
    <section className="relative mx-auto w-full max-w-[640px] px-5 pb-16 text-center">
      <div className="mx-auto mb-8 h-px w-[260px]" style={{ background: "var(--line)" }} />
      <p className="text-[13px] text-ink-3">Featured on</p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-9 gap-y-4">
        {FEATURED.map((f) => (
          <a key={f.name} href={f.href} target="_blank" rel="noopener noreferrer" className="opacity-70 grayscale transition-opacity hover:opacity-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.logo} alt={f.name} className="h-7 w-auto" />
          </a>
        ))}
      </div>
    </section>
  );
}

/* ---------------- page ---------------- */
export function WaitlistPage() {
  const [joined, setJoined] = useState(false);

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[100dvh] min-h-[760px] overflow-hidden">
        <DotFields />
        {SPECKS.map(([x, y]) => (
          <span key={`${x}-${y}`} className="absolute h-[6px] w-[6px]" style={{ left: `${x}%`, top: `${y}%`, background: "var(--line-strong)" }} />
        ))}
      </div>

      <header className="relative flex items-center justify-between px-5 py-4 sm:px-10 sm:py-5">
        <GoneShippingLogo variant="navbar" size={26} />
        <div className="flex items-center gap-4">
          <ThemeToggle />
          <a href={`mailto:${CONTACT}`} className="flip flip-primary wl-square" aria-label="Contact">
            <span className="flip-track">
              <span>Contact</span>
              <span aria-hidden="true">Say hi</span>
            </span>
          </a>
        </div>
      </header>

      <main className="relative flex min-h-[calc(100dvh-76px)] flex-col items-center justify-center px-5 pb-20 pt-4 text-center sm:px-6">
        <ChipArt />

        <span className="wl-bracket mt-8">EARLY ACCESS · FIRST 50 GET THE FOUNDERS CROWN</span>

        <h1 className="wl-title mt-5">
          Building alone <del className="strike">is lonely</del> doesn&apos;t have to be.
        </h1>
        <p className="mx-auto mt-4 max-w-[460px] text-[15px] leading-relaxed text-ink-2">
          A chill chat room for AI builders, vibe coders and late-night shippers. One room at a time. No DMs.
        </p>

        {joined ? <Confirmation /> : <Signup onDone={() => setJoined(true)} />}
      </main>

      <FeaturedStrip />

      <section className="relative mx-auto grid w-full max-w-[1000px] gap-3 px-5 pb-20 sm:grid-cols-3 sm:px-6">
        {COLUMNS.map((c) => (
          <div key={c.title} className="wl-col">
            <PixelIcon name={c.icon} />
            <h2 className="mt-5 text-[16px]">{c.title}</h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">{c.body}</p>
          </div>
        ))}
      </section>

      <footer className="mono relative flex flex-wrap items-center justify-between gap-3 px-5 pb-5 text-[10.5px] text-ink-3 sm:px-10">
        <span className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/founder.webp" alt="" width={20} height={20} className="h-5 w-5 rounded-full object-cover" />
          Built by Allie, PIN #0001
        </span>
        <span className="flex gap-4">
          <a className="text-link" href={`mailto:${CONTACT}?subject=${encodeURIComponent("Gone Shipping sidebar sponsor slot")}`}>
            Sponsor
          </a>
          <Link className="text-link" href="/terms">
            Terms
          </Link>
          <Link className="text-link" href="/privacy">
            Privacy
          </Link>
        </span>
      </footer>
    </div>
  );
}
