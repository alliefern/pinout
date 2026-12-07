"use client";

import type { ReactNode } from "react";
import type { Prefix, Wrap } from "@/lib/format";

/* ---------------------------------------------------------------------------
   The formatting strip that slides in along the top of the message box.
   Buttons never take focus away from the textarea (mousedown is cancelled),
   so the selection survives the click and the edit lands where you were.
   ------------------------------------------------------------------------- */

export type FormatAction = Wrap | Prefix | "link";

const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

const BUTTONS: { action: FormatAction; label: string; keys?: string; icon: ReactNode; gapBefore?: boolean }[] = [
  {
    action: "bold",
    label: "Bold",
    keys: `${MOD}B`,
    icon: (
      <Glyph>
        <path d="M4.75 2.75h4a2.6 2.6 0 0 1 0 5.2h-4zM4.75 7.95h4.75a2.65 2.65 0 0 1 0 5.3H4.75z" strokeWidth={1.9} />
      </Glyph>
    ),
  },
  {
    action: "italic",
    label: "Italic",
    keys: `${MOD}I`,
    icon: (
      <Glyph>
        <path d="M7 2.75h5M4 13.25h5M10 2.75l-4 10.5" />
      </Glyph>
    ),
  },
  {
    action: "strike",
    label: "Strikethrough",
    icon: (
      <Glyph>
        <path d="M2.5 8h11M11 4.25c-.4-1-1.5-1.5-3-1.5-1.9 0-3 .9-3 2.2 0 .7.3 1.2.9 1.6M5 11.5c.4 1.1 1.6 1.75 3.1 1.75 1.95 0 3.15-.95 3.15-2.3 0-.45-.1-.85-.35-1.2" />
      </Glyph>
    ),
  },
  {
    action: "link",
    label: "Link",
    keys: `${MOD}K`,
    icon: (
      <Glyph>
        <path d="M6.75 9.25a2.75 2.75 0 0 0 3.9 0l2-2a2.75 2.75 0 0 0-3.9-3.9l-.6.6" />
        <path d="M9.25 6.75a2.75 2.75 0 0 0-3.9 0l-2 2a2.75 2.75 0 0 0 3.9 3.9l.6-.6" />
      </Glyph>
    ),
  },
  {
    action: "bullet",
    label: "Bulleted list",
    gapBefore: true,
    icon: (
      <Glyph>
        <path d="M6.5 4h7M6.5 8h7M6.5 12h7" />
        <circle cx="3" cy="4" r=".6" fill="currentColor" />
        <circle cx="3" cy="8" r=".6" fill="currentColor" />
        <circle cx="3" cy="12" r=".6" fill="currentColor" />
      </Glyph>
    ),
  },
  {
    action: "number",
    label: "Numbered list",
    icon: (
      <Glyph>
        <path d="M6.75 4h6.75M6.75 8h6.75M6.75 12h6.75" />
        <path d="M2.4 2.9 3.4 2.4v3.1M2.3 9.1c.15-.5.55-.8 1.05-.8.55 0 .95.35.95.85 0 .9-2 1.3-2 2.35h2" strokeWidth={1.1} />
      </Glyph>
    ),
  },
  {
    action: "quote",
    label: "Quote",
    icon: (
      <Glyph>
        <path d="M3 3.25v9.5M6.5 5h6.5M6.5 8h6.5M6.5 11h4" />
      </Glyph>
    ),
  },
  {
    action: "code",
    label: "Inline code",
    icon: (
      <Glyph>
        <path d="M5.5 4.5 2.25 8l3.25 3.5M10.5 4.5 13.75 8l-3.25 3.5" />
      </Glyph>
    ),
  },
];

export function FormatBar({ onAction, disabled }: { onAction: (a: FormatAction) => void; disabled?: boolean }) {
  return (
    <div className="format-bar" role="toolbar" aria-label="Formatting">
      {BUTTONS.map((b) => (
        <span key={b.action} className="contents">
          {b.gapBefore && <span className="format-sep" aria-hidden="true" />}
          <button
            type="button"
            className="format-btn"
            disabled={disabled}
            aria-label={b.label}
            title={b.keys ? `${b.label} (${b.keys})` : b.label}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onAction(b.action)}
          >
            {b.icon}
          </button>
        </span>
      ))}
      <span className="format-tip mono" aria-hidden="true">
        Shift+Enter keeps a list going
      </span>
    </div>
  );
}

/** The little "Aa" switch next to Attach. */
export function FormatToggle({ open, onToggle, disabled }: { open: boolean; onToggle: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      className="icon-btn format-toggle h-[34px] w-[34px]"
      aria-pressed={open}
      aria-label={open ? "Hide formatting" : "Show formatting"}
      title="Formatting: bold, italics, lists, links"
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onToggle}
    >
      <span className="text-[13px] font-semibold leading-none tracking-tight">Aa</span>
    </button>
  );
}
