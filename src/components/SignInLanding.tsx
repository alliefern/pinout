"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PinoutLogo } from "@/components/PinoutLogo";
import { FlipButton } from "@/components/ui";
import { ArrowRightIcon, GitHubIcon, GoogleIcon } from "@/components/Icons";
import { ThemeToggle } from "@/components/HeaderToggles";
import { backend } from "@/lib/backend";

export function SignInLanding() {
  const router = useRouter();
  const [busy, setBusy] = useState<"google" | "github" | null>(null);

  useEffect(() => {
    backend.getUserId().then((id) => id && router.replace("/chat"));
  }, [router]);

  const go = async (p: "google" | "github") => {
    setBusy(p);
    try {
      await backend.signIn(p);
    } finally {
      setTimeout(() => setBusy(null), 4000);
    }
  };

  return (
    <main className="relative flex min-h-dvh flex-col">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>

      <section className="mx-auto flex w-full max-w-[880px] flex-1 flex-col justify-center px-6 py-16">
        <div className="hidden sm:block">
          <PinoutLogo variant="hero" size={200} />
        </div>
        <div className="sm:hidden">
          <PinoutLogo variant="hero" size={150} layout="stacked" />
        </div>

        <h1 className="mt-12 max-w-[560px] text-[30px] leading-[1.1] sm:text-[38px]">Plug in. Build on the same board.</h1>
        <p className="mt-3 max-w-[460px] text-[15px] text-ink-2">
          A fast, quiet chat room wiring AI builders together. One room at a time. No DMs. Just clean signal.
        </p>

        <div className="mt-8 flex flex-col gap-2.5 sm:flex-row">
          <FlipButton
            size="lg"
            variant="ghost"
            icon={<GoogleIcon />}
            label="Continue with Google"
            hoverLabel={
              <>
                Plug in <ArrowRightIcon />
              </>
            }
            onClick={() => go("google")}
            disabled={busy !== null}
            className="sm:min-w-[230px]"
          />
          <FlipButton
            size="lg"
            icon={<GitHubIcon />}
            label="Continue with GitHub"
            hoverLabel={
              <>
                Wire up <ArrowRightIcon />
              </>
            }
            onClick={() => go("github")}
            disabled={busy !== null}
            className="sm:min-w-[230px]"
          />
        </div>

        {backend.mode === "demo" && (
          <p className="mono mt-5 text-[11px] text-ink-3">
            Preview build. Sign-in creates a local demo pin in this browser until the database is connected.
          </p>
        )}
      </section>

      <footer className="mono flex items-center justify-between px-6 py-5 text-[11px] text-ink-3">
        <span>pinoutchat.com</span>
        <span className="flex gap-4">
          <Link href="/terms" className="text-link">
            Terms
          </Link>
          <Link href="/privacy" className="text-link">
            Privacy
          </Link>
        </span>
      </footer>
    </main>
  );
}
