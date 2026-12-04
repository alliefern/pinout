"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { backend } from "@/lib/backend";
import { FOUNDING_PINS } from "@/lib/constants";
import { GoneShippingLogo } from "../GoneShippingLogo";
import { ThemeToggle } from "../HeaderToggles";
import { ArrowRightIcon, GitHubIcon, GoogleIcon } from "../Icons";
import { Crown, FlipButton } from "../ui";

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

export function AuthPage({ mode }: { mode: "signup" | "login" }) {
  const router = useRouter();
  const signup = mode === "signup";
  const [email, setEmail] = useState("");
  const [news, setNews] = useState(false);
  const [busy, setBusy] = useState<"google" | "github" | "email" | null>(null);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    backend.getUserId().then((id) => id && router.replace("/chat"));
  }, [router]);

  useEffect(() => {
    if (!card.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      gsap.from(".auth-card", { y: 18, opacity: 0, scale: 0.98, duration: 0.55, ease: "back.out(1.8)" });
      gsap.from(".auth-card > *", { y: 10, opacity: 0, duration: 0.45, stagger: 0.05, ease: "power3.out", delay: 0.1 });
    }, card);
    return () => ctx.revert();
  }, []);

  const oauth = async (p: "google" | "github") => {
    setBusy(p);
    try {
      await backend.signIn(p);
    } finally {
      setTimeout(() => setBusy(null), 4000);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const addr = email.trim().toLowerCase();
    if (!EMAIL_RE.test(addr)) {
      setErr("That email doesn't look right.");
      return;
    }
    setErr(null);
    setBusy("email");
    try {
      // updates are opt-in only: nothing is sent to the list unless they tick the box
      if (signup && news) void fetch("/api/waitlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: addr, ref: "signup" }) });
      const r = await backend.signInWithEmail(addr);
      if (r === "sent") setSent(true);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Couldn't send the link. Try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <main ref={card} className="home flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-5 py-4">
        <Link href="/" aria-label="Gone Shipping home">
          <GoneShippingLogo variant="navbar" size={24} />
        </Link>
        <ThemeToggle />
      </header>

      <div className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="auth-card">
          {sent ? (
            <>
              <h1 className="auth-title">Check your inbox.</h1>
              <p className="auth-sub">
                We sent a sign-in link to <strong className="text-ink">{email.trim()}</strong>. Open it on this device and you&apos;re in.
              </p>
              <button type="button" className="email-link mt-2 self-start" onClick={() => setSent(false)}>
                Use a different email
              </button>
            </>
          ) : (
            <>
              <h1 className="auth-title">{signup ? "Claim your pin." : "Welcome back."}</h1>
              <p className="auth-sub">{signup ? "Pick how you want to plug in. Your pin number is yours for good." : "Plug back in to the board."}</p>

              <div className="flex flex-col gap-2.5">
                <FlipButton
                  size="lg"
                  variant="ghost"
                  icon={<GoogleIcon />}
                  label={signup ? "Register with Google" : "Log in with Google"}
                  hoverLabel={
                    <>
                      Plug in <ArrowRightIcon />
                    </>
                  }
                  onClick={() => oauth("google")}
                  disabled={busy !== null}
                  flipped={busy === "google"}
                />
                <FlipButton
                  size="lg"
                  variant="primary"
                  icon={<GitHubIcon />}
                  label={signup ? "Register with GitHub" : "Log in with GitHub"}
                  hoverLabel={
                    <>
                      Plug in <ArrowRightIcon />
                    </>
                  }
                  onClick={() => oauth("github")}
                  disabled={busy !== null}
                  flipped={busy === "github"}
                />
              </div>

              <div className="auth-or">
                <span>or</span>
              </div>

              <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
                <label className="label" htmlFor="auth-email">
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  className="field -mt-1.5"
                  placeholder="you@yourthing.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                {signup && (
                  <label className="flex items-start gap-2 text-[12.5px] text-ink-2">
                    <input type="checkbox" className="mt-[3px] accent-[var(--signal)]" checked={news} onChange={(e) => setNews(e.target.checked)} />
                    Email me the occasional Gone Shipping update. Optional, and you can unsubscribe anytime.
                  </label>
                )}
                {err && (
                  <p className="text-[12.5px]" style={{ color: "var(--danger)" }}>
                    {err}
                  </p>
                )}
                <FlipButton
                  type="submit"
                  size="lg"
                  variant="primary"
                  label={busy === "email" ? "Sending…" : "Email me a sign-in link"}
                  hoverLabel={
                    <>
                      Send it <ArrowRightIcon />
                    </>
                  }
                  disabled={busy !== null}
                />
              </form>

              {signup && (
                <p className="founder-note mt-1 self-start">
                  <Crown width={16} />
                  <span>The first {FOUNDING_PINS} people to register wear the founders crown.</span>
                </p>
              )}

              <p className="text-[13px] text-ink-3">
                {signup ? (
                  <>
                    Already have a pin?{" "}
                    <Link href="/login" className="text-link">
                      Log in
                    </Link>
                  </>
                ) : (
                  <>
                    New here?{" "}
                    <Link href="/signup" className="text-link">
                      Register
                    </Link>
                  </>
                )}
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
