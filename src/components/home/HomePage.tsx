"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { backend } from "@/lib/backend";
import { GoneShippingLogo } from "../GoneShippingLogo";
import { ArrowRightIcon, GitHubIcon, GoogleIcon } from "../Icons";
import { INTRO_BOOT, IntroLoader } from "./IntroLoader";
import { LakeScene } from "./LakeScene";

const HOME_THEME_KEY = "goneshipping-home-theme";
type HomeTheme = "dark" | "light";

/** Runs before paint: the homepage is dark unless this visitor picked light. */
const HOME_THEME_BOOT = `try{document.documentElement.dataset.homeTheme=localStorage.getItem('${HOME_THEME_KEY}')==='light'?'light':'dark'}catch(e){document.documentElement.dataset.homeTheme='dark'}`;

function useAuthState() {
  const [state, setState] = useState<"unknown" | "out" | "in">("unknown");
  useEffect(() => {
    backend
      .getUserId()
      .then((id) => setState(id ? "in" : "out"))
      .catch(() => setState("out"));
  }, []);
  return state;
}

function SunIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4.5" />
      <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
    </svg>
  );
}

export function HomePage({ fontClass = "" }: { fontClass?: string }) {
  const auth = useAuthState();
  const router = useRouter();
  const [theme, setTheme] = useState<HomeTheme>("dark");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<"google" | "github" | null>(null);

  // signed-in people go straight to the chat
  useEffect(() => {
    if (auth === "in") router.replace("/chat");
  }, [auth, router]);

  // if Supabase falls back to the Site URL with a sign-in code, finish the sign-in
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("code");
    if (code) window.location.replace(`/auth/callback?code=${encodeURIComponent(code)}&next=/chat`);
  }, []);

  // one screen, no scrolling
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("gs-noscroll");
    setTheme(root.dataset.homeTheme === "light" ? "light" : "dark");
    return () => root.classList.remove("gs-noscroll");
  }, []);

  const toggleTheme = () => {
    const next: HomeTheme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.homeTheme = next;
    try {
      localStorage.setItem(HOME_THEME_KEY, next);
    } catch {}
  };

  const oauth = async (p: "google" | "github") => {
    setBusy(p);
    try {
      await backend.signIn(p);
    } finally {
      setTimeout(() => setBusy(null), 4000);
    }
  };

  const onIntroDone = useCallback(() => setReady(true), []);

  return (
    <div className={`gs-home ${fontClass} ${ready ? "is-ready" : ""}`}>
      <script dangerouslySetInnerHTML={{ __html: HOME_THEME_BOOT + INTRO_BOOT }} />
      <IntroLoader onDone={onIntroDone} />
      <LakeScene />

      <header className="gs-top">
        <Link href="/" aria-label="Gone Shipping home" className="gs-logo">
          <GoneShippingLogo variant="navbar" size={30} />
        </Link>
        <button
          type="button"
          className="gs-theme"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          title={theme === "dark" ? "Light mode" : "Dark mode"}
        >
          {theme === "dark" ? <SunIcon /> : <MoonIcon />}
        </button>
      </header>

      <main className="gs-main">
        <h1 className="gs-title gs-rise">The only builder&apos;s chatroom you&apos;ll ever need.</h1>
        <p className="gs-sub gs-rise">
          Log in and get to chatting, sharing prompts, reviewing others&apos; work, and asking for feedback. Host sprints, customize your
          profile, and start making friends right away.
        </p>
        <div className="gs-auth gs-rise">
          <div className="gs-buttons">
            <button type="button" className="gs-btn gs-btn-light" onClick={() => oauth("google")} disabled={busy !== null}>
              <GoogleIcon size={18} />
              <span>{busy === "google" ? "Opening Google…" : "Continue with Google"}</span>
            </button>
            <button type="button" className="gs-btn gs-btn-tomato" onClick={() => oauth("github")} disabled={busy !== null}>
              <GitHubIcon size={18} />
              <span>{busy === "github" ? "Opening GitHub…" : "Continue with GitHub"}</span>
            </button>
          </div>
          <Link href="/login" className="gs-email">
            or use your email <ArrowRightIcon size={13} />
          </Link>
        </div>
      </main>
    </div>
  );
}
