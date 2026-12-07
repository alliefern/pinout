"use client";

import { useEffect, useRef, useState } from "react";
import { RunLeds } from "@/components/apps/GenerateButton";
import { CameraIcon, LockIcon, TrashIcon } from "@/components/Icons";
import { Switch, useToast } from "@/components/ui";
import { toPinoutError } from "@/lib/errors";
import { studio, type Character, type Ref } from "../data";
import { useEntitlements, useGenerations, useStudioData } from "./hooks";

/**
 * References: the photos that keep a character's face the same from shot to
 * shot. Locked ones travel with every generation. The reference portrait is
 * shot from the DNA automatically (on create and on every Save DNA); uploads
 * need a consent tick first, once, stored with the time.
 */
export function RefsTab({ character }: { character: Character }) {
  const toast = useToast();
  const readOnly = character.access === "view";
  const ent = useEntitlements().data;
  const { data: refs, reload: reloadRefs } = useStudioData<Ref[]>(() => studio.listRefs(character.id), [character.id]);
  // a portrait job in flight: show it, and re-read References when it lands
  const { generations, generate } = useGenerations(character.id);
  const shooting = generations.find((g) => g.prompt_source === "portrait" && (g.status === "queued" || g.status === "running")) ?? null;
  const lastShot = useRef<string | null>(null);
  useEffect(() => {
    if (shooting) lastShot.current = shooting.id;
    else if (lastShot.current) {
      const done = generations.find((g) => g.id === lastShot.current);
      lastShot.current = null;
      reloadRefs();
      if (done && done.status !== "succeeded") toast("The portrait didn't come out. Your credit is back in your wallet.");
    }
  }, [shooting, generations, reloadRefs, toast]);
  const hasPortrait = refs?.some((r) => r.portrait) ?? false;
  const reshoot = async () => {
    try {
      await generate({ characterId: character.id, scene: "", tier: "standard", source: "portrait" });
    } catch (e) {
      toast(toPinoutError(e).message);
    }
  };
  const { data: consent, reload: reloadConsent } = useStudioData<boolean>(() => studio.hasConsent(), []);
  const [tick, setTick] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const cap = ent?.max_reference_photos ?? 4;
  const lockCap = ent?.max_locked_refs ?? 2;
  const count = refs?.length ?? 0;
  const locked = refs?.filter((r) => r.locked).length ?? 0;

  const agree = async () => {
    try {
      await studio.giveConsent();
      reloadConsent();
    } catch (e) {
      toast(toPinoutError(e).message);
    }
  };
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const f of [...files].slice(0, Math.max(0, cap - count))) await studio.addRef(character.id, f);
    } catch (e) {
      toast(toPinoutError(e).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="max-w-[760px]">
      <h2 className="text-[20px]">References</h2>
      <p className="mt-1 text-[13.5px] text-ink-2">
        The reference portrait is shot from {character.name}&apos;s DNA, and reshot every time you save the DNA. Add photos of the face you want too, from a few
        angles. Locked references go with every shot (up to {lockCap} on your plan). They&apos;re private: only you can see them, and deleting the character
        deletes them.
      </p>

      {consent === false && !readOnly && (
        <div className="panel mt-4 p-4">
          <label className="flex items-start gap-2.5 text-[13.5px]">
            <input type="checkbox" className="mt-1" checked={tick} onChange={(e) => setTick(e.target.checked)} />
            <span>This is me, or I have permission to use these photos. No photos of anyone under 18.</span>
          </label>
          <div className="mt-3 flex justify-end">
            <button type="button" className="key-btn" disabled={!tick} onClick={agree}>
              Agree
            </button>
          </div>
        </div>
      )}

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {shooting && (
          <div className="ref-slot" aria-live="polite">
            <RunLeds label="Shooting the portrait" />
            <span className="mt-1.5 text-[12.5px] font-semibold">Shooting the portrait</span>
            <span className="mono mt-0.5 text-[10px] text-ink-3">white pajamas, white background</span>
          </div>
        )}
        {(refs ?? []).map((r) => (
          <figure key={r.id} className="result-card">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={r.url} alt={r.name} className="aspect-square w-full object-cover" />
            <figcaption className="flex items-center gap-2 border-t px-2 py-1.5" style={{ borderColor: "var(--line)" }}>
              <Switch
                checked={r.locked}
                label={r.locked ? "Unlock this reference" : "Lock this reference"}
                onChange={async (v) => {
                  if (readOnly) return;
                  try {
                    await studio.setLocked(r.id, v);
                  } catch (e) {
                    toast(toPinoutError(e).message);
                  }
                }}
              />
              <span className="mono flex items-center gap-1 text-[10px] uppercase tracking-wider text-ink-3">
                {r.locked && <LockIcon size={11} />}
                {r.portrait ? "Portrait" : r.locked ? "Locked" : "Stored"}
              </span>
              {!readOnly && (
                <button
                  type="button"
                  className="icon-btn ml-auto"
                  aria-label={r.portrait ? "Remove the portrait from references" : "Delete this reference"}
                  data-tip={r.portrait ? "Remove" : "Delete"}
                  onClick={async () => {
                    if (!window.confirm(r.portrait ? "Take the portrait out of References? It stays in the Gallery." : "Delete this photo? The file is removed too.")) return;
                    try {
                      await studio.deleteRef(r.id);
                    } catch (e) {
                      toast(toPinoutError(e).message);
                    }
                  }}
                >
                  <TrashIcon size={13} />
                </button>
              )}
            </figcaption>
          </figure>
        ))}
        {!readOnly && consent && count < cap && (
          <button type="button" className="ref-slot" onClick={() => input.current?.click()} disabled={busy} aria-busy={busy || undefined}>
            <CameraIcon size={20} />
            <span className="mt-1.5 text-[12.5px] font-semibold">{busy ? "Checking..." : "Add a photo"}</span>
            <span className="mono mt-0.5 text-[10px] text-ink-3">PNG, JPG or WebP</span>
          </button>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <p className="mono text-[10.5px] text-ink-3">
          {count} of {cap} references · {locked} of {lockCap} locked
        </p>
        {!readOnly && !shooting && refs && (
          <button type="button" className="text-link mono ml-auto text-[11px]" onClick={reshoot}>
            {hasPortrait ? "Reshoot the portrait" : "Shoot a reference portrait"} · 1 credit
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => upload(e.target.files)} />
    </div>
  );
}
