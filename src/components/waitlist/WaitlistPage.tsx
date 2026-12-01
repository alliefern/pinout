"use client";

import { useEffect, useState, type ReactNode } from "react";
import { PinoutLogo } from "../PinoutLogo";
import { ThemeToggle } from "../HeaderToggles";
import { ArrowRightIcon, BoltIcon, BugIcon, FireIcon, ThreadsIcon, XIcon } from "../Icons";
import { Avatar, Flag, FlipButton } from "../ui";
import { LaunchPassCard } from "../cards";
import type { Profile } from "@/lib/types";

const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "hello@pinout.chat";
const SHARE_TEXT =
  "Just grabbed a spot on Pinout, a quiet AOL-style chat room for AI builders. One room at a time, no DMs, no sneaky link-farming, just shipping. Come claim a low pin number:";

/* ---------------- email capture ---------------- */
function SignupForm({ onDone }: { onDone: () => void }) {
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
    <form onSubmit={submit} className="mt-7 max-w-[460px]" noValidate>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="wl-email" className="sr-only">
          Email
        </label>
        <input
          id="wl-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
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
          className="sm:min-w-[180px]"
        />
      </div>
      {err ? (
        <p className="mono mt-2.5 text-[11.5px]" style={{ color: "var(--danger)" }} role="alert">
          {err}
        </p>
      ) : (
        <p className="mt-2.5 text-[12.5px] text-ink-3">
          No spam. Just one email when the doors open. We&apos;re too busy fighting CSS to write a weekly newsletter.
        </p>
      )}
    </form>
  );
}

function Confirmation() {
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
    <div className="mt-7 max-w-[520px] rounded-xl border p-5" style={{ borderColor: "var(--line)", background: "var(--surface)", boxShadow: "var(--shadow)", animation: "pop-in-flat .25s ease" }} role="status">
      <div className="flex items-center gap-2">
        <span className="led" data-on="true" />
        <h2 className="text-[19px]">You&apos;re on the board.</h2>
      </div>
      <p className="mt-2 text-[14px] text-ink-2">
        Spot saved. Keep an eye on your inbox for your invite link so you can grab your handle and lock in your permanent Pin
        number before the bots wake up.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <FlipButton label={copied ? "Copied!" : "Bring a builder"} hoverLabel={copied ? "Copied!" : "Copy link"} flipped={copied} onClick={copy} />
        <a
          className="icon-btn h-[34px] w-[34px] border"
          style={{ borderColor: "var(--line)" }}
          href={`https://x.com/intent/post?text=${encodeURIComponent(share)}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Post to X"
          data-tip="Post to X"
        >
          <XIcon />
        </a>
        <a
          className="icon-btn h-[34px] w-[34px] border"
          style={{ borderColor: "var(--line)" }}
          href={`https://www.threads.net/intent/post?text=${encodeURIComponent(share)}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Post to Threads"
          data-tip="Post to Threads"
        >
          <ThreadsIcon />
        </a>
      </div>
    </div>
  );
}

/* ---------------- live preview teaser ---------------- */
function Stamp({ icon, n, label }: { icon: ReactNode; n: number; label: string }) {
  return (
    <button type="button" className="stamp-chip" data-tip={label} aria-label={`${label} ${n}`}>
      {icon}
      {n}
    </button>
  );
}

function MockLine({
  handle,
  pin,
  country,
  time,
  children,
}: {
  handle: string;
  pin: string;
  country: string;
  time: string;
  children: ReactNode;
}) {
  return (
    <div className="flex gap-3 px-4 py-1.5 sm:px-5">
      <Avatar profile={{ handle, avatar_url: null, pin: 0 }} size={30} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-1.5">
          <span className="text-[13.5px] font-semibold">{handle}</span>
          <Flag code={country} size={10} />
          <span className="mono text-[10.5px] font-semibold text-ink-2">{pin}</span>
          <span className="mono text-[10.5px] text-ink-3">{time}</span>
        </div>
        {children}
      </div>
    </div>
  );
}

function PreviewTeaser() {
  return (
    <div className="overflow-hidden rounded-xl border" style={{ borderColor: "var(--line)", background: "var(--bg)", boxShadow: "var(--shadow-pop)" }}>
      <div className="flex items-center gap-2 border-b px-4 py-2.5 sm:px-5" style={{ borderColor: "var(--line)", background: "var(--surface)" }}>
        <span className="flex gap-1.5" aria-hidden="true">
          <span className="h-2 w-2 rounded-full" style={{ background: "var(--line-strong)" }} />
          <span className="h-2 w-2 rounded-full" style={{ background: "var(--line-strong)" }} />
          <span className="h-2 w-2 rounded-full" style={{ background: "var(--line-strong)" }} />
        </span>
        <span className="ml-2 text-[14px] font-semibold">
          <span className="text-ink-3">#</span>vibe-coding
        </span>
        <span className="mono ml-auto flex items-center gap-1.5 text-[10.5px] text-ink-3">
          <span className="led" data-on="true" />3
        </span>
      </div>
      <div className="space-y-2 py-4">
        <div className="mono px-4 text-[11.5px] text-ink-3 sm:px-5">* allie has entered the room.</div>
        <MockLine handle="allie" pin="PIN #0001" country="US" time="1:04 AM">
          <div className="ship" data-fresh="false">
            <span className="ship-stamp">SHIPPED</span>
            <div className="pr-20 text-[14px] leading-snug">Just wired up a new prompt studio. Only broke prod twice.</div>
          </div>
          <div className="mt-1.5 flex gap-1">
            <Stamp icon={<BoltIcon size={13} />} n={12} label="HYPE" />
            <Stamp icon={<FireIcon size={13} />} n={8} label="COOKING" />
          </div>
        </MockLine>
        <MockLine handle="dev_kai" pin="PIN #0014" country="GB" time="1:05 AM">
          <div className="text-[14px]">Those are rookie numbers. I deleted my whole database before breakfast.</div>
          <div className="mt-1.5 flex gap-1">
            <Stamp icon={<BugIcon size={13} />} n={15} label="RELATABLE" />
          </div>
        </MockLine>
      </div>
      <div className="mono flex items-center gap-1.5 border-t px-4 py-2 text-[11px] text-ink-3 sm:px-5" style={{ borderColor: "var(--line)" }}>
        <span className="typing-dots">
          <span />
          <span />
          <span />
        </span>
        maya is cooking...
      </div>
    </div>
  );
}

/* ---------------- sample launch pass beside the note ---------------- */
const SAMPLE_PIN: Profile = {
  id: "sample",
  pin: 1,
  handle: "allie",
  country: "US",
  timezone: "America/New_York",
  avatar_url: null,
  status: "building",
  wiring_note: null,
  wiring_note_at: null,
  stack_tags: [],
  socials: {},
  card_theme: "paper",
  is_admin: false,
  banned_at: null,
  last_seen_at: null,
  created_at: "2026-12-01T00:00:00.000Z",
};

function LaunchPassPreview() {
  // the exported card is 600x750 with a 28px paper margin; show just the card, 340px wide
  const scale = 300 / 544;
  return (
    <figure className="mx-auto w-[300px] max-w-full lg:w-[300px]">
      <div
        className="overflow-hidden rounded-[11px]"
        style={{ width: 300, height: 694 * scale, boxShadow: "var(--shadow-pop)", transform: "rotate(1.5deg)" }}
        aria-hidden="true"
      >
        <div style={{ width: 600, height: 750, transform: `scale(${scale}) translate(-28px, -28px)`, transformOrigin: "top left" }}>
          <LaunchPassCard profile={SAMPLE_PIN} />
        </div>
      </div>
      <figcaption className="mono mt-5 text-center text-[11px] text-ink-3">Every pin gets a launch pass.</figcaption>
    </figure>
  );
}

/* ---------------- page ---------------- */
const VIBES: { title: string; body: ReactNode }[] = [
  {
    title: "One room at a time.",
    body: (
      <>
        Pick <code className="mono text-[12px]">#vibe-coding</code>, <code className="mono text-[12px]">#ship-it</code>, or{" "}
        <code className="mono text-[12px]">#rubber-duck</code> and pull up a chair. Classic AOL-style enter and leave logs make the
        room feel physically inhabited (minus the 56k dial-up screech).
      </>
    ),
  },
  {
    title: "No DMs. Ever.",
    body: 'Everything happens in the open. Zero unread inbox guilt, zero "quick question" cold pitches, just builders talking shop.',
  },
  {
    title: "Your card, your era.",
    body: "Hover over any name to see their live local time, stack tags, and a custom profile card theme: Paper, 1990s, 2000s, PCB Green, Rainbow, and a full Pride suite.",
  },
  {
    title: "Built for shipping.",
    body: (
      <>
        Share one-click <code className="mono text-[12px]">/prompt</code> cards, join shared <code className="mono text-[12px]">/sprint</code>{" "}
        timers, vote on physical dip-switch polls, and export your monthly proof-of-work stats sheet.
      </>
    ),
  },
];

export function WaitlistPage() {
  const [joined, setJoined] = useState(false);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-[56px] items-center justify-between px-4 sm:px-6">
        <PinoutLogo variant="navbar" size={26} />
        <div className="flex items-center gap-3">
          <span className="pill hidden sm:inline-flex">
            <span className="led" data-on="true" style={{ animation: "led-pulse 1.6s ease-out infinite" }} />
            BOARD STATUS: WIRING UP
          </span>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1">
        {/* hero */}
        <section className="mx-auto max-w-[1080px] px-5 pb-20 pt-8 sm:px-6 lg:pt-14">
          <span className="pill mb-6 sm:hidden">
            <span className="led" data-on="true" style={{ animation: "led-pulse 1.6s ease-out infinite" }} />
            BOARD STATUS: WIRING UP
          </span>
          <h1 className="mega" aria-label="Building alone doesn't have to be lonely.">
            <span aria-hidden="true">
              BUILDING ALONE <del className="strike">IS LONELY.</del> <span className="whitespace-nowrap">DOESN&apos;T HAVE</span> TO BE LONELY.
            </span>
          </h1>
          <div className="mt-10 grid items-start gap-12 lg:grid-cols-[1fr_1fr]">
            <div>
              <p className="max-w-[460px] text-[17px] leading-relaxed text-ink-2 sm:text-[19px]">
                Pinout is a fast, chill chat room wiring builders together across the world.
              </p>
              {joined ? <Confirmation /> : <SignupForm onDone={() => setJoined(true)} />}
            </div>
            <PreviewTeaser />
          </div>
        </section>

        {/* early access */}
        <section className="mx-auto max-w-[1080px] px-5 pb-20 sm:px-6">
          <div
            className="grid items-center gap-10 rounded-[14px] border px-6 py-10 sm:px-10 lg:grid-cols-[1fr_300px] lg:gap-16"
            style={{ borderColor: "var(--line)", background: "var(--surface)", boxShadow: "var(--shadow)" }}
          >
            <div>
              <h2 className="mega-2">EARLY ACCESS OPENS SOON.</h2>
              <p className="mt-5 max-w-[520px] text-[16px] leading-relaxed text-ink-2 sm:text-[17px]">
                First 500 builders lock in permanent low Pin numbers <span className="mono text-[14px] text-ink">(PIN #0001 - #0500)</span>!
              </p>
            </div>
            <LaunchPassPreview />
          </div>
        </section>

        {/* the vibe */}
        <section className="mx-auto max-w-[1080px] px-5 pb-20 sm:px-6">
          <div className="grid gap-3 sm:grid-cols-2">
            {VIBES.map((v) => (
              <div key={v.title} className="rounded-[10px] border p-5 sm:p-6" style={{ borderColor: "var(--line)", background: "var(--surface)", boxShadow: "var(--shadow)" }}>
                <h3 className="text-[15.5px]">{v.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">{v.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* founder's note + photo */}
        <section className="mx-auto grid max-w-[1080px] items-start gap-10 px-5 pb-24 sm:px-6 lg:grid-cols-[340px_1fr] lg:gap-12">
          <figure className="mx-auto w-[300px] max-w-full lg:sticky lg:top-8 lg:mt-4 lg:w-full">
            <div className="relative rounded-[6px] p-3 pb-12" style={{ background: "#FFFFFF", boxShadow: "var(--shadow-pop)", transform: "rotate(-2deg)" }}>
              <span
                aria-hidden="true"
                className="absolute -top-3 left-1/2 z-10 h-6 w-24 -translate-x-1/2 rotate-3 rounded-[2px]"
                style={{ background: "color-mix(in srgb, #D98A4E 24%, #FFFFFF)", border: "1px solid color-mix(in srgb, #D98A4E 32%, #E2E0D8)" }}
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/founder.webp" alt="Allie, Pinout's founder, throwing a peace sign in the car" width={720} height={720} className="block aspect-square w-full rounded-[3px] object-cover" loading="lazy" />
              <figcaption className="mono absolute bottom-4 left-0 right-0 text-center text-[11.5px]" style={{ color: "#18181B" }}>
                PIN #0001
              </figcaption>
            </div>
          </figure>
          <article
            className="relative rounded-[10px] border px-6 pb-7 pt-8 sm:px-9"
            style={{ borderColor: "var(--line)", background: "var(--surface)", boxShadow: "var(--shadow)" }}
          >
            <div className="mono text-[10.5px] tracking-[0.16em] text-ink-3">A NOTE FROM PIN #0001</div>
            <div className="mt-5 space-y-4 text-[15px] leading-[1.65] text-ink-2">
              <p className="display text-[19px] text-ink">Building alone is genuinely lonely.</p>
              <p>
                Before I started wiring up Pinout, I joined at least eight different AI dev chats looking for my people. Every single
                one was more disappointing than the last. They were just endless feeds of &quot;hey guys check out my new AI
                wrapper!&quot; followed by total radio silence. People sneaking in to farm users, dropping a link, and vanishing.
                Nobody actually cared about what anyone else was making.
              </p>
              <p className="display text-[17px] text-ink">Here, we care.</p>
              <p>
                Pinout is for the late-night builders. The vibe coders surviving on iced coffee and a prayer. The aspirational devs
                figuring it out in real time who just want someone in the room to cheer when the build finally passes at 1 AM.
              </p>
              <p>
                This is for people who actually have something to say, not silent lurkers and not growth hackers hunting for clicks.
                That is why there are no DMs, why you can only be in one room at a time, and why we keep the signal clean.
              </p>
              <p>Pull up a chair. Let&apos;s build together.</p>
              <p className="mono pt-1 text-[12.5px] text-ink">Allie, PIN #0001</p>
            </div>
          </article>
        </section>
      </main>

      <footer className="border-t" style={{ borderColor: "var(--line)" }}>
        <div className="mx-auto flex max-w-[1080px] flex-col gap-4 px-5 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <PinoutLogo variant="navbar" size={20} />
            <span className="text-[12.5px] text-ink-3">Built for people who actually ship.</span>
          </div>
          <div className="flex items-center gap-2 text-[12.5px]">
            <span className="text-ink-3">Building a tool for AI makers?</span>
            <a
              className="font-medium underline decoration-[var(--line-strong)] underline-offset-2 hover:decoration-[var(--ink)]"
              href={`mailto:${CONTACT}?subject=${encodeURIComponent("Pinout sidebar sponsor slot")}&body=${encodeURIComponent("Tool name:\nURL:\n1-line pitch (65 chars):\n")}`}
            >
              Sponsor a sidebar slot
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
