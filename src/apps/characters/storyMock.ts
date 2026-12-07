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
  { title: "Day One", beat: "{name} shows up for the start of {topic}, nervous and trying not to look it.", wardrobe: "Their best first-impression outfit, a little too new.", shots: ["Crouched on the front steps rummaging through a bag, one strap sliding off a shoulder, shot from above, morning light.", "Leaning sideways against a lamppost squinting at a phone map, shot low from across the street, crowd blurred.", "Back flat against a corridor wall beside a door, eyes shut, exhaling, side angle."] },
  { title: "Finding the Rhythm", beat: "The routine of {topic} starts to click, one small win at a time.", wardrobe: "Comfortable everyday layers.", shots: ["Sitting cross-legged on top of a cluttered desk, sorting papers in their lap, over-the-shoulder, warm lamp light.", "Mid-laugh, doubled forward with a hand on a friend's arm, friend half out of frame, golden hour.", "Top-down shot, lying on the floor surrounded by {thing}, one arm flung over their head."] },
  { title: "The Setback", beat: "Something about {thing} goes wrong and {name} has to decide whether to push on.", wardrobe: "Rumpled version of yesterday's clothes.", shots: ["Hunched on a curb with knees pulled to chest, chin on forearms, shot from behind, city lights ahead.", "Seen through a rain-streaked window, forehead resting on the glass, eyes down.", "Lying flat on the floor of a wide empty room staring at the ceiling, shot from directly above, {name} small in the frame."] },
  { title: "Late Night", beat: "{name} puts in the hours nobody sees, working on {thing}.", wardrobe: "Hoodie and sweatpants, sleeves pushed up.", shots: ["Kneeling on a desk chair, leaning over a desk lamp's pool of light, profile, dark room.", "Coffee cup and notes in the foreground, {name} soft-focus behind, stretching both arms overhead mid-yawn.", "Wall clock reading 2 a.m., {name} sprawled sideways in an armchair with a laptop balanced on one knee, high angle."] },
  { title: "The Big Moment", beat: "Everything about {topic} comes down to this.", wardrobe: "The outfit they planned weeks ago.", shots: ["Bouncing on their toes in the wings, shaking out both hands, dramatic side light.", "Caught mid-gesture, one arm thrown wide, weight on the back foot, low angle, crowd blurred behind.", "Wide shot from behind {name}, every face in the room turned their way."] },
  { title: "Looking Back", beat: "{name} takes stock of how far {topic} has brought them.", wardrobe: "Relaxed and finally comfortable.", shots: ["Spinning on a path at sunset with arms out, slight motion blur, shot low and wide from behind.", "Curled sideways on a window seat, knees up, smiling at something outside, shot from the room.", "Piled onto a couch with friends half out of frame, {name} lying across their laps mid-laugh, high angle."] },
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
