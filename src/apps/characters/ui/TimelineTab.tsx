"use client";

import { useEffect, useMemo, useState } from "react";
import { GenerateButton } from "@/components/apps/GenerateButton";
import { ChevronDownIcon, ChevronUpIcon, TrashIcon } from "@/components/Icons";
import { useToast } from "@/components/ui";
import { useWallet } from "@/components/wallet/WalletProvider";
import { toPinoutError } from "@/lib/errors";
import { charactersApp } from "../manifest";
import { checkScenePrompt } from "../prompt";
import { BRIEF_MAX, MIN_NODES, PITCH_MAX, SPANS, VIBES, briefProblem, cleanBrief, emptyBrief, type StoryBrief } from "../story";
import { studio, type Character, type Generation, type Pin, type Timeline } from "../data";
import { useEntitlements, useGenerations, useStudioData } from "./hooks";
import { NodeDrawer } from "./NodeDrawer";

const PROMPT_MAX = 600;

/** Chips with an "other" escape hatch: pick one of the presets or type your own. */
function Chips({ label, options, value, max, onChange }: { label: string; options: readonly string[]; value: string; max: number; onChange: (v: string) => void }) {
  const custom = value !== "" && !options.includes(value);
  return (
    <div>
      <span className="micro mb-1.5 block">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button key={o} type="button" className="chip" aria-pressed={value === o} data-on={value === o || undefined} onClick={() => onChange(value === o ? "" : o)}>
            {o}
          </button>
        ))}
        <input
          className="field w-[150px] text-[16px] sm:text-[12.5px]"
          maxLength={max}
          value={custom ? value : ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Or your own"
          aria-label={`${label}, in your own words`}
        />
      </div>
    </div>
  );
}

/** The questions before "Generate storyline & prompts". Only the pitch is required. */
function StoryForm({ character, onDone, existing }: { character: Character; onDone: () => void; existing: number }) {
  const toast = useToast();
  const { refresh } = useWallet();
  const ent = useEntitlements().data;
  const maxNodes = ent?.max_nodes ?? 6;
  const [pitch, setPitch] = useState("");
  const [brief, setBrief] = useState<StoryBrief>(emptyBrief);
  const [running, setRunning] = useState(false);
  const set = <K extends keyof StoryBrief>(k: K, v: StoryBrief[K]) => setBrief((b) => ({ ...b, [k]: v }));
  const problem = (pitch.trim() ? checkScenePrompt(pitch, PITCH_MAX) : null) ?? briefProblem(cleanBrief(brief));
  const capped = ent?.max_timelines_per_character != null && existing >= ent.max_timelines_per_character;
  const counts = Array.from({ length: Math.max(0, maxNodes - MIN_NODES + 1) }, (_, i) => MIN_NODES + i);
  const go = async () => {
    setRunning(true);
    try {
      await studio.createTimeline(character.id, pitch, cleanBrief(brief));
      setPitch("");
      setBrief(emptyBrief());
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
    <div className="panel space-y-4 p-4 sm:p-5">
      <label className="block">
        <span className="micro mb-1.5 block">What&apos;s the story? (the only must)</span>
        <textarea
          className="field w-full text-[16px] sm:text-[14px]"
          rows={3}
          maxLength={PITCH_MAX}
          value={pitch}
          onChange={(e) => setPitch(e.target.value)}
          placeholder={`${character.name} is starting university for strings performance. Map out the first semester.`}
        />
      </label>
      <Chips label="The vibe" options={VIBES} value={brief.vibe} max={BRIEF_MAX.vibe} onChange={(v) => set("vibe", v)} />
      <label className="block">
        <span className="micro mb-1.5 block">Where does it happen?</span>
        <input
          className="field w-full text-[16px] sm:text-[13.5px]"
          maxLength={BRIEF_MAX.setting}
          value={brief.setting}
          onChange={(e) => set("setting", e.target.value)}
          placeholder="A rainy college town, her tiny dorm, the practice rooms"
        />
      </label>
      <Chips label="How much time does it cover?" options={SPANS} value={brief.span} max={BRIEF_MAX.span} onChange={(v) => set("span", v)} />
      <label className="block">
        <span className="micro mb-1.5 block">Moments you definitely want</span>
        <textarea
          className="field w-full text-[16px] sm:text-[13.5px]"
          rows={2}
          maxLength={BRIEF_MAX.moments}
          value={brief.moments}
          onChange={(e) => set("moments", e.target.value)}
          placeholder="Move-in day, first recital, a late-night diner run with her roommate"
        />
        <span className="mt-1 block text-[11.5px] text-ink-3">Separate them with commas. Each one becomes a milestone.</span>
      </label>
      <label className="block">
        <span className="micro mb-1.5 block">Anything to keep out?</span>
        <input
          className="field w-full text-[16px] sm:text-[13.5px]"
          maxLength={BRIEF_MAX.avoid}
          value={brief.avoid}
          onChange={(e) => set("avoid", e.target.value)}
          placeholder="No boyfriend plotline, no beach shots"
        />
      </label>
      <div>
        <span className="micro mb-1.5 block">How many milestones?</span>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="chip" aria-pressed={brief.milestones === null} data-on={brief.milestones === null || undefined} onClick={() => set("milestones", null)}>
            You pick
          </button>
          {counts.map((n) => (
            <button key={n} type="button" className="chip" aria-pressed={brief.milestones === n} data-on={brief.milestones === n || undefined} onClick={() => set("milestones", n)}>
              {n}
            </button>
          ))}
        </div>
      </div>
      <p className="text-[11.5px] text-ink-3" role={problem ? "alert" : undefined}>
        {problem ?? `Skip any question you like. You can edit every milestone and prompt afterward, or add your own.`}
      </p>
      <div className="flex justify-end">
        <GenerateButton
          label="Generate storyline & prompts"
          cost={charactersApp.costs.timeline}
          running={running}
          disabled={!pitch.trim() || Boolean(problem)}
          onClick={go}
        />
      </div>
    </div>
  );
}

/** Add your own milestone at the end of the timeline. Free: nothing is generated until a shot is taken. */
function AddMilestone({ character, timelineId, onDone }: { character: Character; timelineId: string; onDone: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [beat, setBeat] = useState("");
  const [prompts, setPrompts] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const template = (t: string) => [
    `${character.name} during ${t || "this moment"}, candid full-body shot, natural light`,
    `Close-up of ${character.name} during ${t || "this moment"}, expressive face, shallow depth of field`,
    `Wide shot of ${character.name} in the middle of ${t || "this moment"}, the setting in view, cinematic`,
  ];
  const touched = prompts.length > 0;
  const shown = touched ? prompts : template(title.trim());
  const problem =
    (title.trim() ? checkScenePrompt(title, 80) : null) ??
    (beat.trim() ? checkScenePrompt(beat, PROMPT_MAX) : null) ??
    shown.map((p) => (p.trim() ? checkScenePrompt(p, PROMPT_MAX) : "Every prompt needs some words.")).find(Boolean) ??
    null;
  const reset = () => (setOpen(false), setTitle(""), setBeat(""), setPrompts([]));
  const save = async () => {
    setSaving(true);
    try {
      await studio.addNode(timelineId, { title: title.trim(), beat: beat.trim(), prompts: shown.map((p) => p.trim()) });
      reset();
      onDone();
    } catch (e) {
      toast(toPinoutError(e).message);
    } finally {
      setSaving(false);
    }
  };
  if (!open)
    return (
      <button type="button" className="key-btn mt-3" data-variant="ghost" onClick={() => setOpen(true)}>
        Add a milestone
      </button>
    );
  return (
    <div className="panel mt-3 space-y-3 p-4">
      <label className="block">
        <span className="micro mb-1.5 block">Milestone</span>
        <input className="field w-full text-[16px] sm:text-[13.5px]" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="First recital" />
      </label>
      <label className="block">
        <span className="micro mb-1.5 block">What happens</span>
        <textarea
          className="field w-full text-[16px] sm:text-[13.5px]"
          rows={2}
          maxLength={PROMPT_MAX}
          value={beat}
          onChange={(e) => setBeat(e.target.value)}
          placeholder="Nerves backstage, then she nails the solo."
        />
      </label>
      <div className="space-y-2">
        <span className="micro block">Shot prompts (edit them however you like)</span>
        {shown.map((p, i) => (
          <textarea
            key={i}
            className="field w-full text-[16px] sm:text-[13px]"
            rows={2}
            maxLength={PROMPT_MAX}
            value={p}
            onChange={(e) => setPrompts(shown.map((q, j) => (j === i ? e.target.value : q)))}
            aria-label={`Prompt ${i + 1}`}
          />
        ))}
      </div>
      {problem && (
        <p className="text-[11.5px] text-ink-3" role="alert">
          {problem}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className="key-btn" data-variant="ghost" onClick={reset}>
          Cancel
        </button>
        <button type="button" className="key-btn" disabled={saving || !title.trim() || Boolean(problem)} onClick={save}>
          {saving ? "Adding..." : "Add milestone"}
        </button>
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
            <p className="mb-4 mt-1 text-[13.5px] text-ink-2">Answer a few questions and the studio maps the arc into milestones, each with shot prompts ready to run. Everything stays editable.</p>
          </>
        )}
        {readOnly ? (
          <p className="text-[13px] text-ink-3">This character is view-only on your current plan.</p>
        ) : (
          <StoryForm character={character} existing={timelines.length} onDone={() => (setAdding(false), reload())} />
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

      {!readOnly && <AddMilestone character={character} timelineId={tl.id} onDone={reload} />}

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
