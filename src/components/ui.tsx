"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { CloseIcon, DownloadIcon } from "./Icons";
import type { Profile } from "@/lib/types";
import { FRAME_IDS, isFounder } from "@/lib/constants";

/* ---------------------------------------------------------------------------
   FlipButton: default label slides up and out, micro-copy slides up from below.
   `flipped` forces the second face (used for click-confirm states like Copied!).
   `hover={false}` disables the hover flip so the second face only shows on demand.
   ------------------------------------------------------------------------- */
export function FlipButton({
  label,
  hoverLabel,
  variant = "primary",
  size = "md",
  flipped,
  hover = true,
  className = "",
  icon,
  ...rest
}: {
  label: ReactNode;
  hoverLabel: ReactNode;
  variant?: "primary" | "ghost";
  size?: "sm" | "md" | "lg";
  flipped?: boolean;
  hover?: boolean;
  icon?: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      data-flipped={flipped ? "true" : undefined}
      data-hover={hover ? undefined : "false"}
      className={`flip flip-${variant} ${size !== "md" ? `flip-${size}` : ""} ${className}`}
    >
      <span className="flip-track">
        <span>
          {icon}
          {label}
        </span>
        <span aria-hidden="true">{hoverLabel}</span>
      </span>
    </button>
  );
}

export function Flag({ code, size = 14 }: { code: string | null | undefined; size?: number }) {
  if (!code) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/flags/${code}.svg`}
      alt={code}
      title={code}
      width={Math.round(size * 1.5)}
      height={size}
      className="inline-block flex-none rounded-[2px]"
      style={{ width: size * 1.5, height: size, boxShadow: "0 0 0 1px var(--line)" }}
      loading="lazy"
    />
  );
}

type AvatarProfile = Pick<Profile, "handle" | "avatar_url" | "pin"> & Partial<Pick<Profile, "avatar_frame">>;

function AvatarCore({ profile, size }: { profile: AvatarProfile | null | undefined; size: number }) {
  const initial = (profile?.handle || "?").slice(0, 1).toUpperCase();
  if (profile?.avatar_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={profile.avatar_url}
        alt=""
        width={size}
        height={size}
        className="flex-none rounded-full object-cover"
        style={{ width: size, height: size, boxShadow: "0 0 0 1px var(--line)" }}
        referrerPolicy="no-referrer"
      />
    );
  }
  // pad-style fallback avatar: a solder pad with the initial
  return (
    <span
      className="mono flex flex-none items-center justify-center rounded-full font-semibold"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: "var(--ink)",
        color: "var(--bg)",
        boxShadow: `inset 0 0 0 ${Math.max(2, size * 0.09)}px var(--ink), inset 0 0 0 ${Math.max(3, size * 0.14)}px var(--ink-3)`,
      }}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}

/**
 * Avatar with the owner's frame (if any). Frames are CSS rings drawn inside
 * `size`, so layout never shifts. `animate` lets animated frames move; keep it
 * for profile pages and hover cards, not the busy feed.
 */
export function Avatar({
  profile,
  size = 28,
  animate = false,
}: {
  profile: AvatarProfile | null | undefined;
  size?: number;
  animate?: boolean;
}) {
  const raw = profile?.avatar_frame;
  // frames retired in older builds (solder, gold, trans) just fall back to none
  const frame = raw && raw !== "none" && FRAME_IDS.has(raw) ? raw : null;
  // founders (first 50 pins) always wear the crown, whatever frame they pick
  const crown = isFounder(profile?.pin);
  const cw = Math.max(9, Math.round(size * 0.42));
  const gap = `${Math.max(2, Math.round(size * 0.07))}px`;
  if (!frame) {
    if (!crown) return <AvatarCore profile={profile} size={size} />;
    return (
      <span className="av-crowned" style={{ width: size, height: size, ["--crown-gap" as string]: gap }}>
        <AvatarCore profile={profile} size={size} />
        <Crown width={cw} />
      </span>
    );
  }
  const fw = Math.max(2, Math.round(size * (frame === "lace" ? 0.12 : 0.08)));
  return (
    <span
      className="av-frame"
      data-frame={frame}
      data-animate={animate ? "true" : undefined}
      style={{ width: size, height: size, padding: fw, ["--fw" as string]: `${fw}px`, ["--crown-gap" as string]: gap }}
    >
      <AvatarCore profile={profile} size={size - fw * 2} />
      {crown && <Crown width={cw} />}
    </span>
  );
}

/** Small line-art crown that floats just above founding avatars and keeps redrawing. */
export function Crown({ width }: { width: number }) {
  return (
    <svg
      className="av-crown"
      width={width}
      height={Math.round(width * 0.62)}
      viewBox="0 0 26 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={width < 16 ? 2.2 : 1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path pathLength={1} d="M3.5 13.5 2 4.5l6 4.5L13 2l5 7 6-4.5-1.5 9z" />
      <path pathLength={1} d="M4 15h18" />
    </svg>
  );
}

export function Modal({
  open,
  onClose,
  children,
  width,
  label,
}: {
  open: boolean;
  onClose?: () => void;
  children: ReactNode;
  width?: number;
  label?: string;
}) {
  useEffect(() => {
    if (!open || !onClose) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);
  if (!open || typeof document === "undefined") return null;
  // portal to <body> so a modal opened from a drawer or scroll area always sits on top
  return createPortal(
    <>
      <div className="scrim" onClick={onClose} />
      <div className="modal" role="dialog" aria-modal="true" aria-label={label} style={width ? { width: `min(${width}px, calc(100vw - 24px))` } : undefined}>
        {onClose && (
          <button className="icon-btn absolute right-3 top-3" onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        )}
        {children}
      </div>
    </>,
    document.body,
  );
}

/** Full-screen image viewer: click outside, press Escape or hit X to close. */
export function Lightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={alt || "Image"} onClick={onClose}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="lightbox-img" onClick={(e) => e.stopPropagation()} />
      <div className="lightbox-bar" onClick={(e) => e.stopPropagation()}>
        {alt && <span className="lightbox-name">{alt}</span>}
        <a href={src} target="_blank" rel="noopener noreferrer" download={alt || undefined} className="lightbox-btn" aria-label="Download">
          <DownloadIcon size={16} />
        </a>
        <button type="button" className="lightbox-btn" onClick={onClose} aria-label="Close">
          <CloseIcon size={16} />
        </button>
      </div>
    </div>,
    document.body,
  );
}

/* Toasts */
const ToastCtx = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const show = useCallback((m: string) => {
    setMsg(m);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), 3200);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </ToastCtx.Provider>
  );
}

/* Physical toggle */
export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)} />
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex rounded-md border p-0.5" style={{ borderColor: "var(--line)", background: "var(--surface-2)" }}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className="mono whitespace-nowrap rounded-[5px] px-2 py-0.5 text-[10.5px] tracking-wider transition-colors"
          style={
            value === o.id
              ? { background: "var(--surface)", color: "var(--ink)", boxShadow: "var(--shadow)" }
              : { color: "var(--ink-3)" }
          }
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
