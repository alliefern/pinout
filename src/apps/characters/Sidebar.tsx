"use client";

import Link from "next/link";
import { LockIcon, PlusIcon } from "@/components/Icons";
import { studioHref, useCharacters, useEntitlements, useStudioParams } from "./ui/hooks";

/** Character Builder's sidebar: + New Character and the roster. */
export default function CharactersSidebar() {
  const { data: chars } = useCharacters();
  const ent = useEntitlements().data;
  const { characterId, tab } = useStudioParams();
  const current = characterId ?? chars?.[0]?.id ?? null;
  const max = ent?.max_characters ?? null;
  const count = chars?.length ?? 0;
  const full = max !== null && count >= max;
  return (
    <div className="flex h-full flex-col gap-4 p-3">
      <Link href={studioHref("", null, { new: "1" })} className="new-char-btn" aria-disabled={full || undefined} title={full ? "Your plan's character slots are full" : undefined}>
        <PlusIcon size={14} />
        New Character
      </Link>
      <section>
        <div className="micro mb-1.5 px-2">
          Your characters · {count}
          {max !== null && ` of ${max}`}
        </div>
        {chars && !chars.length && <p className="px-2 text-[12.5px] text-ink-3">Nobody here yet. Your first character gets a slot on the house.</p>}
        <ul className="space-y-0.5">
          {(chars ?? []).map((c) => (
            <li key={c.id}>
              <Link href={studioHref(tab, c.id)} className="roster-row" aria-current={c.id === current ? "page" : undefined}>
                {c.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.cover} alt="" className="roster-thumb" />
                ) : (
                  <span className="roster-thumb roster-initial">{c.name.slice(0, 1).toUpperCase()}</span>
                )}
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                {c.access === "view" && <LockIcon size={12} aria-label="View-only" />}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
