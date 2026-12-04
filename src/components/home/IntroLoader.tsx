"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { SIGN_BOARD, SIGN_BOX, SIGN_NAIL, SIGN_PIVOT, SIGN_STRING, WORD, WORD_BOX } from "../logoPaths";

export const INTRO_KEY = "goneshipping-intro-seen";

/** Runs before paint so a second visit in the same tab skips the intro with no flash. */
export const INTRO_BOOT = `try{if(sessionStorage.getItem('${INTRO_KEY}')||matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.dataset.intro='seen'}catch(e){}`;

/**
 * The "Gone Shipping" door sign swings in on its nail and settles, fades out,
 * "gone shipping" fades up in its place, then the whole thing fades into the
 * site. About three seconds, once per tab. Click or press a key to skip.
 */
export function IntroLoader({ onDone }: { onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (document.documentElement.dataset.intro === "seen") {
      onDone();
      return;
    }
    const skip = () => timeline.current?.progress(1);
    const ctx = gsap.context(() => {
      const [px, py] = SIGN_PIVOT;
      const tl = gsap.timeline({
        onComplete: () => {
          try {
            sessionStorage.setItem(INTRO_KEY, "1");
          } catch {}
          document.documentElement.dataset.intro = "seen";
          onDone();
        },
      });
      // swing: a damped pendulum from the nail
      tl.set(".intro-sign", { svgOrigin: `${px} ${py}`, rotation: -30 })
        .fromTo(".intro-symbol", { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "none" })
        .to(".intro-sign", { rotation: 20, duration: 0.42, ease: "sine.inOut" }, "<")
        .to(".intro-sign", { rotation: -11, duration: 0.38, ease: "sine.inOut" })
        .to(".intro-sign", { rotation: 5, duration: 0.34, ease: "sine.inOut" })
        .to(".intro-sign", { rotation: -2, duration: 0.3, ease: "sine.inOut" })
        .to(".intro-sign", { rotation: 0, duration: 0.28, ease: "sine.out" })
        // sign out, words in
        .to(".intro-symbol", { opacity: 0, scale: 0.92, duration: 0.4, ease: "power2.in" }, "+=0.15")
        .fromTo(".intro-word", { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.45, ease: "power2.out" }, "-=0.12")
        // then fade into the site
        .to(el, { opacity: 0, duration: 0.55, ease: "power2.inOut" }, "+=0.5");
      timeline.current = tl;
    }, el);
    window.addEventListener("keydown", skip);
    return () => {
      window.removeEventListener("keydown", skip);
      ctx.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [ww, wh] = WORD_BOX;
  return (
    <div ref={root} className="intro" aria-hidden="true" onClick={() => timeline.current?.progress(1)}>
      <svg className="intro-symbol" viewBox={SIGN_BOX} width={176} height={182} style={{ opacity: 0, overflow: "visible" }}>
        <g className="intro-sign" fill="var(--logo-sign)">
          <path d={SIGN_STRING} />
          <path d={SIGN_NAIL} />
          <path fillRule="evenodd" d={SIGN_BOARD} />
        </g>
      </svg>
      <svg className="intro-word" viewBox={`0 0 ${ww} ${wh}`} width={300} height={(300 * wh) / ww} style={{ opacity: 0 }}>
        <path fill="var(--logo-ink)" d={WORD} />
      </svg>
    </div>
  );
}
