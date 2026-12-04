"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { backend } from "@/lib/backend";
import { FOUNDING_PINS, SITE_HOST } from "@/lib/constants";
import type { Sponsor } from "@/lib/types";
import { GoneShippingLogo } from "../GoneShippingLogo";
import { ThemeToggle } from "../HeaderToggles";
import { ArrowRightIcon, GitHubIcon, GoogleIcon } from "../Icons";
import { Crown, FlipButton } from "../ui";
import { INTRO_BOOT, IntroLoader } from "./IntroLoader";
import { VoidPet } from "./VoidPet";

gsap.registerPlugin(ScrollTrigger);

const FEATURES = [
  {
    key: "sumup",
    title: "Sum up",
    line: "Follow the builders you like. One tap gets you their last 24 hours.",
    img: "sumup",
    w: 1000,
    h: 646,
  },
  {
    key: "card",
    title: "A card that's yours",
    line: "Painted themes, frames, your links. Founders wear the crown.",
    img: "card",
    w: 568,
    h: 620,
  },
  {
    key: "feedback",
    title: "Feedback that lands",
    line: "Drop a link, get stars and real notes. No pitch-fests in the main room.",
    img: "feedback",
    w: 1100,
    h: 1241,
  },
];

/** The same shot in both themes; CSS shows the one that matches. */
function Shot({ name, alt, w, h, className = "", eager = false }: { name: string; alt: string; w: number; h: number; className?: string; eager?: boolean }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/home/${name}-light.webp`} alt={alt} width={w} height={h} className={`shot-light ${className}`} loading={eager ? "eager" : "lazy"} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/home/${name}-dark.webp`} alt="" aria-hidden="true" width={w} height={h} className={`shot-dark ${className}`} loading={eager ? "eager" : "lazy"} />
    </>
  );
}

function useAuthState() {
  const [state, setState] = useState<"unknown" | "out" | "in">("unknown");
  useEffect(() => {
    backend
      .getUserId()
      .then((id) => setState(id ? "in" : "out"))
      .catch(() => setState("out"));
  }, []);
  return [state, setState] as const;
}

function useFounders() {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    fetch("/api/founders")
      .then((r) => r.json())
      .then((j) => setLeft(typeof j.remaining === "number" ? j.remaining : null))
      .catch(() => {});
  }, []);
  return left;
}

function Nav({ auth, onLogout }: { auth: "unknown" | "out" | "in"; onLogout: () => void }) {
  return (
    <nav className="home-nav" data-anim="nav">
      <Link href="/" aria-label="Gone Shipping home" className="flex-none">
        <GoneShippingLogo variant="navbar" size={26} />
      </Link>
      <div className="home-pills">
        <a href="#inside">Inside</a>
        <a href="#founders">Founders</a>
        <Link href="/sponsor">Sponsor</Link>
      </div>
      <div className="flex flex-none items-center gap-2">
        <span className="hidden sm:inline-flex">
          <ThemeToggle />
        </span>
        {auth === "in" ? (
          <>
            <button type="button" className="home-textlink hidden sm:inline-flex" onClick={onLogout}>
              Logout
            </button>
            <Link href="/settings" className="home-ghost-pill">
              Manage profile
            </Link>
            <Link href="/chat" className="home-cta-pill">
              <span>Chatroom</span>
              <span className="home-cta-dot">
                <ArrowRightIcon size={12} />
              </span>
            </Link>
          </>
        ) : auth === "out" ? (
          <Link href="/login" className="home-cta-pill">
            <span className="home-cta-flip">
              <span>Login</span>
              <span aria-hidden="true">Plug back in</span>
            </span>
            <span className="home-cta-dot">
              <ArrowRightIcon size={12} />
            </span>
          </Link>
        ) : (
          <span className="h-[38px] w-[96px]" />
        )}
      </div>
    </nav>
  );
}

function FounderNote({ left }: { left: number | null }) {
  return (
    <p className="founder-note" data-anim="founder">
      <Crown width={18} />
      <span>
        The first {FOUNDING_PINS} people to register wear the founders crown, for good.
        {left !== null && <span className="founder-left"> {left === 0 ? "All claimed." : `${left} left.`}</span>}
      </span>
    </p>
  );
}

function RegisterButtons({ busy, onOAuth }: { busy: "google" | "github" | null; onOAuth: (p: "google" | "github") => void }) {
  return (
    <div className="flex flex-col items-center gap-3" data-anim="ctas">
      <div className="flex w-full flex-col items-stretch justify-center gap-2.5 sm:w-auto sm:flex-row">
        <FlipButton
          size="lg"
          variant="ghost"
          icon={<GoogleIcon />}
          label="Register with Google"
          hoverLabel={
            <>
              Plug in <ArrowRightIcon />
            </>
          }
          onClick={() => onOAuth("google")}
          disabled={busy !== null}
          flipped={busy === "google"}
        />
        <FlipButton
          size="lg"
          variant="primary"
          icon={<GitHubIcon />}
          label="Register with GitHub"
          hoverLabel={
            <>
              Plug in <ArrowRightIcon />
            </>
          }
          onClick={() => onOAuth("github")}
          disabled={busy !== null}
          flipped={busy === "github"}
        />
      </div>
      <Link href="/signup" className="email-link">
        Register with email
        <ArrowRightIcon size={13} />
      </Link>
    </div>
  );
}

export function HomePage() {
  const [auth, setAuth] = useAuthState();
  const router = useRouter();
  // signed-in people go straight to the board
  useEffect(() => {
    if (auth === "in") router.replace("/chat");
  }, [auth, router]);
  // if Supabase falls back to the Site URL with a sign-in code, finish the sign-in
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    if (code) window.location.replace(`/auth/callback?code=${encodeURIComponent(code)}&next=/chat`);
  }, []);
  const left = useFounders();
  const [featured, setFeatured] = useState<Sponsor[]>([]);
  useEffect(() => {
    backend
      .listSponsors()
      .then((list) => setFeatured(list.filter((sp) => sp.active && sp.featured)))
      .catch(() => {});
  }, []);
  const [busy, setBusy] = useState<"google" | "github" | null>(null);
  const [ready, setReady] = useState(false);
  const page = useRef<HTMLDivElement>(null);

  const oauth = async (p: "google" | "github") => {
    setBusy(p);
    try {
      await backend.signIn(p);
    } finally {
      setTimeout(() => setBusy(null), 4000);
    }
  };
  const logout = async () => {
    await backend.signOut();
    setAuth("out");
  };
  const onIntroDone = useCallback(() => setReady(true), []);

  // entrance + scroll choreography, after the intro lifts
  useEffect(() => {
    if (!ready || !page.current) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ctx = gsap.context(() => {
      if (reduced) return;

      // hero lands: words rise, then the buttons bump into place
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.from("[data-anim='nav']", { y: -14, opacity: 0, duration: 0.5 })
        .from(".hero-word", { yPercent: 110, opacity: 0, duration: 0.7, stagger: 0.045 }, "-=0.3")
        .from(".hero-card [data-anim='sub']", { y: 12, opacity: 0, duration: 0.5 }, "-=0.45")
        .from(".hero-card [data-anim='ctas']", { y: 16, opacity: 0, scale: 0.97, duration: 0.55, ease: "back.out(2.2)" }, "-=0.3")
        .from(".hero-card [data-anim='founder']", { y: 8, opacity: 0, duration: 0.4 }, "-=0.25");

      // the product window rises from the card's edge as you scroll...
      gsap.fromTo(
        ".product-window",
        { yPercent: 18, rotateX: 16, scale: 0.92 },
        {
          yPercent: 0,
          rotateX: 0,
          scale: 1,
          ease: "none",
          scrollTrigger: { trigger: ".hero-card", start: "top top", end: "45% top", scrub: 0.6 },
        },
      );
      // ...then fades as you keep going
      gsap.to(".product-window", {
        opacity: 0.12,
        yPercent: -6,
        ease: "none",
        scrollTrigger: { trigger: ".hero-card", start: "55% top", end: "bottom top", scrub: 0.6 },
      });

      // feature cards bump in, and slip away more gently when you scroll back up
      gsap.utils.toArray<HTMLElement>(".feature").forEach((el, i) => {
        gsap.fromTo(el, { y: 36, opacity: 0, scale: 0.97 }, {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 0.7,
          delay: i * 0.08,
          ease: "back.out(1.7)",
          easeReverse: "power2.in",
          scrollTrigger: { trigger: el, start: "top 85%", toggleActions: "play none none reverse" },
        });
      });
      gsap.from(".closer > *", {
        y: 20,
        opacity: 0,
        duration: 0.6,
        stagger: 0.08,
        ease: "power3.out",
        easeReverse: "power1.in",
        scrollTrigger: { trigger: ".closer", start: "top 80%", toggleActions: "play none none reverse" },
      });
    }, page);
    return () => ctx.revert();
  }, [ready]);

  const words1 = ["Building", "is", "often", "lonely."];
  const words2 = ["But", "it", "doesn't", "have", "to", "be."];

  return (
    <div ref={page} className="home">
      <script dangerouslySetInnerHTML={{ __html: INTRO_BOOT }} />
      <IntroLoader onDone={onIntroDone} />
      {ready && <VoidPet />}

      <div className="home-wrap">
        <section className="hero-card">
          <div className="hero-glow" aria-hidden="true" />
          <Nav auth={auth} onLogout={logout} />

          <div className="hero-copy">
            <h1 className="hero-title">
              <span className="hero-line">
                {words1.map((w) => (
                  <span key={w} className="hero-mask">
                    <span className="hero-word">{w}</span>
                  </span>
                ))}
              </span>
              <span className="hero-line hero-line-2">
                {words2.map((w, i) => (
                  <span key={w} className="hero-mask">
                    <span className="hero-word" style={{ ["--i" as string]: i }}>
                      {w}
                    </span>
                  </span>
                ))}
              </span>
            </h1>
            <p className="hero-sub" data-anim="sub">
              Most builder chats are wall-to-wall plugs and &ldquo;can you test my app?&rdquo; Gone Shipping is a different kind of room. Come
              for the features, stay for the camaraderie.
            </p>
            <div className="mt-8">
              <RegisterButtons busy={busy} onOAuth={oauth} />
            </div>
            <div className="mt-6" id="founders">
              <FounderNote left={left} />
            </div>
          </div>

          <div className="product-stage" id="inside">
            <div className="product-window">
              <div className="pw-bar">
                <span className="pw-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="pw-url">{SITE_HOST}/chat</span>
              </div>
              <Shot name="chat" alt="The Gone Shipping chat room: a lounge with ship cards, code blocks, colored stamps and the Sum up button" w={2400} h={1767} eager />
            </div>
          </div>
        </section>

        <section className="features" aria-label="What's inside">
          {FEATURES.map((f) => (
            <article key={f.key} className="feature">
              <div className={`feature-shot feature-shot-${f.key}`}>
                <Shot name={f.img} alt={f.title} w={f.w} h={f.h} />
              </div>
              <h2 className="feature-title">{f.title}</h2>
              <p className="feature-line">{f.line}</p>
            </article>
          ))}
        </section>

        <section className="closer">
          <h2 className="closer-title">Claim your pin.</h2>
          <RegisterButtons busy={busy} onOAuth={oauth} />
          <FounderNote left={left} />
        </section>

        <footer className="home-foot">
          <span className="mono">
            {SITE_HOST}
            {featured.length > 0 && (
              <span className="ml-3 text-ink-3">
                Sponsored by{" "}
                {featured.map((sp, i) => (
                  <span key={sp.id}>
                    {i > 0 && ", "}
                    <a href={sp.url} target="_blank" rel="noopener sponsored" className="text-link">
                      {sp.name}
                    </a>
                  </span>
                ))}
              </span>
            )}
          </span>
          <span className="flex gap-4">
            <Link href="/sponsor" className="text-link">
              Sponsor
            </Link>
            <Link href="/terms" className="text-link">
              Terms
            </Link>
            <Link href="/privacy" className="text-link">
              Privacy
            </Link>
          </span>
        </footer>
      </div>
    </div>
  );
}
