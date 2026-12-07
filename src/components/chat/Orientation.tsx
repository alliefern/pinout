"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import type { Room } from "@/lib/types";
import { RoomIcon } from "../RoomIcons";
import { ArrowRightIcon } from "../Icons";
import { FlipButton, Modal } from "../ui";

/* ---------------------------------------------------------------------------
   Orientation: a short, skippable welcome for new pins.
   1. Welcome popup with an "Introduce myself" button that opens the lounge.
   2. After their first message: what each room is for, then the crew code.
   Progress is remembered per account in this browser.
   ------------------------------------------------------------------------- */

type Stage = { welcomed?: boolean; guided?: boolean };
const key = (uid: string) => `goneshipping-orientation-${uid}`;

export function readOrientation(uid: string): Stage {
  try {
    return JSON.parse(localStorage.getItem(key(uid)) || "{}") as Stage;
  } catch {
    return {};
  }
}
export function saveOrientation(uid: string, patch: Stage) {
  try {
    localStorage.setItem(key(uid), JSON.stringify({ ...readOrientation(uid), ...patch }));
  } catch {}
}

export function WelcomeModal({ handle, onIntroduce, onSkip }: { handle: string | null; onIntroduce: () => void; onSkip: () => void }) {
  return (
    <Modal open onClose={onSkip} width={460} label="Welcome to Gone Shipping">
      <div className="orient p-6">
        <h2 className="orient-title">Welcome to Gone Shipping{handle ? `, ${handle}` : ""}!</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-ink-2">
          This is a room full of people building with AI. The fastest way to feel at home is to say hi: who you are, what
          you&apos;re building, what you&apos;re stuck on.
        </p>
        <div className="mt-6 flex items-center justify-between gap-3">
          <button type="button" className="text-[13px] text-ink-3 hover:text-ink-2" onClick={onSkip}>
            Skip for now
          </button>
          <FlipButton
            size="lg"
            variant="primary"
            label="Introduce myself"
            hoverLabel={
              <>
                To the lounge <ArrowRightIcon />
              </>
            }
            onClick={onIntroduce}
          />
        </div>
      </div>
    </Modal>
  );
}

const ROOM_GUIDE: Record<string, { what: string; how: string }> = {
  announcements: { what: "News from the Gone Shipping crew.", how: "Read-only for everyone else. Stamp what you like, chat about it in #lounge." },
  lounge: { what: "Say hi, hang out, talk about anything.", how: "Off-topic is welcome. This is where the room gets to know you." },
  workbench: {
    what: "Prompts, agents, broken builds. Talk shop.",
    how: "Share a prompt others can copy with /prompt. Wrap code in ``` for syntax colors.",
  },
  "ship-it": { what: "Launches, releases, finished things.", how: "Type /ship and what you shipped. People can stamp it." },
  "feedback-wanted": {
    what: "Get honest eyes on your work.",
    how: "Type /feedback, your link and what you want looked at. People leave stars and notes.",
  },
  artwork: { what: "AI art, design, visuals.", how: "Attach images and talk process. Tap any picture to see it full size." },
  music: {
    what: "AI-assisted and AI-generated music.",
    how: "Drop a link to your track (Suno, Udio, SoundCloud, YouTube, wherever it lives) and say how you made it. Prompts welcome.",
  },
};

const CODE = [
  { t: "Show up for people.", b: "Answer the question you wish someone had answered for you." },
  { t: "No pitch-slapping.", b: "Share your stuff where it fits. That's what #ship-it and #feedback-wanted are for." },
  { t: "Feedback is a gift.", b: "Specific, kind, useful. Critique the work, never the person." },
  { t: "Keep it clean.", b: "No harassment, hate or NSFW. Anyone who can't manage that gets unplugged." },
  { t: "Give credit.", b: "Borrowed a prompt or an idea? Say whose." },
];

export function GuideModal({ rooms, onDone }: { rooms: Room[]; onDone: () => void }) {
  const [step, setStep] = useState<"rooms" | "code">("rooms");
  const [cheer, setCheer] = useState(false);
  const body = useRef<HTMLDivElement>(null);

  // each step slides in with a small bump
  useEffect(() => {
    if (!body.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(".orient-step > *", { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, stagger: 0.05, ease: "back.out(1.8)" });
    }, body);
    return () => ctx.revert();
  }, [step]);

  const agree = () => {
    if (cheer) return;
    setCheer(true);
    window.setTimeout(onDone, 1400);
  };

  return (
    <Modal open onClose={onDone} width={step === "code" ? 520 : 500} label={step === "rooms" ? "The rooms" : "The crew code"}>
      <div ref={body}>
        {step === "rooms" ? (
          <div className="orient-step p-6">
            <h2 className="orient-title">Nice. You&apos;re on the board.</h2>
            <p className="mt-1.5 text-[14px] text-ink-2">Here&apos;s what each room is for.</p>
            <ul className="mt-5 space-y-3.5">
              {rooms.map((r) => {
                const g = ROOM_GUIDE[r.slug];
                return (
                  <li key={r.id} className="flex gap-3">
                    <span className="mt-0.5 flex-none text-[var(--gold)]">
                      <RoomIcon slug={r.slug} size={18} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-semibold">#{r.slug}</div>
                      <p className="text-[13px] leading-snug text-ink-2">{g?.what ?? r.description}</p>
                      {g?.how && <p className="mt-0.5 text-[12.5px] leading-snug text-ink-3">{g.how}</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="mt-6 flex items-center justify-between gap-3">
              <button type="button" className="text-[13px] text-ink-3 hover:text-ink-2" onClick={onDone}>
                Skip
              </button>
              <FlipButton
                variant="primary"
                label="One more thing"
                hoverLabel={
                  <>
                    Go on <ArrowRightIcon />
                  </>
                }
                onClick={() => setStep("code")}
              />
            </div>
          </div>
        ) : (
          <div className="orient-code" data-cheer={cheer ? "true" : undefined}>
            <div className="orient-code-art" aria-hidden="true" />
            <div className="orient-step relative p-6 pt-[200px]">
              <h2 className="orient-title">The crew code</h2>
              <ul className="mt-4 space-y-2.5">
                {CODE.map((c) => (
                  <li key={c.t} className="text-[13.5px] leading-snug">
                    <span className="font-semibold">{c.t}</span> <span className="text-ink-2">{c.b}</span>
                  </li>
                ))}
              </ul>
              <p className="orient-question">Folks who look out for each other like that? What does that make us?</p>
              <button type="button" className="heroes-btn" onClick={agree} disabled={cheer}>
                <span className="heroes-track">
                  <span>Big damn heroes</span>
                  <span aria-hidden={!cheer}>Ain&apos;t we just!</span>
                </span>
              </button>
              {!cheer && (
                <button type="button" className="mt-3 block w-full text-center text-[12px] text-ink-3 hover:text-ink-2" onClick={onDone}>
                  Skip
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
