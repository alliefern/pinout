"use client";

import { useEffect, useState } from "react";
import { GenerateButton } from "@/components/apps/GenerateButton";
import { CloseIcon, RedoIcon } from "@/components/Icons";
import { Segmented, useToast } from "@/components/ui";
import { toPinoutError } from "@/lib/errors";
import { useWallet } from "@/components/wallet/WalletProvider";
import { charactersApp } from "../manifest";
import type { Tier } from "../models";
import { checkScenePrompt, SCENE_MAX } from "../prompt";
import { studio, type GenerateRequest, type Generation, type TimelineNode } from "../data";
import { Shots } from "./Shots";

const TIERS: { id: Tier; label: string }[] = [
  { id: "standard", label: "Standard" },
  { id: "premium", label: "Premium" },
];

function PromptRow({ node, index, readOnly, tier, onGenerate }: { node: TimelineNode; index: number; readOnly: boolean; tier: Tier; onGenerate: (text: string) => Promise<void> }) {
  const toast = useToast();
  const p = node.prompts[index];
  const [text, setText] = useState(p.text);
  const [running, setRunning] = useState(false);
  useEffect(() => setText(p.text), [p.text]);
  const problem = checkScenePrompt(text);
  const save = async () => {
    if (text.trim() === p.text || problem) return;
    try {
      await studio.editNode(node.id, { promptId: p.id, promptText: text });
    } catch (e) {
      toast(toPinoutError(e).message);
    }
  };
  const cost = charactersApp.costs[tier === "premium" ? "premium_image" : "standard_image"];
  return (
    <li className="node-prompt">
      <div className="mono mb-1 flex items-center gap-2 text-[10px] uppercase tracking-wider text-ink-3">
        Shot {index + 1}
        {p.edited && <span className="text-ink-2">· edited</span>}
      </div>
      <textarea
        className="field w-full text-[16px] leading-snug sm:text-[13px]"
        rows={3}
        maxLength={SCENE_MAX}
        value={text}
        readOnly={readOnly}
        aria-invalid={Boolean(problem) || undefined}
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
      />
      {problem && text.trim() && <p className="mt-1 text-[11.5px] text-[var(--danger)]">{problem}</p>}
      {!readOnly && (
        <div className="mt-2 flex justify-end">
          <GenerateButton
            cost={cost}
            running={running}
            disabled={Boolean(problem)}
            onClick={async () => {
              setRunning(true);
              try {
                await save();
                await onGenerate(text);
              } finally {
                setRunning(false);
              }
            }}
          />
        </div>
      )}
    </li>
  );
}

/** The slide-out Node drawer: beat, wardrobe, and 3 to 4 shots, each with its own Generate key. */
export function NodeDrawer({
  node,
  characterId,
  readOnly,
  generations,
  pinned,
  onPin,
  generate,
  onClose,
}: {
  node: TimelineNode;
  characterId: string;
  readOnly: boolean;
  generations: Generation[];
  pinned: Set<string>;
  onPin: (g: Generation, on: boolean) => void;
  generate: (req: GenerateRequest) => Promise<Generation>;
  onClose: () => void;
}) {
  const toast = useToast();
  const { refresh } = useWallet();
  const [tier, setTier] = useState<Tier>("standard");
  const [title, setTitle] = useState(node.title);
  const [redoing, setRedoing] = useState(false);
  useEffect(() => setTitle(node.title), [node.title]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const run = async (scene: string) => {
    try {
      const g = await generate({ characterId, scene, tier, source: "node", nodeId: node.id });
      if (g.status === "failed" || g.status === "refunded") toast("That one didn't come out. Your credits are back in your wallet.");
    } catch (e) {
      toast(toPinoutError(e).message);
    } finally {
      void refresh();
    }
  };
  const rename = async () => {
    if (!title.trim() || title.trim() === node.title) return setTitle(node.title);
    try {
      await studio.editNode(node.id, { title });
    } catch (e) {
      toast(toPinoutError(e).message);
    }
  };
  const redo = async () => {
    setRedoing(true);
    try {
      await studio.regenerateNode(node.id);
    } catch (e) {
      toast(toPinoutError(e).message);
    } finally {
      setRedoing(false);
      void refresh();
    }
  };
  const mine = generations.filter((g) => g.node_id === node.id);

  return (
    <aside className="node-drawer" role="dialog" aria-label={`Node: ${node.title}`}>
      <div className="flex items-start gap-2 border-b px-4 py-3" style={{ borderColor: "var(--line)" }}>
        <div className="min-w-0 flex-1">
          <div className="micro">Node {node.position + 1}</div>
          <input className="node-title-input" value={title} maxLength={80} readOnly={readOnly} onChange={(e) => setTitle(e.target.value)} onBlur={rename} aria-label="Node title" />
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close the drawer">
          <CloseIcon size={14} />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <p className="text-[13.5px] leading-relaxed">{node.beat}</p>
        {node.wardrobe && (
          <p className="mt-2 text-[12.5px] text-ink-2">
            <span className="micro mr-1.5">Wardrobe</span>
            {node.wardrobe}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <Segmented value={tier} options={TIERS} onChange={setTier} />
          {!readOnly && (
            <button type="button" className="mono inline-flex items-center gap-1.5 text-[10.5px] text-ink-2 underline disabled:opacity-50" onClick={redo} disabled={redoing}>
              <RedoIcon size={12} />
              {redoing ? "Rewriting..." : `New shots for this Node - ${charactersApp.costs.timeline} credit`}
            </button>
          )}
        </div>
        <ol className="mt-3 space-y-4">
          {node.prompts.map((p, i) => (
            <PromptRow key={p.id} node={node} index={i} readOnly={readOnly} tier={tier} onGenerate={run} />
          ))}
        </ol>
        {mine.length > 0 && (
          <section className="mt-6">
            <h3 className="micro mb-2">Shots for this Node</h3>
            <Shots items={mine} labelFor={() => node.title} pinned={pinned} onPin={readOnly ? undefined : onPin} readOnly={readOnly} />
          </section>
        )}
      </div>
    </aside>
  );
}
