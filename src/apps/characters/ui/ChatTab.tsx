"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GenerateButton, RunLeds } from "@/components/apps/GenerateButton";
import { Segmented, useToast } from "@/components/ui";
import { useWallet } from "@/components/wallet/WalletProvider";
import { toPinoutError } from "@/lib/errors";
import { CHAT_DAILY_LIMIT, CHAT_MESSAGE_MAX, chatOpener, type ChatMessage } from "../chat";
import { charactersApp } from "../manifest";
import type { Tier } from "../models";
import { checkScenePrompt, SCENE_MAX } from "../prompt";
import { studio, type Character } from "../data";
import { studioHref, useGenerations } from "./hooks";
import { MockTag } from "./MockTag";
import { Shots } from "./Shots";

type Turn = ChatMessage & { id: string; prompts?: string[] };

/** One prompt the helper wrote: editable, with a Run prompt key that drops the shot into the Gallery. */
function PromptCard({ initial, cost, onRun }: { initial: string; cost: number; onRun: (scene: string) => Promise<void> }) {
  const [text, setText] = useState(initial.slice(0, SCENE_MAX));
  const [running, setRunning] = useState(false);
  const problem = text.trim() ? checkScenePrompt(text) : "Needs some words.";
  return (
    <div className="panel p-3">
      <textarea className="field w-full text-[16px] sm:text-[13px]" rows={3} maxLength={SCENE_MAX} value={text} onChange={(e) => setText(e.target.value)} aria-label="Prompt" />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11.5px] text-ink-3">{problem ?? "Edit it if you like."}</span>
        <GenerateButton
          label="Run prompt"
          cost={cost}
          running={running}
          disabled={Boolean(problem)}
          onClick={async () => {
            setRunning(true);
            try {
              await onRun(text.trim());
            } finally {
              setRunning(false);
            }
          }}
        />
      </div>
    </div>
  );
}

/**
 * Prompt chat: describe the shot, the helper writes prompts, Run prompt shoots
 * one into the Gallery. The conversation lives only in this tab; the server
 * keeps a daily count and nothing else.
 */
export function ChatTab({ character }: { character: Character }) {
  const toast = useToast();
  const { refresh } = useWallet();
  const readOnly = character.access === "view";
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const [tier, setTier] = useState<Tier>("standard");
  const [mine, setMine] = useState<string[]>([]);
  const { generations, generate } = useGenerations(character.id);
  const end = useRef<HTMLDivElement>(null);
  const cost = charactersApp.costs[tier === "premium" ? "premium_image" : "standard_image"];
  const problem = draft.trim() ? checkScenePrompt(draft, CHAT_MESSAGE_MAX) : null;

  // a fresh conversation per character; nothing carries over
  useEffect(() => {
    setTurns([]);
    setMine([]);
    setDraft("");
  }, [character.id]);
  useEffect(() => {
    // braces matter: newer browsers return a Promise from scrollIntoView, and an effect must return nothing
    void end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [turns.length, thinking]);

  const send = async () => {
    const text = draft.trim();
    if (!text || problem || thinking) return;
    const next: Turn[] = [...turns, { id: crypto.randomUUID(), role: "me", text }];
    setTurns(next);
    setDraft("");
    setThinking(true);
    try {
      const r = await studio.chat(
        character.id,
        next.map(({ role, text }) => ({ role, text })),
      );
      setTurns((t) => [...t, { id: crypto.randomUUID(), role: "helper", text: r.reply, prompts: r.prompts }]);
      setLeft(r.left);
    } catch (e) {
      toast(toPinoutError(e).message);
      // give them their words back so a retry is one tap
      setTurns(turns);
      setDraft(text);
    } finally {
      setThinking(false);
    }
  };

  const run = async (scene: string) => {
    try {
      const g = await generate({ characterId: character.id, scene, tier, source: "custom" });
      setMine((m) => [g.id, ...m]);
      if (g.status === "failed" || g.status === "refunded") toast("That one didn't come out. Your credits are back in your wallet.");
    } catch (e) {
      toast(toPinoutError(e).message);
    } finally {
      void refresh();
    }
  };

  if (readOnly) return <p className="text-[13px] text-ink-3">This character is view-only on your current plan.</p>;

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-[20px]">Prompt chat</h2>
          <MockTag />
        </div>
        <Segmented value={tier} options={[{ id: "standard", label: "Standard" }, { id: "premium", label: "Premium" }]} onChange={setTier} />
      </div>
      <p className="mb-4 mt-1 text-[12.5px] text-ink-3">
        Chatting is free ({CHAT_DAILY_LIMIT} messages a day). Running a prompt costs {cost} credit{cost === 1 ? "" : "s"} and lands in the Gallery. This chat isn&apos;t saved: leave the tab and it&apos;s gone.
      </p>

      <div className="space-y-3" aria-live="polite">
        <div className="chat-turn" data-role="helper">
          <p className="text-[13.5px]">{chatOpener(character.name)}</p>
        </div>
        {turns.map((t) => (
          <div key={t.id} className="chat-turn" data-role={t.role}>
            <p className="whitespace-pre-wrap text-[13.5px]">{t.text}</p>
            {t.prompts && t.prompts.length > 0 && (
              <div className="mt-2 space-y-2">
                {t.prompts.map((p, i) => (
                  <PromptCard key={i} initial={p} cost={cost} onRun={run} />
                ))}
              </div>
            )}
          </div>
        ))}
        {thinking && (
          <div className="chat-turn" data-role="helper">
            <RunLeds label="Writing prompts" />
          </div>
        )}
        <div ref={end} />
      </div>

      <div className="panel mt-4 p-3">
        <textarea
          className="field w-full text-[16px] sm:text-[13.5px]"
          rows={2}
          maxLength={CHAT_MESSAGE_MAX}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
          placeholder={`${character.name} perched on a stool at a night market, slurping noodles, shot through the steam, neon light`}
          aria-label="Message the prompt helper"
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11.5px] text-ink-3" role={problem ? "alert" : undefined}>
            {problem ?? (left !== null ? `${left} message${left === 1 ? "" : "s"} left today.` : "Enter sends. Shift+Enter for a new line.")}
          </span>
          <button type="button" className="key-btn" disabled={!draft.trim() || Boolean(problem) || thinking} onClick={() => void send()}>
            Send
          </button>
        </div>
      </div>

      {mine.length > 0 && (
        <section className="mt-6">
          <Shots items={generations.filter((g) => mine.includes(g.id))} labelFor={(g) => g.prompt.slice(0, 60)} />
          <Link className="mono mt-3 inline-block text-[11px] underline" href={studioHref("gallery", character.id)}>
            Open the gallery
          </Link>
        </section>
      )}
    </div>
  );
}
