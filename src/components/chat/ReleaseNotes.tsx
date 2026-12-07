"use client";

import { useEffect, useState } from "react";
import { LATEST_RELEASE, RELEASES } from "@/lib/releases";
import { Modal } from "../ui";
import { BulbIcon } from "../Icons";

const SEEN_KEY = "goneshipping-release-seen";

function fmt(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

/** Header lightbulb that opens the release notes, with a dot when there's something you haven't read. */
export function ReleaseNotesButton() {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(false);
  useEffect(() => {
    try {
      setUnread(localStorage.getItem(SEEN_KEY) !== LATEST_RELEASE);
    } catch {}
  }, []);
  const show = () => {
    setOpen(true);
    setUnread(false);
    try {
      localStorage.setItem(SEEN_KEY, LATEST_RELEASE);
    } catch {}
  };
  return (
    <>
      <button
        type="button"
        className="icon-btn relative"
        onClick={show}
        aria-haspopup="dialog"
        aria-label={unread ? `Release notes, new update from ${fmt(RELEASES[0].date)}` : "Release notes"}
        data-tip="Release notes"
      >
        <BulbIcon size={16} />
        {unread && <span className="release-dot absolute right-[3px] top-[3px]" aria-hidden="true" />}
      </button>
      {open && <ReleaseNotesModal onClose={() => setOpen(false)} />}
    </>
  );
}

export function ReleaseNotesModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal open onClose={onClose} width={520} label="Release notes">
      <div className="max-h-[80dvh] overflow-y-auto p-6">
        <h2 className="orient-title">Release notes</h2>
        <p className="mt-1 text-[13px] text-ink-3">What changed, and what it means for your data.</p>
        <ol className="mt-5 space-y-6">
          {RELEASES.map((r) => (
            <li key={r.id}>
              <time className="mono text-[10.5px] text-ink-3" dateTime={r.date}>
                {fmt(r.date)}
              </time>
              <h3 className="mt-0.5 text-[15px]">{r.title}</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[13.5px] leading-snug text-ink-2">
                {r.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
              <p className="release-data">
                <span className="mono">YOUR DATA</span> {r.data}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </Modal>
  );
}
