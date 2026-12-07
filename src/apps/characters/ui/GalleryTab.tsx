"use client";

import { useMemo, useState } from "react";
import { useToast } from "@/components/ui";
import { toPinoutError } from "@/lib/errors";
import { studio, type Character, type Generation, type Pin, type Timeline } from "../data";
import { useGenerations, useStudioData } from "./hooks";
import { Shots } from "./Shots";

/** Gallery: every shot of this character, filterable by Node, with pin, download, delete and Drop to Chat. */
export function GalleryTab({ character }: { character: Character }) {
  const toast = useToast();
  const readOnly = character.access === "view";
  const { generations } = useGenerations(character.id);
  const { data: timelines } = useStudioData<Timeline[]>(() => studio.listTimelines(character.id), [character.id]);
  const tl = timelines?.[0] ?? null;
  const { data: pins, reload: reloadPins } = useStudioData<Pin[]>(() => (tl ? studio.listPins(tl.id) : Promise.resolve([])), [tl?.id]);
  const [filter, setFilter] = useState<string>("all");
  const nodes = useMemo(() => new Map((timelines ?? []).flatMap((t) => t.nodes).map((n) => [n.id, n])), [timelines]);
  const pinned = useMemo(() => new Set((pins ?? []).map((p) => p.generation_id)), [pins]);
  const shown = generations.filter((g) => (filter === "all" ? true : filter === "none" ? !g.node_id : g.node_id === filter));
  const labelFor = (g: Generation) => (g.node_id && nodes.get(g.node_id)?.title) || g.prompt.slice(0, 60);
  const pin = async (g: Generation, on: boolean) => {
    if (!g.node_id) return;
    try {
      await studio.setPin(g.node_id, g.id, on);
      reloadPins();
    } catch (e) {
      toast(toPinoutError(e).message);
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[20px]">Gallery</h2>
          <p className="mt-0.5 text-[12.5px] text-ink-3">Private to you. An image goes public only when you drop it into chat.</p>
        </div>
        {nodes.size > 0 && (
          <select className="field text-[12.5px]" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by Node">
            <option value="all">All shots</option>
            {[...nodes.values()].map((n) => (
              <option key={n.id} value={n.id}>
                {n.title}
              </option>
            ))}
            <option value="none">Not on a Node</option>
          </select>
        )}
      </div>
      {shown.length ? (
        <Shots items={shown} labelFor={labelFor} pinned={pinned} onPin={readOnly ? undefined : pin} readOnly={readOnly} />
      ) : (
        <p className="py-10 text-center text-[13px] text-ink-3">No shots yet. Open a Node on the Timeline and hit Generate.</p>
      )}
    </div>
  );
}
