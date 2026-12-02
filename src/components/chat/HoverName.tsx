"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ProfileCard } from "../ProfileCard";
import { presenceInfo, useBoard } from "./BoardContext";

/**
 * Wraps a username (or avatar). Hovering only lights it up; a click opens the
 * themed profile card next to it, and it stays open until you click away.
 */
export function HoverName({ userId, children, className }: { userId: string; children: ReactNode; className?: string }) {
  const board = useBoard();
  const profile = board.profiles.get(userId);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);

  const place = useCallback(() => {
    const r = trigger.current?.getBoundingClientRect();
    if (!r) return;
    const w = 284;
    const h = card.current?.offsetHeight ?? 240;
    let x = r.left;
    let y = r.bottom + 6;
    if (x + w > window.innerWidth - 8) x = window.innerWidth - w - 8;
    if (y + h > window.innerHeight - 8) y = Math.max(8, r.top - h - 6);
    setPos({ x: Math.max(8, x), y });
  }, []);

  const toggle = () => {
    if (open) return setOpen(false);
    place();
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!card.current?.contains(e.target as Node) && !trigger.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onScroll = () => setOpen(false);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  if (!profile) return <span className={className}>{children}</span>;

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`name-hit text-left ${className ?? ""}`}
        data-open={open ? "true" : undefined}
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        {children}
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={card}
            style={{ position: "fixed", left: pos.x, top: pos.y, zIndex: 70, animation: "fade-in .12s ease" }}
          >
            <ProfileCard profile={profile} presence={presenceInfo(board, userId)} />
          </div>,
          document.body,
        )}
    </>
  );
}
