"use client";

import Link from "next/link";
import { useState } from "react";
import { GenerateButton } from "@/components/apps/GenerateButton";
import { Segmented, useToast } from "@/components/ui";
import { useWallet } from "@/components/wallet/WalletProvider";
import { toPinoutError } from "@/lib/errors";
import { charactersApp } from "../manifest";
import type { Tier } from "../models";
import { checkScenePrompt, SCENE_MAX } from "../prompt";
import type { Character } from "../data";
import { studioHref, useGenerations } from "./hooks";
import { MockTag } from "./MockTag";
import { Shots } from "./Shots";

/**
 * "Run with Character" and "Make your own": a prompt from the library or a chat
 * card, one of your characters, one Generate key.
 */
export function RunPrompt({ characters, initialPrompt, libraryPromptId }: { characters: Character[]; initialPrompt: string; libraryPromptId: string | null }) {
  const toast = useToast();
  const { refresh } = useWallet();
  const editable = characters.filter((c) => c.access === "edit");
  const [pick, setPick] = useState<string | null>(editable[0]?.id ?? null);
  const [scene, setScene] = useState(initialPrompt.slice(0, SCENE_MAX));
  const [tier, setTier] = useState<Tier>("standard");
  const [running, setRunning] = useState(false);
  const [mine, setMine] = useState<string[]>([]);
  const { generations, generate } = useGenerations(pick);
  const problem = checkScenePrompt(scene);
  const tooLong = initialPrompt.length > SCENE_MAX;
  const cost = charactersApp.costs[tier === "premium" ? "premium_image" : "standard_image"];

  const go = async () => {
    if (!pick) return;
    setRunning(true);
    try {
      const g = await generate({ characterId: pick, scene, tier, source: libraryPromptId ? "library" : "chat", libraryPromptId });
      setMine((m) => [g.id, ...m]);
      if (g.status === "failed" || g.status === "refunded") toast("That one didn't come out. Your credits are back in your wallet.");
    } catch (e) {
      toast(toPinoutError(e).message);
    } finally {
      setRunning(false);
      void refresh();
    }
  };

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <div className="flex flex-wrap items-center gap-2.5">
        <h1 className="text-[26px] leading-tight">Run it with your character</h1>
        <MockTag />
      </div>
      <p className="mt-1 text-[13.5px] text-ink-2">Same prompt, your character&apos;s face and look. Edit the scene if you like.</p>

      <div className="panel mt-5 p-4 sm:p-5">
        <label className="block">
          <span className="micro mb-1.5 block">Scene</span>
          <textarea className="field w-full text-[16px] sm:text-[14px]" rows={4} maxLength={SCENE_MAX} value={scene} onChange={(e) => setScene(e.target.value)} aria-invalid={Boolean(problem) || undefined} />
        </label>
        <p className="mt-1 text-[11.5px] text-ink-3">{problem ?? (tooLong ? `Trimmed to ${SCENE_MAX} characters, the most one shot takes.` : " ")}</p>

        <div className="micro mb-1.5 mt-3">Character</div>
        {editable.length ? (
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Character">
            {editable.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={pick === c.id} data-on={pick === c.id || undefined} className="roster-pick" onClick={() => setPick(c.id)}>
                {c.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.cover} alt="" className="roster-thumb" />
                ) : (
                  <span className="roster-thumb roster-initial">{c.name.slice(0, 1).toUpperCase()}</span>
                )}
                {c.name}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-[13px]">
            No character yet.{" "}
            <Link className="underline" href={studioHref("", null, { new: "1", prompt: scene, ...(libraryPromptId ? { lib: libraryPromptId } : {}) })}>
              Make your first character
            </Link>{" "}
            (it&apos;s free), then come straight back here.
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <Segmented value={tier} options={[{ id: "standard", label: "Standard" }, { id: "premium", label: "Premium" }]} onChange={setTier} />
          <GenerateButton cost={cost} running={running} disabled={!pick || Boolean(problem)} onClick={go} />
        </div>
      </div>

      {mine.length > 0 && (
        <section className="mt-6">
          <Shots items={generations.filter((g) => mine.includes(g.id))} labelFor={(g) => g.prompt.slice(0, 60)} />
          {pick && (
            <Link className="mono mt-3 inline-block text-[11px] underline" href={studioHref("gallery", pick)}>
              Open the gallery
            </Link>
          )}
        </section>
      )}
    </div>
  );
}
