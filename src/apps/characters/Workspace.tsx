"use client";

import { FigureIcon } from "@/components/Icons";

/** Placeholder until the studio lands, so /apps/characters has somewhere to be. */
export default function CharactersWorkspace() {
  return (
    <div className="mx-auto max-w-[520px] px-6 py-16 text-center">
      <div className="soon-plate mx-auto mb-5">
        <FigureIcon size={28} />
      </div>
      <p className="micro">Character Builder</p>
      <h1 className="mt-1 text-[24px]">Build someone once. Shoot their whole story.</h1>
      <p className="mt-3 text-[14px] text-ink-2">
        Looks, skin, hair and the little details, set with switches and sliders instead of a blank prompt box. Then a rough story arc becomes a
        timeline of scenes, each with photo prompts ready to shoot.
      </p>
      <p className="mono mt-6 text-[11px] text-ink-3">The bench is set up. The studio is still being soldered.</p>
    </div>
  );
}
