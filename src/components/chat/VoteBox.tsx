"use client";

import { useEffect, useMemo, useState } from "react";
import { backend } from "@/lib/backend";
import { COPY } from "@/lib/constants";
import { bus } from "@/lib/bus";
import type { Idea } from "@/lib/types";
import { FlipButton, Modal, Segmented, useToast } from "../ui";

export function VoteBoxModal({ meId: _meId, isAdmin, onClose }: { meId: string; isAdmin: boolean; onClose: () => void }) {
  const toast = useToast();
  const [tab, setTab] = useState<Idea["kind"]>("room");
  const [sort, setSort] = useState<"top" | "new">("top");
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [voted, setVoted] = useState<Set<string>>(new Set());
  const [title, setTitle] = useState("");
  const [pitch, setPitch] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    backend.listIdeas().then(setIdeas);
    backend.myIdeaVotes().then((v) => setVoted(new Set(v)));
    return bus.on("ideas", (row) => {
      setIdeas((list) => {
        if (!list) return list;
        const i = list.findIndex((x) => x.id === row.id);
        if (i === -1) return [row, ...list];
        const next = list.slice();
        next[i] = row;
        return next;
      });
    });
  }, []);

  const shown = useMemo(() => {
    const list = (ideas ?? []).filter((i) => i.kind === tab);
    return sort === "top"
      ? [...list].sort((a, b) => b.votes - a.votes || b.created_at.localeCompare(a.created_at))
      : [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [ideas, tab, sort]);

  const toggle = async (idea: Idea) => {
    const on = !voted.has(idea.id);
    setVoted((s) => {
      const n = new Set(s);
      if (on) n.add(idea.id);
      else n.delete(idea.id);
      return n;
    });
    setIdeas((list) => list?.map((x) => (x.id === idea.id ? { ...x, votes: Math.max(0, x.votes + (on ? 1 : -1)) } : x)) ?? null);
    try {
      await backend.toggleIdeaVote(idea.id, on);
    } catch {
      toast("Vote didn't land.");
    }
  };

  const submit = async () => {
    if (title.trim().length < 2 || pitch.trim().length < 2) return;
    setBusy(true);
    try {
      const idea = await backend.createIdea(tab, title.trim(), pitch.trim());
      setIdeas((l) => (l?.some((x) => x.id === idea.id) ? l : [idea, ...(l ?? [])]));
      setTitle("");
      setPitch("");
    } catch {
      toast("Couldn't post that. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} width={520} label="Vote Box">
      <div className="p-6">
        <h2 className="text-[19px]">Vote Box</h2>
        <p className="mt-1 text-[13px] text-ink-2">{COPY.voteBoxSub}</p>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { id: "room", label: "Room Ideas" },
              { id: "feature", label: "Feature Ideas" },
            ]}
          />
          <Segmented
            value={sort}
            onChange={setSort}
            options={[
              { id: "top", label: "Most Voted" },
              { id: "new", label: "Newest" },
            ]}
          />
        </div>

        <div className="mt-4 space-y-2">
          <input
            className="field"
            placeholder={tab === "room" ? "#room-name" : "Feature title"}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={60}
          />
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              className="field"
              placeholder="1-line pitch"
              value={pitch}
              onChange={(e) => setPitch(e.target.value)}
              maxLength={120}
              onKeyDown={(e) => e.key === "Enter" && submit()}
            />
            <FlipButton label="Submit" hoverLabel="Put it on the board" onClick={submit} disabled={busy || title.trim().length < 2 || pitch.trim().length < 2} className="sm:min-w-[96px]" />
          </div>
        </div>

        <div className="scroll-quiet mt-5 space-y-1.5 sm:max-h-[46vh] sm:overflow-auto">
          {ideas === null ? (
            <div className="skeleton h-14" />
          ) : shown.length === 0 ? (
            <p className="mono py-6 text-center text-[11.5px] text-ink-3">{COPY.voteBoxEmpty}</p>
          ) : (
            shown.map((i) => (
              <div key={i.id} className="flex items-center gap-3 rounded-lg border px-3 py-2.5" style={{ borderColor: "var(--line)" }}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[13.5px] font-semibold">{i.title}</span>
                    {i.status === "shipped" && <span className="pill" style={{ color: "var(--signal)", borderColor: "var(--signal)" }}>SHIPPED</span>}
                  </div>
                  <div className="line-clamp-2 text-[12px] text-ink-3">{i.pitch}</div>
                  {isAdmin && i.status !== "shipped" && (
                    <button
                      className="text-link mono mt-0.5 text-[10.5px]"
                      onClick={() => backend.adminSetIdeaStatus(i.id, "shipped").then(() => setIdeas((l) => l?.map((x) => (x.id === i.id ? { ...x, status: "shipped" } : x)) ?? null))}
                    >
                      mark shipped
                    </button>
                  )}
                </div>
                <span className="mono w-5 flex-none text-right text-[12px] tabular-nums">{i.votes}</span>
                <FlipButton
                  size="sm"
                  variant={voted.has(i.id) ? "primary" : "ghost"}
                  label={voted.has(i.id) ? "Voted" : "Vote"}
                  hoverLabel={voted.has(i.id) ? "Undo" : "+1 signal"}
                  onClick={() => toggle(i)}
                  className="w-[78px] flex-none"
                />
              </div>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
