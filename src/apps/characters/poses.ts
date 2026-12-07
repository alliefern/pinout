/**
 * Poses. Image models default to the stock-photo pose: standing, square to the
 * lens, staring into it, or walking straight at it. Nobody wants a gallery of
 * that, so the pose rules live here, once, and go three places:
 *   1. POSE_RULES, in the instructions for every AI that writes photo prompts
 *      (the storyline and the prompt chat);
 *   2. POSE_DIRECTION, appended to every scene shot sent to the image model, so
 *      a prompt someone typed themselves still gets it;
 *   3. POSES, a pool of specific poses for the canned (mock) prompts and the
 *      "Add a milestone" starter prompts.
 * The reference portrait is the one exception: it stays straight-on on purpose,
 * because it's a likeness sheet, not a photo anyone frames.
 */

/** For the prompt writers' system prompts. */
export const POSE_RULES = `- Every photo prompt names one specific, unusual pose: what the whole body is doing mid-moment (weight on one hip, kneeling to tie a lace, perched sideways on a railing, twisting to look back, mid-stretch, leaning into the wind, lying on the grass propped on an elbow). Pair it with a camera angle that isn't eye level and head-on (low angle, high angle, over the shoulder, through a doorway or window, from behind, from the side, a reflection).
- Never write a stock pose: standing still facing the camera, posing for the photo, walking straight toward the camera, smiling at the lens, arms at the sides, hands on hips, or a plain head-and-shoulders portrait.
- Eye contact with the camera is rare. Most shots catch them looking at something in the scene, or caught off guard.
- No two prompts in the same reply share a pose or an angle.`;

/** Appended to every scene shot sent to the image model. */
export const POSE_DIRECTION =
  "Pose: candid and mid-action, caught in a natural, specific, asymmetrical body position, as if the photographer wasn't noticed. Not standing still square to the camera, not walking straight toward the camera, not posing or smiling for the lens, no stiff arms at the sides. Looking at something in the scene rather than into the lens, unless the scene says otherwise. If the scene describes a pose, use that pose exactly.";

/**
 * A pool of specific poses (body + angle). Mock prompts and the starter prompts
 * pick from it so even the free canned output shows the house style.
 */
export const POSES = [
  "perched sideways on a windowsill with one knee pulled up, shot from across the room",
  "crouched low to tie a bootlace, looking up at something off frame, low angle",
  "twisting at the waist to glance back over one shoulder, shot from behind",
  "lying on their stomach on the floor, chin propped on both hands, shot from floor level",
  "leaning far back against a wall with one foot flat on it, head tipped up, side angle",
  "mid-laugh, doubled forward with a hand on a friend's arm, friend half out of frame",
  "sitting on a staircase with elbows on knees, seen from a few steps above",
  "reaching up on tiptoe for a high shelf, back arched, shot from the side",
  "mid-stride stepping off a curb, caught in profile, coat swinging",
  "curled sideways in an armchair, legs over the armrest, reading, high angle",
  "seen through a rain-streaked window, forehead almost touching the glass",
  "spinning with arms out, slight motion blur, shot from low and wide",
] as const;

/** A pose from the pool, picked by a stable seed so the same input gives the same pose. */
export function pickPose(seed: number): string {
  const i = Math.abs(Math.trunc(seed)) % POSES.length;
  return POSES[i];
}
