/**
 * The canned timeline mock mode returns: one six-step arc, filled with words from
 * the pitch so it reads like it listened. Pure, so demo mode runs it in the browser.
 */
import { cleanText } from "./dna";
import type { StoryNode } from "./story";

const STOP = new Set(
  "a an and are as at be but by for from has have her his how i in into is it its map me my of on or our out over she so that the their them then they this to up was we what when who will with you your first last next out about after before during plan story arc starting start begins beginning going getting trying".split(
    " ",
  ),
);

/** Words from the pitch worth reusing, in order, no repeats. */
export function pitchWords(pitch: string): string[] {
  const seen = new Set<string>();
  return cleanText(pitch)
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOP.has(w) && !seen.has(w) && seen.add(w));
}

const ARC: { title: string; beat: string; wardrobe: string; shots: string[] }[] = [
  { title: "Day One", beat: "{name} shows up for the start of {topic}, nervous and trying not to look it.", wardrobe: "Their best first-impression outfit, a little too new.", shots: ["Wide shot arriving at the entrance with a bag over one shoulder, morning light.", "Close-up checking a phone for directions, crowd blurred behind.", "Medium shot pausing at a doorway, taking a breath."] },
  { title: "Finding the Rhythm", beat: "The routine of {topic} starts to click, one small win at a time.", wardrobe: "Comfortable everyday layers.", shots: ["Over-the-shoulder shot at a cluttered desk, warm lamp light.", "Candid laugh with someone just out of frame, golden hour.", "Top-down shot of hands at work on {thing}."] },
  { title: "The Setback", beat: "Something about {thing} goes wrong and {name} has to decide whether to push on.", wardrobe: "Rumpled version of yesterday's clothes.", shots: ["Low-light shot sitting alone on steps, city lights behind.", "Tight close-up, eyes down, rain on the window.", "Wide empty room, {name} small in the frame."] },
  { title: "Late Night", beat: "{name} puts in the hours nobody sees, working on {thing}.", wardrobe: "Hoodie and sweatpants, sleeves pushed up.", shots: ["Single desk lamp in a dark room, focused profile.", "Coffee cup and notes in the foreground, {name} soft-focus behind.", "Clock on the wall reading 2 a.m., {name} still going."] },
  { title: "The Big Moment", beat: "Everything about {topic} comes down to this.", wardrobe: "The outfit they planned weeks ago.", shots: ["Backstage-style shot, waiting in the wings, dramatic side light.", "Medium shot mid-action, sharp focus, background crowd blurred.", "Wide shot of the room from behind {name}, every face turned their way."] },
  { title: "Looking Back", beat: "{name} takes stock of how far {topic} has brought them.", wardrobe: "Relaxed and finally comfortable.", shots: ["Walking away down a path at sunset, shot from behind.", "Quiet portrait by a window, soft smile.", "Group photo energy: {name} in the middle, friends half out of frame."] },
];

/** A raw reply in the shape STORY_SCHEMA asks for. Validated by parseStoryPlan like a real one. */
export function mockStoryReply({ name, pitch, maxNodes }: { name: string; pitch: string; maxNodes: number }) {
  const nameWords = new Set(pitchWords(name));
  const words = pitchWords(pitch).filter((w) => !nameWords.has(w));
  const topic = words.slice(0, 3).join(" ") || "something new";
  const thing = words[1] ?? words[0] ?? "the work";
  const who = cleanText(name).slice(0, 40) || "They";
  const fill = (s: string) => s.replaceAll("{name}", who).replaceAll("{topic}", topic).replaceAll("{thing}", thing);
  const nodes: StoryNode[] = ARC.slice(0, Math.max(3, Math.min(maxNodes, ARC.length))).map((n) => ({
    title: n.title,
    beat: fill(n.beat),
    wardrobe: n.wardrobe,
    prompts: n.shots.map(fill),
  }));
  return { title: words.length ? `${who}: ${words.slice(0, 2).join(" ")}` : `${who}'s story`, nodes };
}
