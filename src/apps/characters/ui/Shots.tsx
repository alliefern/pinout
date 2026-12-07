"use client";

import { useState } from "react";
import { ResultCard } from "@/components/apps/ResultCard";
import { RunLeds } from "@/components/apps/GenerateButton";
import { PinIcon } from "@/components/Icons";
import { useToast } from "@/components/ui";
import { toPinoutError } from "@/lib/errors";
import { studio, type Generation } from "../data";
import { charactersApp } from "../manifest";
import { DropDialog } from "./DropDialog";

// a private studio keeps everything to itself: no Drop to chat
const CAN_DROP = charactersApp.status !== "private";

const FAILED: Record<string, string> = {
  nsfw: "Blocked by the safety scan. Credits refunded.",
  timeout: "Took too long. Credits refunded.",
};

/** A grid of generations: running ones blink, failed ones say why, finished ones get the full card. */
export function Shots({
  items,
  labelFor,
  pinned,
  onPin,
  readOnly,
}: {
  items: Generation[];
  labelFor: (g: Generation) => string;
  pinned?: Set<string>;
  onPin?: (g: Generation, on: boolean) => void;
  readOnly?: boolean;
}) {
  const toast = useToast();
  const [dropping, setDropping] = useState<Generation | null>(null);
  if (!items.length) return null;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {items.map((g) =>
          g.status === "succeeded" && g.url ? (
            <div key={g.id} className="relative">
              <ResultCard
                src={g.url}
                alt={labelFor(g)}
                filename={`${labelFor(g).replace(/[^\w-]+/g, "-").toLowerCase()}.${g.mime === "image/svg+xml" ? "svg" : g.mime?.split("/")[1] ?? "png"}`}
                footer={labelFor(g)}
                onDrop={readOnly || !CAN_DROP ? undefined : () => setDropping(g)}
                onDelete={
                  readOnly
                    ? undefined
                    : async () => {
                        if (!window.confirm("Delete this image? This can't be undone.")) return;
                        try {
                          await studio.deleteGeneration(g.id);
                        } catch (e) {
                          toast(toPinoutError(e).message);
                        }
                      }
                }
              />
              {onPin && g.node_id && (
                <button
                  type="button"
                  className="pin-key"
                  aria-pressed={pinned?.has(g.id) ?? false}
                  aria-label={pinned?.has(g.id) ? "Unpin from the timeline" : "Pin to the timeline"}
                  onClick={() => onPin(g, !pinned?.has(g.id))}
                >
                  <PinIcon size={13} />
                  {pinned?.has(g.id) ? "Pinned" : "Pin"}
                </button>
              )}
            </div>
          ) : g.status === "queued" || g.status === "running" ? (
            <div key={g.id} className="shot-slot" aria-live="polite">
              <RunLeds label="Shooting" />
              <span className="mono mt-2 text-[10.5px] text-ink-3">shooting</span>
            </div>
          ) : (
            <div key={g.id} className="shot-slot" data-failed="true">
              <span className="text-[12px] text-ink-2">{FAILED[g.error ?? ""] ?? "That one didn't come out. Credits refunded."}</span>
            </div>
          ),
        )}
      </div>
      <DropDialog generation={dropping} label={dropping ? labelFor(dropping) : ""} onClose={() => setDropping(null)} />
    </>
  );
}
