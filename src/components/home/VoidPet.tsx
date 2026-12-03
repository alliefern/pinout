"use client";

import { useEffect, useRef } from "react";

/**
 * Void, the homepage cat. He wanders along the bottom of the screen, stops to
 * sit and blink, stretches, naps, and jumps out of his fur when clicked.
 *
 * One sprite sheet (public/void/void-sprite.png), ten 160px cells:
 * 0-4 walk cycle, 5 sit, 6 sit with eyes closed, 7 startled, 8 stretch, 9 sleep.
 * Every cell faces right; walking left mirrors the sprite.
 *
 * Movement runs on requestAnimationFrame and writes straight to the DOM, so
 * React never re-renders while he walks.
 */

const FRAME = { walk: [0, 1, 2, 3, 4], sit: 5, blink: 6, startled: 7, stretch: 8, sleep: 9 } as const;
const CELLS = 10;

const WALK_SPEED = 52; // px per second
const RUN_SPEED = 150; // after a fright
const WALK_FRAME_MS = 130;
const RUN_FRAME_MS = 70;

type Mode = "walk" | "sit" | "stretch" | "sleep" | "startled";

const rand = (min: number, max: number) => min + Math.random() * (max - min);

export function VoidPet() {
  const rootRef = useRef<HTMLDivElement>(null);
  const spriteRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const sprite = spriteRef.current;
    if (!root || !sprite) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const size = () => sprite.offsetWidth || 88;
    const maxX = () => Math.max(0, window.innerWidth - size());

    let x = reduced ? maxX() - 24 : -size(); // walks in from the left edge
    let facing: 1 | -1 = 1;
    let mode: Mode = "walk";
    let target = 0;
    let speed = WALK_SPEED;
    let frameMs = WALK_FRAME_MS;
    let walkIndex = 0;
    let frameClock = 0;
    let last = performance.now();
    let raf = 0;
    const timers = new Set<number>();

    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
    };
    const clearTimers = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    };

    const show = (cell: number) => {
      sprite.style.backgroundPosition = `${(cell / (CELLS - 1)) * 100}% 0`;
    };
    const place = () => {
      root.style.transform = `translate3d(${Math.round(x)}px, 0, 0)`;
      sprite.style.transform = `scaleX(${facing})`;
    };
    const setMode = (next: Mode) => {
      mode = next;
      root.dataset.mode = next;
    };

    // ---- behaviours -------------------------------------------------------

    const walkTo = (to: number, run = false) => {
      clearTimers();
      setMode("walk");
      target = Math.min(Math.max(to, 0), maxX());
      facing = target >= x ? 1 : -1;
      speed = run ? RUN_SPEED : WALK_SPEED;
      frameMs = run ? RUN_FRAME_MS : WALK_FRAME_MS;
      frameClock = 0;
      show(FRAME.walk[walkIndex]);
      place();
    };

    const wander = () => {
      // pick a spot at least a little way off so the walk reads as a walk
      const w = maxX();
      let to = rand(0, w);
      if (Math.abs(to - x) < Math.min(160, w / 3)) to = x < w / 2 ? rand(w * 0.55, w) : rand(0, w * 0.45);
      walkTo(to);
    };

    const sit = (ms = rand(4000, 9000)) => {
      clearTimers();
      setMode("sit");
      show(FRAME.sit);
      const blink = () => {
        show(FRAME.blink);
        later(() => {
          show(FRAME.sit);
          // now and then a slow double blink
          if (Math.random() < 0.25) later(() => {
            show(FRAME.blink);
            later(() => show(FRAME.sit), 140);
          }, 180);
        }, 150);
        later(blink, rand(2200, 4800));
      };
      later(blink, rand(900, 2200));
      later(next, ms);
    };

    const stretch = (then: () => void = next) => {
      clearTimers();
      setMode("stretch");
      show(FRAME.stretch);
      later(then, 1800);
    };

    const sleep = () => {
      clearTimers();
      setMode("sleep");
      show(FRAME.sleep);
      // waking up starts with a stretch
      later(() => stretch(wander), rand(10000, 18000));
    };

    const startle = () => {
      clearTimers();
      setMode("startled");
      show(FRAME.startled);
      if (reduced) {
        later(() => {
          setMode("sit");
          show(FRAME.sit);
        }, 1200);
        return;
      }
      // bolt for the far side once the hop lands
      later(() => {
        const w = maxX();
        walkTo(x < w / 2 ? rand(w * 0.7, w) : rand(0, w * 0.3), true);
      }, 750);
    };

    function next() {
      const r = Math.random();
      if (r < 0.45) wander();
      else if (r < 0.7) sit();
      else if (r < 0.87) stretch();
      else sleep();
    }

    // ---- animation loop ---------------------------------------------------

    const tick = (now: number) => {
      const dt = Math.min(now - last, 100); // a background tab shouldn't teleport him
      last = now;
      if (mode === "walk") {
        const step = (speed * dt) / 1000;
        const dist = target - x;
        if (Math.abs(dist) <= step) {
          x = target;
          place();
          if (speed === RUN_SPEED) sit(rand(3000, 6000));
          else next();
        } else {
          x += Math.sign(dist) * step;
          place();
          frameClock += dt;
          if (frameClock >= frameMs) {
            frameClock = 0;
            walkIndex = (walkIndex + 1) % FRAME.walk.length;
            show(FRAME.walk[walkIndex]);
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };

    const onPoke = (e: PointerEvent) => {
      if (e.button !== 0 || mode === "startled") return;
      startle();
    };
    const onResize = () => {
      x = Math.min(x, maxX());
      if (mode === "walk") target = Math.min(target, maxX());
      place();
    };

    sprite.addEventListener("pointerdown", onPoke);
    window.addEventListener("resize", onResize);

    if (reduced) {
      // no wandering: he keeps to the corner, and still jumps when clicked
      place();
      setMode("sit");
      show(FRAME.sit);
    } else {
      place();
      show(FRAME.walk[0]);
      walkTo(rand(maxX() * 0.15, maxX() * 0.45));
      raf = requestAnimationFrame(tick);
    }
    root.dataset.ready = "true";

    return () => {
      cancelAnimationFrame(raf);
      clearTimers();
      sprite.removeEventListener("pointerdown", onPoke);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <div ref={rootRef} className="void-pet" aria-hidden="true">
      <div className="void-pet-body">
        <div ref={spriteRef} className="void-pet-sprite" />
      </div>
    </div>
  );
}
