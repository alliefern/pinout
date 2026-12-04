"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { PADS, TRACES } from "../PinoutLogo";

export const INTRO_KEY = "goneshipping-intro-seen";

/** Runs before paint so a second visit in the same tab skips the intro with no flash. */
export const INTRO_BOOT = `try{if(sessionStorage.getItem('${INTRO_KEY}')||matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.dataset.intro='seen'}catch(e){}`;

/**
 * A quick trace of the Gone Shipping mark: traces draw, pads click in, then the
 * curtain lifts. About a second, once per tab.
 */
export function IntroLoader({ onDone }: { onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (document.documentElement.dataset.intro === "seen") {
      onDone();
      return;
    }
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        onComplete: () => {
          try {
            sessionStorage.setItem(INTRO_KEY, "1");
          } catch {}
          document.documentElement.dataset.intro = "seen";
          onDone();
        },
      });
      tl.fromTo(".intro-trace", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.55, ease: "power2.inOut", stagger: 0.07 })
        .fromTo(".intro-pad", { scale: 0, transformOrigin: "50% 50%" }, { scale: 1, duration: 0.32, ease: "back.out(2.4)", stagger: 0.05 }, "-=0.35")
        .to(".intro-mark", { scale: 1.04, duration: 0.12, ease: "power1.out" })
        .to(".intro-mark", { scale: 1, duration: 0.18, ease: "power2.in" })
        .to(el, { yPercent: -100, duration: 0.5, ease: "power3.inOut" }, "+=0.05");
    }, el);
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={root} className="intro" aria-hidden="true">
      <svg className="intro-mark" viewBox="0 0 1460 1460" width="132" height="132">
        <g fill="none" stroke="var(--ink)" strokeWidth={46} strokeLinecap="round" strokeLinejoin="round">
          {TRACES.map((d) => (
            <path key={d} className="intro-trace" d={d} pathLength={1} strokeDasharray={1} strokeDashoffset={1} />
          ))}
        </g>
        {PADS.map(([x, y]) => (
          <g key={`${x}-${y}`} className="intro-pad" style={{ transform: "scale(0)" }}>
            <circle cx={x} cy={y} r={93} fill="var(--ink)" />
            <circle cx={x} cy={y} r={50} fill="none" stroke="var(--bg)" strokeWidth={14} />
          </g>
        ))}
      </svg>
    </div>
  );
}
