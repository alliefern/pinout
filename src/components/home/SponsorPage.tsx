"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { backend } from "@/lib/backend";
import type { SponsorPackage } from "@/lib/types";
import { GoneShippingLogo } from "../GoneShippingLogo";
import { ThemeToggle } from "../HeaderToggles";
import { ArrowRightIcon, CheckIcon } from "../Icons";
import { FlipButton, useToast } from "../ui";
import { SITE_HOST } from "@/lib/constants";

const PACKAGES: {
  id: SponsorPackage;
  name: string;
  price: string;
  per: string;
  line: string;
  perks: string[];
  note?: string;
}[] = [
  {
    id: "launch_week",
    name: "Launch Week",
    price: "$49",
    per: "one week",
    line: "For a launch, a new feature or a test run.",
    perks: ["Your card in the sidebar for 7 days", "Shares the slot with up to 2 others", "Impressions and clicks when it ends"],
  },
  {
    id: "signal",
    name: "Signal",
    price: "$149",
    per: "a month",
    line: "Steady presence where builders hang out.",
    perks: ["Your card in the sidebar all month", "Shares the slot with up to 2 others", "Monthly impressions and clicks", "Change your line whenever you want"],
  },
  {
    id: "mainboard",
    name: "Mainboard",
    price: "$399",
    per: "a month",
    line: "Own the slot. One sponsor at a time.",
    perks: [
      "The only card in the sidebar, no rotation",
      "Named on the homepage as a sponsor",
      "A mention in the Gone Shipping update email",
      "Monthly impressions and clicks",
    ],
    note: "One slot",
  },
];

const RULES = [
  { title: "It always says AD.", body: "People know what they're looking at. That's why they trust the card enough to click it." },
  {
    title: "Real numbers only.",
    body: "Gone Shipping is new, so we won't quote audience sizes we don't have. You get the impressions and clicks your card actually got.",
  },
  { title: "Builders' tools only.", body: "We take products people here would use, and we'll say no to anything that isn't a fit." },
];

gsap.registerPlugin(ScrollTrigger);

const URL_RE = /^https?:\/\/\S+\.\S+/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function SponsorPage() {
  const toast = useToast();
  const root = useRef<HTMLDivElement>(null);
  const [pkg, setPkg] = useState<SponsorPackage>("signal");
  const [form, setForm] = useState({ tool_name: "", url: "", pitch: "", email: "", notes: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const valid = useMemo(
    () => form.tool_name.trim() && URL_RE.test(form.url.trim()) && form.pitch.trim() && EMAIL_RE.test(form.email.trim()),
    [form],
  );
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  useEffect(() => {
    if (!root.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      gsap.from(".sp-hero > *", { y: 16, opacity: 0, duration: 0.6, stagger: 0.07, ease: "power3.out" });
      gsap.fromTo(
        ".sp-plan",
        { y: 28, opacity: 0, scale: 0.97 },
        { y: 0, opacity: 1, scale: 1, duration: 0.65, stagger: 0.08, ease: "back.out(1.7)", delay: 0.2 },
      );
      gsap.utils.toArray<HTMLElement>(".sp-reveal").forEach((el) => {
        gsap.from(el, {
          y: 24,
          opacity: 0,
          duration: 0.6,
          ease: "power3.out",
          easeReverse: "power1.in",
          scrollTrigger: { trigger: el, start: "top 85%", toggleActions: "play none none reverse" },
        });
      });
    }, root);
    return () => ctx.revert();
  }, []);

  const choose = (id: SponsorPackage) => {
    setPkg(id);
    document.getElementById("sp-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    try {
      await backend.createSponsorInquiry({
        tool_name: form.tool_name.trim().slice(0, 60),
        url: form.url.trim().slice(0, 300),
        pitch: form.pitch.trim().slice(0, 65),
        email: form.email.trim(),
        package: pkg,
        notes: form.notes.trim() ? form.notes.trim().slice(0, 500) : null,
      });
      setDone(true);
    } catch {
      toast("Couldn't send. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={root} className="home">
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <Link href="/" aria-label="Gone Shipping home">
          <GoneShippingLogo variant="navbar" size={24} />
        </Link>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link href="/" className="back-pill">
            Back
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1120px] px-4 pb-20">
        <section className="sp-hero flex flex-col items-center pt-10 text-center sm:pt-16">
          <h1 className="closer-title max-w-[18ch]">Put your tool in front of people who build with AI.</h1>
          <p className="hero-sub">
            Gone Shipping is a chat room where builders hang out, ship, and swap what&apos;s working. Sponsors get one quiet, labeled card in the
            sidebar. No banners, no popups, no DMs.
          </p>
        </section>

        <section className="mt-12 grid gap-4 md:grid-cols-3" aria-label="Packages">
          {PACKAGES.map((p) => (
            <article key={p.id} className="sp-plan" data-on={pkg === p.id ? "true" : undefined}>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-[17px]">{p.name}</h2>
                {p.note && <span className="sp-badge">{p.note}</span>}
              </div>
              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="sp-price">{p.price}</span>
                <span className="text-[13px] text-ink-3">{p.per}</span>
              </div>
              <p className="mt-2 text-[13.5px] text-ink-2">{p.line}</p>
              <ul className="mt-4 flex-1 space-y-2">
                {p.perks.map((perk) => (
                  <li key={perk} className="flex gap-2 text-[13.5px] leading-snug">
                    <span className="mt-[2px] flex-none text-[var(--signal)]">
                      <CheckIcon size={14} />
                    </span>
                    {perk}
                  </li>
                ))}
              </ul>
              <FlipButton
                className="mt-5 w-full"
                variant={p.id === "mainboard" ? "primary" : "ghost"}
                label={pkg === p.id ? "Selected" : `Choose ${p.name}`}
                hoverLabel={
                  <>
                    Let&apos;s talk <ArrowRightIcon />
                  </>
                }
                onClick={() => choose(p.id)}
              />
            </article>
          ))}
        </section>

        <div className="sp-reveal mt-10 flex justify-center">
          <p className="founder-note">
            <span>Founding sponsors: the first three lock their price for 12 months.</span>
          </p>
        </div>

        <section className="sp-reveal mt-16 grid gap-6 md:grid-cols-3">
          {RULES.map((r) => (
            <div key={r.title}>
              <h3 className="text-[15px]">{r.title}</h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">{r.body}</p>
            </div>
          ))}
        </section>

        <section id="sp-form" className="sp-reveal mt-16 grid scroll-mt-6 gap-8 md:grid-cols-[1.1fr_0.9fr]">
          <div className="auth-card w-full max-w-none">
            {done ? (
              <>
                <h2 className="auth-title">Got it.</h2>
                <p className="auth-sub">We&apos;ll reply by email with next steps. Billing is a simple monthly invoice, and you can stop anytime.</p>
              </>
            ) : (
              <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
                <h2 className="auth-title">Request a slot</h2>
                <div className="sp-pkgs" role="radiogroup" aria-label="Package">
                  {PACKAGES.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={pkg === p.id}
                      className="sp-pkg"
                      data-on={pkg === p.id ? "true" : undefined}
                      onClick={() => setPkg(p.id)}
                    >
                      <span className="font-semibold">{p.name}</span>
                      <span className="text-ink-3">
                        {p.price} {p.per}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="sp-name">
                      Tool name
                    </label>
                    <input id="sp-name" className="field" value={form.tool_name} onChange={set("tool_name")} maxLength={60} />
                  </div>
                  <div>
                    <label className="label" htmlFor="sp-url">
                      URL
                    </label>
                    <input id="sp-url" className="field" value={form.url} onChange={set("url")} placeholder="https://" maxLength={300} />
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="sp-pitch">
                    One line about it
                  </label>
                  <input id="sp-pitch" className="field" value={form.pitch} onChange={set("pitch")} maxLength={65} />
                  <div className="mono mt-1 text-right text-[10px] text-ink-3">{form.pitch.length}/65</div>
                </div>
                <div>
                  <label className="label" htmlFor="sp-email">
                    Your email
                  </label>
                  <input id="sp-email" type="email" className="field" value={form.email} onChange={set("email")} />
                </div>
                <div>
                  <label className="label" htmlFor="sp-notes">
                    Anything else? <span className="text-ink-3">(optional)</span>
                  </label>
                  <textarea id="sp-notes" className="field min-h-[72px] resize-none" value={form.notes} onChange={set("notes")} maxLength={500} />
                </div>
                <FlipButton
                  type="submit"
                  size="lg"
                  variant="primary"
                  label={busy ? "Sending…" : "Send request"}
                  hoverLabel={
                    <>
                      Plug it in <ArrowRightIcon />
                    </>
                  }
                  disabled={!valid || busy}
                />
              </form>
            )}
          </div>

          <aside className="flex flex-col gap-3">
            <h3 className="text-[15px]">Your card, as builders will see it</h3>
            <div className="sp-preview">
              <div className="mb-1.5 flex items-center justify-between px-0.5">
                <span className="micro">Recommended</span>
                <span className="mono rounded-[4px] border px-1 text-[9px] leading-[14px] text-ink-3" style={{ borderColor: "var(--line)" }}>
                  AD
                </span>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg border p-2.5" style={{ borderColor: "var(--line)", background: "var(--surface)" }}>
                <span
                  className="display flex h-7 w-7 flex-none items-center justify-center rounded-[7px] text-[13px]"
                  style={{ background: "var(--ink)", color: "var(--bg)" }}
                  aria-hidden="true"
                >
                  {(form.tool_name.trim() || "Y").slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold">{form.tool_name.trim() || "Your tool"}</span>
                  <span className="block text-[11.5px] leading-snug text-ink-3">{form.pitch.trim() || "Your one line goes here."}</span>
                </span>
              </div>
            </div>
            <p className="text-[12.5px] leading-relaxed text-ink-3">
              It sits in the left sidebar of the chat, under the rooms, on every page of the board. Text-first, your icon, your link.
            </p>
          </aside>
        </section>
      </main>

      <footer className="home-foot mx-auto max-w-[1120px] px-4">
        <span className="mono">{SITE_HOST}</span>
        <span className="flex gap-4">
          <Link href="/terms" className="text-link">
            Terms
          </Link>
          <Link href="/privacy" className="text-link">
            Privacy
          </Link>
        </span>
      </footer>
    </div>
  );
}
