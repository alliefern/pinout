/**
 * Character DNA: what a character looks like, set with switches and sliders.
 *
 * One schema for the browser (the builder and its live DNA card) and the server
 * (create, update and prompt building). Hand-written instead of Zod so the app
 * keeps its dependency list short; parseDna is the only way in.
 *
 * Everything is a pick from a list except one short free-text field, so there's
 * no blank prompt box anywhere. Ages start in the twenties on purpose: the
 * studio only makes adults, and the margin keeps "18 or so" out of it.
 */

export const DNA_VERSION = 1;
export const SIGNATURE_MAX = 120;

type Opt<T extends string> = { id: T; label: string };
const opts = <T extends string>(o: Opt<T>[]) => o;

export const AGE_RANGES = opts([
  { id: "20s", label: "20s" },
  { id: "30s", label: "30s" },
  { id: "40s", label: "40s" },
  { id: "50s", label: "50s" },
  { id: "60s", label: "60s" },
  { id: "70s+", label: "70s+" },
] as const);

export const HEIGHTS = opts([
  { id: "petite", label: "Petite" },
  { id: "average", label: "Average" },
  { id: "tall", label: "Tall" },
] as const);

export const BUILDS = opts([
  { id: "slim", label: "Slim" },
  { id: "athletic", label: "Athletic" },
  { id: "average", label: "Average" },
  { id: "soft", label: "Soft" },
  { id: "broad", label: "Broad" },
  { id: "plus", label: "Plus" },
] as const);

/** Faders with five detents. 3 is the middle; the words are what the prompt says. */
export const PROPORTIONS = [
  { id: "shoulders", label: "Shoulders", words: ["very narrow shoulders", "narrow shoulders", "", "broad shoulders", "very broad shoulders"] },
  { id: "frame", label: "Frame", words: ["very fine-boned frame", "fine-boned frame", "", "sturdy frame", "very sturdy frame"] },
  { id: "legs", label: "Legs", words: ["notably short legs", "shorter legs", "", "longer legs", "notably long legs"] },
  { id: "face", label: "Face", words: ["very narrow face", "narrow face", "", "round face", "very round face"] },
] as const;

export const SKIN_TONES = opts([
  { id: "porcelain", label: "Porcelain" },
  { id: "fair", label: "Fair" },
  { id: "light", label: "Light" },
  { id: "light-medium", label: "Light medium" },
  { id: "medium", label: "Medium" },
  { id: "olive", label: "Olive" },
  { id: "tan", label: "Tan" },
  { id: "brown", label: "Brown" },
  { id: "deep-brown", label: "Deep brown" },
  { id: "deep", label: "Deep" },
] as const);

export const UNDERTONES = opts([
  { id: "cool", label: "Cool" },
  { id: "neutral", label: "Neutral" },
  { id: "warm", label: "Warm" },
] as const);

export const HAIR_LENGTHS = opts([
  { id: "bald", label: "Bald" },
  { id: "buzzed", label: "Buzzed" },
  { id: "short", label: "Short" },
  { id: "chin", label: "Chin" },
  { id: "shoulder", label: "Shoulder" },
  { id: "long", label: "Long" },
  { id: "very-long", label: "Very long" },
] as const);

export const HAIR_STYLES = opts([
  { id: "straight", label: "Straight" },
  { id: "wavy", label: "Wavy" },
  { id: "curly", label: "Curly" },
  { id: "coily", label: "Coily" },
  { id: "braids", label: "Braids" },
  { id: "locs", label: "Locs" },
  { id: "bun", label: "Bun" },
  { id: "ponytail", label: "Ponytail" },
  { id: "pixie", label: "Pixie" },
] as const);

export const HAIR_COLORS = opts([
  { id: "black", label: "Black" },
  { id: "dark-brown", label: "Dark brown" },
  { id: "brown", label: "Brown" },
  { id: "auburn", label: "Auburn" },
  { id: "red", label: "Red" },
  { id: "copper", label: "Copper" },
  { id: "honey", label: "Honey" },
  { id: "blonde", label: "Blonde" },
  { id: "platinum", label: "Platinum" },
  { id: "gray", label: "Gray" },
  { id: "white", label: "White" },
  { id: "pink", label: "Pink" },
  { id: "blue", label: "Blue" },
  { id: "green", label: "Green" },
  { id: "purple", label: "Purple" },
] as const);

export const STYLE_NOTES = opts([
  { id: "minimal", label: "Minimal" },
  { id: "streetwear", label: "Streetwear" },
  { id: "tailored", label: "Tailored" },
  { id: "vintage", label: "Vintage" },
  { id: "sporty", label: "Sporty" },
  { id: "boho", label: "Boho" },
  { id: "grunge", label: "Grunge" },
  { id: "preppy", label: "Preppy" },
  { id: "artsy", label: "Artsy" },
  { id: "glam", label: "Glam" },
] as const);
export const STYLE_NOTES_MAX = 3;

type Ids<T extends readonly { id: string }[]> = T[number]["id"];
export type ProportionKey = (typeof PROPORTIONS)[number]["id"];
export type Detent = 1 | 2 | 3 | 4 | 5;

export type Dna = {
  /** photoreal only until Allie says otherwise */
  look: "photoreal";
  age: Ids<typeof AGE_RANGES>;
  body: {
    height: Ids<typeof HEIGHTS>;
    build: Ids<typeof BUILDS>;
    proportions: Record<ProportionKey, Detent>;
  };
  skin: {
    tone: Ids<typeof SKIN_TONES>;
    undertone: Ids<typeof UNDERTONES>;
    pores: boolean;
    freckles: boolean;
    lines: boolean;
    noAirbrushing: boolean;
  };
  hair: {
    length: Ids<typeof HAIR_LENGTHS>;
    style: Ids<typeof HAIR_STYLES>;
    color: Ids<typeof HAIR_COLORS>;
  };
  signature: {
    tattoos: boolean;
    glasses: boolean;
    piercings: boolean;
    /** the one free-text field: "gap in front teeth, scar through left eyebrow" */
    extra: string;
  };
  style: Ids<typeof STYLE_NOTES>[];
};

export function defaultDna(): Dna {
  return {
    look: "photoreal",
    age: "30s",
    body: { height: "average", build: "average", proportions: { shoulders: 3, frame: 3, legs: 3, face: 3 } },
    skin: { tone: "medium", undertone: "neutral", pores: true, freckles: false, lines: false, noAirbrushing: true },
    hair: { length: "shoulder", style: "wavy", color: "dark-brown" },
    signature: { tattoos: false, glasses: false, piercings: false, extra: "" },
    style: ["minimal"],
  };
}

export type DnaResult = { ok: true; dna: Dna } | { ok: false; errors: string[] };

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/**
 * Validate anything (a request body, a jsonb column) into a Dna. Unknown keys are
 * dropped, every pick must be on its list, and the free text is trimmed, squashed
 * and capped. Never throws.
 */
export function parseDna(input: unknown): DnaResult {
  const errors: string[] = [];
  if (!isObj(input)) return { ok: false, errors: ["dna must be an object"] };

  const pick = <T extends readonly { id: string }[]>(list: T, v: unknown, path: string): Ids<T> => {
    if (typeof v === "string" && list.some((o) => o.id === v)) return v as Ids<T>;
    errors.push(`${path} must be one of ${list.map((o) => o.id).join(", ")}`);
    return list[0].id as Ids<T>;
  };
  const bool = (v: unknown, path: string): boolean => {
    if (typeof v === "boolean") return v;
    errors.push(`${path} must be true or false`);
    return false;
  };
  const sub = (v: unknown, path: string): Record<string, unknown> => {
    if (isObj(v)) return v;
    errors.push(`${path} must be an object`);
    return {};
  };

  if (input.look !== undefined && input.look !== "photoreal") errors.push("look must be photoreal");

  const body = sub(input.body, "body");
  const props = sub(body.proportions, "body.proportions");
  const proportions = {} as Record<ProportionKey, Detent>;
  for (const p of PROPORTIONS) {
    const v = props[p.id];
    if (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5) proportions[p.id] = v as Detent;
    else {
      errors.push(`body.proportions.${p.id} must be a whole number from 1 to 5`);
      proportions[p.id] = 3;
    }
  }

  const skin = sub(input.skin, "skin");
  const hair = sub(input.hair, "hair");
  const sig = sub(input.signature, "signature");

  let extra = "";
  if (sig.extra !== undefined) {
    if (typeof sig.extra !== "string") errors.push("signature.extra must be text");
    else {
      extra = cleanText(sig.extra);
      if (extra.length > SIGNATURE_MAX) errors.push(`signature.extra is ${SIGNATURE_MAX} characters max`);
    }
  }

  let style: Dna["style"] = [];
  if (input.style !== undefined) {
    if (!Array.isArray(input.style)) errors.push("style must be a list");
    else {
      style = [...new Set(input.style)].map((s, i) => pick(STYLE_NOTES, s, `style[${i}]`));
      if (style.length > STYLE_NOTES_MAX) errors.push(`style takes up to ${STYLE_NOTES_MAX} picks`);
    }
  }

  const dna: Dna = {
    look: "photoreal",
    age: pick(AGE_RANGES, input.age, "age"),
    body: { height: pick(HEIGHTS, body.height, "body.height"), build: pick(BUILDS, body.build, "body.build"), proportions },
    skin: {
      tone: pick(SKIN_TONES, skin.tone, "skin.tone"),
      undertone: pick(UNDERTONES, skin.undertone, "skin.undertone"),
      pores: bool(skin.pores, "skin.pores"),
      freckles: bool(skin.freckles, "skin.freckles"),
      lines: bool(skin.lines, "skin.lines"),
      noAirbrushing: bool(skin.noAirbrushing, "skin.noAirbrushing"),
    },
    hair: { length: pick(HAIR_LENGTHS, hair.length, "hair.length"), style: pick(HAIR_STYLES, hair.style, "hair.style"), color: pick(HAIR_COLORS, hair.color, "hair.color") },
    signature: { tattoos: bool(sig.tattoos, "signature.tattoos"), glasses: bool(sig.glasses, "signature.glasses"), piercings: bool(sig.piercings, "signature.piercings"), extra },
    style,
  };
  return errors.length ? { ok: false, errors } : { ok: true, dna };
}

/** Free text: no control or invisible characters, single spaces, trimmed. */
export function cleanText(s: string): string {
  return s
    .normalize("NFKC")
    .replace(/[\u0000-\u001f\u007f​-‏‪-‮⁠-⁤⁦-⁩﻿]|[\u{E0000}-\u{E007F}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const label = <T extends readonly Opt<string>[]>(list: T, id: string) => list.find((o) => o.id === id)?.label ?? id;

/**
 * The DNA as short plain phrases, in the order a photographer would brief them.
 * The live DNA card shows these; the server's prompt builder joins them.
 */
export function describeDna(d: Dna): string[] {
  const out: string[] = [];
  out.push(`adult in their ${d.age}`);
  out.push(`${label(HEIGHTS, d.body.height).toLowerCase()} height, ${label(BUILDS, d.body.build).toLowerCase()} build`);
  const shape = PROPORTIONS.map((p) => p.words[d.body.proportions[p.id] - 1]).filter(Boolean);
  if (shape.length) out.push(shape.join(", "));
  out.push(`${label(SKIN_TONES, d.skin.tone).toLowerCase()} skin with ${d.skin.undertone} undertones`);
  const texture = [d.skin.pores && "visible pores", d.skin.freckles && "freckles", d.skin.lines && "natural fine lines"].filter(Boolean) as string[];
  if (texture.length) out.push(texture.join(", "));
  if (d.skin.noAirbrushing) out.push("real skin texture, no airbrushing");
  if (d.hair.length === "bald") out.push("bald");
  else {
    const color = label(HAIR_COLORS, d.hair.color).toLowerCase();
    const len = d.hair.length === "very-long" ? "very long" : d.hair.length === "chin" ? "chin-length" : d.hair.length === "shoulder" ? "shoulder-length" : d.hair.length;
    out.push(`${len} ${label(HAIR_STYLES, d.hair.style).toLowerCase()} ${color} hair`);
  }
  const marks = [d.signature.tattoos && "tattoos", d.signature.glasses && "glasses", d.signature.piercings && "piercings"].filter(Boolean) as string[];
  if (marks.length) out.push(marks.join(", "));
  if (d.signature.extra) out.push(d.signature.extra);
  if (d.style.length) out.push(`${d.style.map((s) => label(STYLE_NOTES, s).toLowerCase()).join(", ")} style`);
  return out;
}
