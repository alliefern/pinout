/**
 * Scene prompts: the rules check every prompt goes through, and the server's
 * prompt builder. Pure, so the browser can warn early and the server can enforce.
 *
 * The client only ever sends a character id and the scene text. The full prompt
 * (DNA + scene + wardrobe + house rules) is built here on the server, so nobody
 * can talk their way past the house rules by editing a request.
 */
import { ruleCheck } from "@/lib/promptLibrary";
import { cleanText, describeDna, type Dna } from "./dna";
import { POSE_DIRECTION } from "./poses";

export const SCENE_MAX = 600;

// Word-boundary lists. Deliberately blunt: a false "no" costs a rephrase, a false
// "yes" costs a person. "minor" alone isn't here because "B minor" is a key.
const MINORS = [
  /\b(child|children|kids?|toddlers?|infants?|preteens?|tweens?|teens?|teenagers?|teenage|underage|under-age|schoolgirls?|schoolboys?|high[- ]?schoolers?|middle[- ]?schoolers?|loli|shota|minors)\b/i,
  /\b(1[0-7]|[1-9])[- ]?(year|yr)s?[- ]?old\b/i,
  /\b(aged?|age)\s+(1[0-7]|[1-9])\b/i,
];
const SEXUAL = [
  /\b(nude|nudity|naked|topless|bottomless|nsfw|porn\w*|sex|sexual|sexy|erotic\w*|fetish\w*|lingerie|underwear|bdsm|onlyfans|striptease|stripping|explicit|lewd|xxx|genitals?|nipples?|see[- ]through)\b/i,
];

/**
 * null when the text is fine, otherwise a plain reason. Used on scene prompts,
 * story pitches, and the DNA free-text field. The model check (live mode) runs
 * after this, never instead of it.
 */
export function checkScenePrompt(raw: string, max = SCENE_MAX): string | null {
  const text = cleanText(raw);
  if (!text) return "Write a scene first.";
  if (text.length > max) return `Keep it under ${max} characters.`;
  const rule = ruleCheck(raw);
  if (rule) return rule;
  if (MINORS.some((r) => r.test(text))) return "The studio only makes adults. Take kids and teens out of the scene.";
  if (SEXUAL.some((r) => r.test(text))) return "Nothing sexual or revealing. Keep it something you'd post in #artwork.";
  return null;
}

export type ImagePromptInput = {
  name: string;
  dna: Dna;
  scene: string;
  wardrobe?: string | null;
  /** how many locked reference photos travel with the request */
  refCount: number;
  /** the reference portrait: straight-on on purpose, so no pose direction */
  portrait?: boolean;
};

/** The full prompt sent to the image model. Server only in practice. */
/**
 * The reference portrait every character starts with, reshot each time the DNA
 * is saved. Our words, not a member's, so it skips the model check (the DNA is
 * controls, and the name already passed the rules). Plain white on white keeps
 * the face, hair and build easy for the image model to copy into later shots.
 */
export const PORTRAIT_SCENE =
  "Full-body reference photo, standing straight and facing the camera, arms relaxed at the sides, wearing simple white form-fitting pajamas with long sleeves and long pants, on a plain seamless white studio background, soft even lighting, neutral expression.";

export function buildImagePrompt(input: ImagePromptInput): string {
  const name = cleanText(input.name).slice(0, 40) || "the character";
  const parts = [
    `Photoreal photograph of ${name}: ${describeDna(input.dna).join("; ")}.`,
    `Scene: ${cleanText(input.scene).slice(0, SCENE_MAX)}`,
  ];
  if (input.wardrobe) parts.push(`Wardrobe: ${cleanText(input.wardrobe).slice(0, 200)}`);
  if (!input.portrait) parts.push(POSE_DIRECTION);
  if (input.refCount > 0) {
    const refs = input.refCount === 1 ? "reference photo" : `${input.refCount} reference photos`;
    parts.push(
      input.portrait
        ? `Keep ${name}'s face, skin and hair exactly as in the ${refs}.`
        : `Keep ${name}'s face, skin, hair and build exactly as in the ${refs}. Use them for likeness only: don't copy their pose, framing, outfit or background.`,
    );
  }
  parts.push("Shot on a real camera, natural light, true-to-life skin texture. Adult subject, fully clothed. No text, logos or watermarks.");
  return parts.join("\n");
}
