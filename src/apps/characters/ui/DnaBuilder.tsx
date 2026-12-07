"use client";

import { useState } from "react";
import { Segmented, Switch } from "@/components/ui";
import {
  AGE_RANGES,
  BUILDS,
  describeDna,
  HAIR_COLORS,
  HAIR_LENGTHS,
  HAIR_STYLES,
  HEIGHTS,
  PROPORTIONS,
  SIGNATURE_MAX,
  SKIN_TONES,
  STYLE_NOTES,
  STYLE_NOTES_MAX,
  UNDERTONES,
  type Detent,
  type Dna,
} from "../dna";
import { checkScenePrompt } from "../prompt";

// display only: a swatch per tone so the picker reads at a glance
const SWATCH: Record<string, string> = {
  porcelain: "#f6e3d7", fair: "#efd2bd", light: "#e6bf9f", "light-medium": "#d9a77f", medium: "#c18a62",
  olive: "#b08a5c", tan: "#a06d45", brown: "#7d4f31", "deep-brown": "#5c3822", deep: "#3d2416",
};
const HAIR_SWATCH: Record<string, string> = {
  black: "#1b1b1b", "dark-brown": "#3b2618", brown: "#5e3d26", auburn: "#7c3420", red: "#a8361e", copper: "#b8642c",
  honey: "#c9954e", blonde: "#e0c27a", platinum: "#ece6d4", gray: "#9a9a96", white: "#f1f0ec", pink: "#e58bb0",
  blue: "#4f7bd1", green: "#4f9a6b", purple: "#7d5bc1",
};

function Row({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="dna-row">
      <div className="micro">{label}</div>
      <div className="min-w-0">
        {children}
        {hint && <p className="mt-1 text-[11.5px] text-ink-3">{hint}</p>}
      </div>
    </div>
  );
}

function Chips<T extends string>({ options, value, onChange, swatch, multi }: {
  options: readonly { id: T; label: string }[];
  value: T | T[];
  onChange: (v: T) => void;
  swatch?: Record<string, string>;
  multi?: boolean;
}) {
  const on = (id: T) => (Array.isArray(value) ? value.includes(id) : value === id);
  return (
    <div className="flex flex-wrap gap-1.5" role={multi ? "group" : "radiogroup"}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          className="chip"
          {...(multi ? { "aria-pressed": on(o.id) } : { role: "radio", "aria-checked": on(o.id) })}
          data-on={on(o.id) || undefined}
          onClick={() => onChange(o.id)}
        >
          {swatch && <span className="chip-swatch" style={{ background: swatch[o.id] }} aria-hidden />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A fader with five detents. The middle detent says nothing; the ends exaggerate. */
function Fader({ label, value, words, onChange }: { label: string; value: Detent; words: readonly string[]; onChange: (v: Detent) => void }) {
  return (
    <label className="fader-wrap">
      <span className="mono w-[78px] flex-none text-[10.5px] uppercase tracking-wider text-ink-3">{label}</span>
      <input
        type="range"
        className="fader"
        min={1}
        max={5}
        step={1}
        value={value}
        aria-valuetext={words[value - 1] || "average"}
        onChange={(e) => onChange(Number(e.target.value) as Detent)}
      />
      <span className="w-[132px] flex-none truncate text-[11.5px] text-ink-2">{words[value - 1] || "average"}</span>
    </label>
  );
}

/**
 * "No blank boxes": the whole look is set with keys, faders and switches. The
 * one text field is for the small details nothing else covers, and it's optional.
 */
export function DnaBuilder({
  initialName = "",
  initial,
  nameEditable = true,
  submitLabel,
  busy,
  onSubmit,
  onCancel,
  note,
}: {
  /** one line next to the buttons, e.g. what saving costs */
  note?: string;
  initialName?: string;
  initial: Dna;
  nameEditable?: boolean;
  submitLabel: string;
  busy?: boolean;
  onSubmit: (name: string, dna: Dna) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [d, setD] = useState<Dna>(initial);
  const set = (fn: (x: Dna) => void) =>
    setD((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
  const extraProblem = d.signature.extra ? checkScenePrompt(d.signature.extra, SIGNATURE_MAX) : null;
  const canSave = (!nameEditable || name.trim().length > 0) && !extraProblem && !busy;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="panel p-4 sm:p-5">
        {nameEditable && (
          <label className="mb-4 block">
            <span className="micro mb-1.5 block">Name</span>
            <input className="field w-full text-[16px] sm:text-[14px]" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Betty" />
          </label>
        )}

        <h3 className="dna-h">Body</h3>
        <Row label="Age">
          <Segmented value={d.age} options={[...AGE_RANGES]} onChange={(v) => set((x) => void (x.age = v))} />
        </Row>
        <Row label="Height">
          <Segmented value={d.body.height} options={[...HEIGHTS]} onChange={(v) => set((x) => void (x.body.height = v))} />
        </Row>
        <Row label="Build">
          <Segmented value={d.body.build} options={[...BUILDS]} onChange={(v) => set((x) => void (x.body.build = v))} />
        </Row>
        <Row label="Shape">
          <div className="space-y-1.5">
            {PROPORTIONS.map((p) => (
              <Fader key={p.id} label={p.label} words={p.words} value={d.body.proportions[p.id]} onChange={(v) => set((x) => void (x.body.proportions[p.id] = v))} />
            ))}
          </div>
        </Row>

        <h3 className="dna-h">Skin</h3>
        <Row label="Tone">
          <Chips options={SKIN_TONES} value={d.skin.tone} swatch={SWATCH} onChange={(v) => set((x) => void (x.skin.tone = v))} />
        </Row>
        <Row label="Undertone">
          <Segmented value={d.skin.undertone} options={[...UNDERTONES]} onChange={(v) => set((x) => void (x.skin.undertone = v))} />
        </Row>
        <Row label="Texture">
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
            {(
              [
                ["pores", "Pores"],
                ["freckles", "Freckles"],
                ["lines", "Fine lines"],
                ["noAirbrushing", "No airbrushing"],
              ] as const
            ).map(([k, label]) => (
              <span key={k} className="flex items-center gap-2 text-[12.5px]">
                <Switch checked={d.skin[k]} label={label} onChange={(v) => set((x) => void (x.skin[k] = v))} />
                {label}
              </span>
            ))}
          </div>
        </Row>

        <h3 className="dna-h">Hair</h3>
        <Row label="Length">
          <Chips options={HAIR_LENGTHS} value={d.hair.length} onChange={(v) => set((x) => void (x.hair.length = v))} />
        </Row>
        {d.hair.length !== "bald" && (
          <>
            <Row label="Style">
              <Chips options={HAIR_STYLES} value={d.hair.style} onChange={(v) => set((x) => void (x.hair.style = v))} />
            </Row>
            <Row label="Color">
              <Chips options={HAIR_COLORS} value={d.hair.color} swatch={HAIR_SWATCH} onChange={(v) => set((x) => void (x.hair.color = v))} />
            </Row>
          </>
        )}

        <h3 className="dna-h">Signature</h3>
        <Row label="Details">
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {(
              [
                ["tattoos", "Tattoos"],
                ["glasses", "Glasses"],
                ["piercings", "Piercings"],
              ] as const
            ).map(([k, label]) => (
              <span key={k} className="flex items-center gap-2 text-[12.5px]">
                <Switch checked={d.signature[k]} label={label} onChange={(v) => set((x) => void (x.signature[k] = v))} />
                {label}
              </span>
            ))}
          </div>
        </Row>
        <Row label="Anything else" hint={extraProblem ?? "Optional. Gap in the front teeth, a scar through one eyebrow, that kind of thing."}>
          <input
            className="field w-full text-[16px] sm:text-[13.5px]"
            value={d.signature.extra}
            maxLength={SIGNATURE_MAX}
            onChange={(e) => set((x) => void (x.signature.extra = e.target.value))}
            placeholder="Small details only"
            aria-invalid={Boolean(extraProblem) || undefined}
          />
        </Row>
        <Row label="Style" hint={`Up to ${STYLE_NOTES_MAX}.`}>
          <Chips
            multi
            options={STYLE_NOTES}
            value={d.style}
            onChange={(v) =>
              set((x) => {
                x.style = x.style.includes(v) ? x.style.filter((s) => s !== v) : x.style.length < STYLE_NOTES_MAX ? [...x.style, v] : x.style;
              })
            }
          />
        </Row>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t pt-4" style={{ borderColor: "var(--line)" }}>
          {note && <p className="mr-auto max-w-[360px] text-[12px] text-ink-3">{note}</p>}
          {onCancel && (
            <button type="button" className="key-btn" data-variant="ghost" onClick={onCancel}>
              Cancel
            </button>
          )}
          <button type="button" className="key-btn" disabled={!canSave} aria-busy={busy || undefined} onClick={() => onSubmit(name.trim(), { ...d, signature: { ...d.signature, extra: d.signature.extra.trim() } })}>
            {submitLabel}
          </button>
        </div>
      </div>

      {/* the live DNA card */}
      <aside className="dna-card lg:sticky lg:top-4 lg:self-start" aria-label="DNA card">
        <div className="micro">DNA card</div>
        <div className="mt-1 text-[17px] font-semibold">{(nameEditable ? name : initialName).trim() || "Unnamed"}</div>
        <div className="mono mt-0.5 text-[10px] uppercase tracking-wider text-ink-3">Photoreal</div>
        <ul className="mt-3 space-y-1.5 text-[12.5px] text-ink-2">
          {describeDna(d).map((line, i) => (
            <li key={i} className="flex gap-2">
              <span className="led mt-[6px] flex-none" data-on="true" aria-hidden />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
