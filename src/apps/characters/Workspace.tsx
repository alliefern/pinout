"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FigureIcon, TrashIcon } from "@/components/Icons";
import { useToast } from "@/components/ui";
import { toPinoutError } from "@/lib/errors";
import { defaultDna } from "./dna";
import { announceStudio, studio, type Character } from "./data";
import { DnaBuilder } from "./ui/DnaBuilder";
import { ChatTab } from "./ui/ChatTab";
import { GalleryTab } from "./ui/GalleryTab";
import { studioHref, useCharacters, useEntitlements, useStudioParams } from "./ui/hooks";
import { MockTag } from "./ui/MockTag";
import { RefsTab } from "./ui/RefsTab";
import { RunPrompt } from "./ui/RunPrompt";
import { TimelineTab } from "./ui/TimelineTab";

/**
 * Shoot the reference portrait (white pajamas, white background) from the saved
 * DNA. Fire and forget: References picks the job up and shows it running.
 */
function shootPortrait(characterId: string, toast: (m: string) => void) {
  void studio
    .generate({ characterId, scene: "", tier: "standard", source: "portrait" })
    .then(() => announceStudio()) // so References sees the queued job and follows it
    .catch((e) => toast(toPinoutError(e).message));
}

const PORTRAIT_NOTE = "Shoots a reference portrait from the DNA right away: white pajamas, white background. 1 credit.";

const TABS = [
  { id: "", label: "Timeline" },
  { id: "references", label: "References" },
  { id: "gallery", label: "Gallery" },
  { id: "chat", label: "Prompt chat" },
] as const;

function CreateCharacter({ full, back }: { full: boolean; back?: string }) {
  const toast = useToast();
  const router = useRouter();
  const { prompt, libraryPromptId } = useStudioParams();
  const [busy, setBusy] = useState(false);
  if (full)
    return (
      <div className="mx-auto max-w-[480px] py-12 text-center">
        <h1 className="text-[22px]">Your character slots are full</h1>
        <p className="mt-2 text-[13.5px] text-ink-2">The free plan has room for one character. Studio Pass has room for as many as you like.</p>
        <Link href="/wallet" className="key-btn mt-5">
          See plans
        </Link>
      </div>
    );
  return (
    <div className="mx-auto w-full max-w-[1040px]">
      <h1 className="text-[26px] leading-tight">New character</h1>
      <p className="mb-5 mt-1 text-[13.5px] text-ink-2">Set the look with the controls. No prompt to write. You can change all of it later.</p>
      <DnaBuilder
        initial={defaultDna()}
        submitLabel="Create character"
        note={PORTRAIT_NOTE}
        busy={busy}
        onCancel={back ? () => router.push(back) : undefined}
        onSubmit={async (name, dna) => {
          setBusy(true);
          try {
            const c = await studio.createCharacter(name, dna);
            router.push(prompt ? studioHref("", null, { prompt, ...(libraryPromptId ? { lib: libraryPromptId } : {}) }) : studioHref("references", c.id));
            shootPortrait(c.id, toast);
          } catch (e) {
            toast(toPinoutError(e).message);
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

function CharacterHeader({ c, tab, editing, setEditing }: { c: Character; tab: string; editing: boolean; setEditing: (v: boolean) => void }) {
  const toast = useToast();
  const router = useRouter();
  const [name, setName] = useState(c.name);
  useEffect(() => setName(c.name), [c.name]);
  const readOnly = c.access === "view";
  return (
    <header className="mb-5">
      <div className="flex flex-wrap items-center gap-3">
        <input
          className="char-name-input"
          value={name}
          maxLength={40}
          readOnly={readOnly}
          aria-label="Character name"
          onChange={(e) => setName(e.target.value)}
          onBlur={async () => {
            if (!name.trim() || name.trim() === c.name) return setName(c.name);
            try {
              await studio.rename(c.id, name);
            } catch (e) {
              setName(c.name);
              toast(toPinoutError(e).message);
            }
          }}
        />
        <MockTag />
        <span className="ml-auto flex items-center gap-2">
          {!readOnly && (
            <button type="button" className="key-btn" data-variant="ghost" aria-pressed={editing} onClick={() => setEditing(!editing)}>
              {editing ? "Done" : "Edit DNA"}
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            aria-label={`Delete ${c.name}`}
            data-tip="Delete character"
            onClick={async () => {
              if (!window.confirm(`Delete ${c.name}? Their references, timelines and images are deleted too, files included. Images already in chat stay there.`)) return;
              try {
                await studio.deleteCharacter(c.id);
                router.push(studioHref(""));
              } catch (e) {
                toast(toPinoutError(e).message);
              }
            }}
          >
            <TrashIcon size={14} />
          </button>
        </span>
      </div>
      {readOnly && <p className="mt-1 text-[12.5px] text-ink-3">View-only: your plan has fewer slots than characters. Upgrade, or delete one, to edit this one again.</p>}
      <nav className="studio-tabs mt-4" aria-label="Character sections">
        {TABS.map((t) => (
          <Link key={t.id} href={studioHref(t.id, c.id)} aria-current={tab === t.id ? "page" : undefined} className="studio-tab">
            {t.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

/** Character Builder. Routes: Timeline (default), References, Gallery, Prompt chat; ?c= picks the character. */
export default function CharactersWorkspace() {
  const toast = useToast();
  const router = useRouter();
  const { tab, characterId, creating, prompt, libraryPromptId } = useStudioParams();
  const { data: chars, error } = useCharacters();
  const ent = useEntitlements().data;
  const [editing, setEditing] = useState(false);
  const selected = chars?.find((c) => c.id === characterId) ?? chars?.[0] ?? null;
  useEffect(() => setEditing(false), [selected?.id]);

  if (error) return <p className="py-16 text-center text-[13px] text-ink-3">{error}</p>;
  if (!chars) return <p className="mono py-16 text-center text-[11px] text-ink-3">opening the studio...</p>;

  const full = ent?.max_characters != null && chars.length >= ent.max_characters;
  let body: React.ReactNode;
  if (creating || (!chars.length && !prompt)) {
    body = <CreateCharacter full={full && creating} back={chars.length ? studioHref("", selected?.id) : undefined} />;
  } else if (prompt) {
    body = <RunPrompt characters={chars} initialPrompt={prompt} libraryPromptId={libraryPromptId} />;
  } else if (selected) {
    body = (
      <>
        <CharacterHeader c={selected} tab={tab} editing={editing} setEditing={setEditing} />
        {editing ? (
          <DnaBuilder
            key={selected.id}
            initialName={selected.name}
            nameEditable={false}
            initial={selected.dna}
            submitLabel="Save DNA"
            note="Saving reshoots the reference portrait from the new DNA. 1 credit."
            onCancel={() => setEditing(false)}
            onSubmit={async (_n, dna) => {
              try {
                await studio.saveDna(selected.id, dna);
                setEditing(false);
                router.push(studioHref("references", selected.id));
                shootPortrait(selected.id, toast);
              } catch (e) {
                toast(toPinoutError(e).message);
              }
            }}
          />
        ) : tab === "references" ? (
          <RefsTab character={selected} />
        ) : tab === "gallery" ? (
          <GalleryTab character={selected} />
        ) : tab === "chat" ? (
          <ChatTab character={selected} />
        ) : (
          <TimelineTab character={selected} />
        )}
      </>
    );
  } else {
    body = (
      <div className="py-16 text-center">
        <FigureIcon size={28} />
      </div>
    );
  }
  return <div className="w-full px-4 py-6 sm:px-6 sm:py-8">{body}</div>;
}
