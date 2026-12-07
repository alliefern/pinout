"use client";

import { useEffect, useMemo, useState } from "react";
import { GenerateButton } from "@/components/apps/GenerateButton";
import { ChevronDownIcon, ChevronUpIcon, TrashIcon } from "@/components/Icons";
import { useToast } from "@/components/ui";
import { useWallet } from "@/components/wallet/WalletProvider";
import { toPinoutError } from "@/lib/errors";
import { charactersApp } from "../manifest";
import { checkScenePrompt } from "../prompt";
import { PITCH_MAX } from "../story";
import { studio, type Character, type Generation, type Pin, type Timeline } from "../data";
import { useEntitlements, useGenerations, useStudioData } from "./hooks";
import { NodeDrawer } from "./NodeDrawer";

function PitchForm({ character, onDone, existing }: { character: Character; onDone: () => void; existing: number }) {
  const toast = useToast();
  const { refresh } = useWallet();
  const ent = useEntitlements().data;
  const [pitch, setPitch] = useState("");
  const [running, setRunning] = useState(false);
  const problem = pitch.trim() ? checkScenePrompt(pitch, PITCH_MAX) : null;
  const capped = ent?.max_timelines_per_character != null && existing >= ent.max_timelines_per_character;
  const go = async () => {
    setRunning(true);
    try {
      await studio.createTimeline(character.id, pitch);
      setPitch("");
      onDone();
    } catch (e) {
      toast(toPinoutError(e).message);
    } finally {
      setRunning(false);
      void refresh();
    }
  };
  if (capped) return <p className="text-[12.5px] text-ink-3">Your plan gets one timeline per character. Studio Pass unlocks more.</p>;
  return (
    <div className="panel p-4 sm:p-5">
      <label className="block">
        <span className="micro mb-1.5 block">The story, roughly</span>
        <textarea
          className="field w-full text-[16px] sm:text-[14px]"
          rows={3}
          maxLength={PITCH_MAX}
          value={pitch}
          onChange={(e) => setPitch(e.target.value)}
          placeholder={`${character.name} is starting university for strings performance. Map out the first semester.`}
          aria-invalid={Boolean(problem) || undefined}
        />
      </label>
      <p className="mt-1 text-[11.5px] text-ink-3">
        {problem ?? `One line is plenty. You'll get ${ent?.max_nodes ?? 6} or fewer milestones, each with shots ready to take.`}
      </p>
      <div className="mt-3 flex justify-end">
        <GenerateButton label="Map the story" cost={charactersApp.costs.timeline} running={running} disabled={!pitch.trim() || Boolean(problem)} onClick={go} />
      </div>
    </div>
  );
}

/** Timeline: the story as a vertical map of Nodes, each with its pinned shots. */
export function TimelineTab({ character }: { character: Character }) {
  const toast = useToast();
  const readOnly = character.access === "view";
  const { data: timelines, reload } = useStudioData<Timeline[]>(() => studio.listTimelines(character.id), [character.id]);
  const [which, setWhich] = useState<string | null>(null);
  const tl = timelines?.find((t) => t.id === which) ?? timelines?.[0] ?? null;
  const { data: pins, reload: reloadPins } = useStudioData<Pin[]>(() => (tl ? studio.listPins(tl.id) : Promise.resolve([])), [tl?.id]);
  const { generations, generate } = useGenerations(character.id);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  useEffect(() => setOpen(null), [character.id]);

  const byId = useMemo(() => new Map(generations.map((g) => [g.id, g])), [generations]);
  const pinnedIds = useMemo(() => new Set((pins ?? []).map((p) => p.generation_id)), [pins]);
  const node = tl?.nodes.find((n) => n.id === open) ?? null;

  const act = async (fn: () => Promise<void>) => {
    try {
      await fn();
      reload();
    } catch (e) {
      toast(toPinoutError(e).message);
    }
  };
  const move = (i: number, dir: -1 | 1) =>
    tl &&
    act(async () => {
      const ids = tl.nodes.map((n) => n.id);
      [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
      await studio.reorderNodes(tl.id, ids);
    });
  const pin = async (g: Generation, on: boolean) => {
    if (!g.node_id) return;
    try {
      await studio.setPin(g.node_id, g.id, on);
      reloadPins();
    } catch (e) {
      toast(toPinoutError(e).message);
    }
  };

  if (!timelines) return <p className="mono py-10 text-center text-[11px] text-ink-3">loading the timeline...</p>;
  if (!tl || adding)
    return (
      <div className="mx-auto max-w-[640px]">
        {!tl && (
          <>
            <h2 className="text-[20px]">Give {character.name} a story</h2>
            <p className="mb-4 mt-1 text-[13.5px] text-ink-2">Write the arc in a sentence. The studio breaks it into milestones and writes the shots for each one.</p>
          </>
        )}
        {readOnly ? (
          <p className="text-[13px] text-ink-3">This character is view-only on your current plan.</p>
        ) : (
          <PitchForm character={character} existing={timelines.length} onDone={() => (setAdding(false), reload())} />
        )}
        {adding && (
          <button type="button" className="mono mt-3 text-[11px] underline" onClick={() => setAdding(false)}>
            Back to the timeline
          </button>
        )}
      </div>
    );

  return (
    <div className="relative">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-[20px]">{tl.title}</h2>
          <p className="mt-0.5 line-clamp-2 max-w-[560px] text-[12.5px] text-ink-3">{tl.pitch}</p>
        </div>
        <div className="flex items-center gap-2">
          {timelines.length > 1 && (
            <select className="field text-[12.5px]" value={tl.id} onChange={(e) => setWhich(e.target.value)} aria-label="Pick a timeline">
              {timelines.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          )}
          {!readOnly && (
            <button type="button" className="key-btn" data-variant="ghost" onClick={() => setAdding(true)}>
              New timeline
            </button>
          )}
        </div>
      </div>

      <ol className="node-map">
        {tl.nodes.map((n, i) => {
          const shots = (pins ?? []).filter((p) => p.node_id === n.id).map((p) => byId.get(p.generation_id)).filter((g): g is Generation => Boolean(g?.url));
          return (
            <li key={n.id} className="node-stop" data-open={open === n.id || undefined}>
              <span className="node-dot" aria-hidden>
                {i + 1}
              </span>
              <div className="node-card">
                <button type="button" className="block w-full text-left" onClick={() => setOpen(n.id)} aria-label={`Open ${n.title}`}>
                  <div className="text-[14.5px] font-semibold">{n.title}</div>
                  <p className="mt-0.5 line-clamp-2 text-[12.5px] text-ink-2">{n.beat}</p>
                </button>
                {shots.length > 0 && (
                  <div className="mt-2 flex gap-1.5">
                    {shots.slice(0, 5).map((g) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={g.id} src={g.url!} alt={`${n.title}, pinned`} className="node-thumb" />
                    ))}
                  </div>
                )}
                {!readOnly && (
                  <div className="node-tools">
                    <button type="button" className="icon-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up" data-tip="Move up">
                      <ChevronUpIcon size={13} />
                    </button>
                    <button type="button" className="icon-btn" disabled={i === tl.nodes.length - 1} onClick={() => move(i, 1)} aria-label="Move down" data-tip="Move down">
                      <ChevronDownIcon size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => window.confirm(`Delete "${n.title}"? Its shots stay in the Gallery.`) && act(() => studio.deleteNode(n.id))}
                      aria-label="Delete this Node"
                      data-tip="Delete"
                    >
                      <TrashIcon size={13} />
                    </button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {node && (
        <NodeDrawer
          node={node}
          characterId={character.id}
          readOnly={readOnly}
          generations={generations}
          pinned={pinnedIds}
          onPin={pin}
          generate={generate}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
