"use client";

import { useState } from "react";
import { DownloadIcon, TrashIcon } from "../Icons";
import { Lightbox } from "../ui";

/** One finished image: open it big, download the original, drop it to chat, delete it. */
export function ResultCard({
  src,
  alt,
  filename,
  onDrop,
  onDelete,
  footer,
}: {
  src: string;
  alt: string;
  filename: string;
  onDrop?: () => void;
  onDelete?: () => void;
  footer?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <figure className="result-card">
      <button type="button" className="block w-full" onClick={() => setOpen(true)} aria-label={`Open ${alt}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="aspect-square w-full object-cover" loading="lazy" />
      </button>
      <figcaption className="flex items-center gap-1 border-t px-2 py-1.5" style={{ borderColor: "var(--line)" }}>
        {footer && <span className="min-w-0 flex-1 truncate text-[11.5px] text-ink-3">{footer}</span>}
        <span className="ml-auto flex items-center gap-1">
          <a className="icon-btn" href={src} download={filename} aria-label="Download" data-tip="Download">
            <DownloadIcon size={14} />
          </a>
          {onDrop && (
            <button type="button" className="mono rounded-md border px-2 text-[10px] leading-[24px]" style={{ borderColor: "var(--line-strong)" }} onClick={onDrop}>
              Drop to chat
            </button>
          )}
          {onDelete && (
            <button type="button" className="icon-btn" onClick={onDelete} aria-label="Delete" data-tip="Delete">
              <TrashIcon size={14} />
            </button>
          )}
        </span>
      </figcaption>
      {open && <Lightbox src={src} alt={alt} onClose={() => setOpen(false)} />}
    </figure>
  );
}
