"use client";

import { PlusIcon } from "@/components/Icons";

/** Character Builder's contextual sidebar. Phase 1: the empty roster. */
export default function CharactersSidebar() {
  return (
    <div className="flex h-full flex-col gap-4 p-3">
      <button type="button" className="new-char-btn" disabled aria-disabled="true" title="Opens when the studio ships">
        <PlusIcon size={14} />
        New Character
      </button>
      <section>
        <div className="micro mb-1.5 px-2">Your characters · 0</div>
        <p className="px-2 text-[12.5px] text-ink-3">Nobody here yet. Your first character gets a slot on the house.</p>
      </section>
    </div>
  );
}
