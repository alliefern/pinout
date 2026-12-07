import type { SVGProps } from "react";

// Hand-drawn 16px icons, 1.5px strokes, square-ish terminals to match the PCB look.
type P = SVGProps<SVGSVGElement> & { size?: number };

function Base({ size = 16, children, ...rest }: P) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

/* Hardware stamps */
export const BoltIcon = (p: P) => (
  <Base {...p}>
    <path d="M9 1.75 3.75 9h4l-1 5.25L12.25 7h-4l.75-5.25Z" />
  </Base>
);
export const BugIcon = (p: P) => (
  <Base {...p}>
    <rect x="5" y="5.5" width="6" height="8" rx="3" />
    <path d="M6.25 5.5a1.75 1.75 0 0 1 3.5 0M8 8v5.5M5 8.5H2.5M11 8.5h2.5M5 11.5l-2 1M11 11.5l2 1M5.25 6.5 3.5 5M10.75 6.5 12.5 5" />
  </Base>
);
export const BulbIcon = (p: P) => (
  <Base {...p}>
    <path d="M5.75 11.25h4.5M6.25 13.75h3.5M8 1.75a4.25 4.25 0 0 0-2.5 7.7c.5.4.75.9.75 1.55v.25h3.5V11c0-.65.25-1.15.75-1.55A4.25 4.25 0 0 0 8 1.75Z" />
  </Base>
);
export const FireIcon = (p: P) => (
  <Base {...p}>
    <path d="M8 14.25c2.6 0 4.5-1.8 4.5-4.4 0-2.9-2.4-4.3-3.1-7.1-1.5 1.1-2.2 2.7-2.1 4.3-.8-.4-1.3-1.2-1.4-2.1-1.4 1.2-2.4 2.9-2.4 4.9 0 2.6 1.9 4.4 4.5 4.4Z" />
    <path d="M8 14.25c-1.1 0-1.9-.8-1.9-1.9 0-1.1.9-1.7 1.4-2.8.9.6 2.4 1.5 2.4 2.8 0 1.1-.8 1.9-1.9 1.9Z" />
  </Base>
);
export const CheckIcon = (p: P) => (
  <Base {...p}>
    <rect x="1.75" y="1.75" width="12.5" height="12.5" rx="2.5" />
    <path d="m4.75 8.25 2.25 2.25 4.25-4.75" />
  </Base>
);

/* UI */
export const ReplyIcon = (p: P) => (
  <Base {...p}>
    <path d="M6 4.5 2.75 7.75 6 11" />
    <path d="M2.75 7.75H10a3.25 3.25 0 0 1 3.25 3.25v1.25" />
  </Base>
);
export const StampIcon = (p: P) => (
  <Base {...p}>
    <path d="M5.5 9.5h5l1.5 2.25H4L5.5 9.5ZM6.25 9.5 6 6.25a2 2 0 1 1 4 0L9.75 9.5M3.5 14.25h9" />
  </Base>
);
export const TrashIcon = (p: P) => (
  <Base {...p}>
    <path d="M2.75 4.25h10.5M6.25 4.25V2.75h3.5v1.5M4.25 4.25l.6 9h6.3l.6-9" />
  </Base>
);
export const BanIcon = (p: P) => (
  <Base {...p}>
    <circle cx="8" cy="8" r="5.75" />
    <path d="m3.9 3.9 8.2 8.2" />
  </Base>
);
export const PaperclipIcon = (p: P) => (
  <Base {...p}>
    <path d="m13 7.25-5.4 5.4a3.25 3.25 0 0 1-4.6-4.6l5.6-5.6a2.1 2.1 0 0 1 3 3l-5.5 5.5a1 1 0 0 1-1.4-1.4l5-5" />
  </Base>
);
export const SoundOnIcon = (p: P) => (
  <Base {...p}>
    <path d="M2.25 6h2.5l3.5-3v10l-3.5-3h-2.5V6ZM10.75 5.5a3.5 3.5 0 0 1 0 5M12.75 3.75a6 6 0 0 1 0 8.5" />
  </Base>
);
export const SoundOffIcon = (p: P) => (
  <Base {...p}>
    <path d="M2.25 6h2.5l3.5-3v10l-3.5-3h-2.5V6ZM10.5 6l3.5 4M14 6l-3.5 4" />
  </Base>
);
export const MenuIcon = (p: P) => (
  <Base {...p}>
    <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />
  </Base>
);
export const UsersIcon = (p: P) => (
  <Base {...p}>
    <circle cx="6" cy="5.5" r="2.5" />
    <path d="M1.75 13.25c.4-2.3 2.1-3.75 4.25-3.75s3.85 1.45 4.25 3.75M10.5 3.25a2.5 2.5 0 0 1 0 4.75M12 9.75c1.2.5 2 1.75 2.25 3.5" />
  </Base>
);
export const CloseIcon = (p: P) => (
  <Base {...p}>
    <path d="m4 4 8 8M12 4l-8 8" />
  </Base>
);
export const DownloadIcon = (p: P) => (
  <Base {...p}>
    <path d="M8 2.25v8M4.75 7 8 10.25 11.25 7M2.75 13.75h10.5" />
  </Base>
);
export const CopyIcon = (p: P) => (
  <Base {...p}>
    <rect x="5.25" y="5.25" width="8.5" height="8.5" rx="1.5" />
    <path d="M10.75 5.25V3.75a1.5 1.5 0 0 0-1.5-1.5h-5.5a1.5 1.5 0 0 0-1.5 1.5v5.5a1.5 1.5 0 0 0 1.5 1.5h1.5" />
  </Base>
);
// classic settings cog (drawn on a 24px grid, rendered at 16px)
export const GearIcon = ({ size = 16, ...rest }: P) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...rest}
  >
    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
export const ArrowRightIcon = (p: P) => (
  <Base {...p}>
    <path d="M2.75 8h10.5M9.25 4l4 4-4 4" />
  </Base>
);
export const LinkIcon = (p: P) => (
  <Base {...p}>
    <path d="M6.75 9.25a2.75 2.75 0 0 0 3.9 0l2.1-2.1a2.75 2.75 0 0 0-3.9-3.9l-.6.6M9.25 6.75a2.75 2.75 0 0 0-3.9 0l-2.1 2.1a2.75 2.75 0 0 0 3.9 3.9l.6-.6" />
  </Base>
);
export const FileIcon = (p: P) => (
  <Base {...p}>
    <path d="M9.25 1.75H4.25a1.5 1.5 0 0 0-1.5 1.5v9.5a1.5 1.5 0 0 0 1.5 1.5h7.5a1.5 1.5 0 0 0 1.5-1.5V5.75l-4-4Z" />
    <path d="M9.25 1.75v4h4" />
  </Base>
);

/* Socials: simplified monochrome marks */
export const GitHubIcon = (p: P) => (
  <Base {...p}>
    <path d="M6 13.5c-3 .9-3-1.5-4.25-1.75M10 14.25v-2.1c0-.6.05-.85-.3-1.2 1.65-.2 3.3-.8 3.3-3.6a2.8 2.8 0 0 0-.75-1.95 2.6 2.6 0 0 0-.05-1.95s-.6-.2-2 .75a6.9 6.9 0 0 0-3.6 0c-1.4-.95-2-.75-2-.75a2.6 2.6 0 0 0-.05 1.95A2.8 2.8 0 0 0 3.8 7.35c0 2.8 1.65 3.4 3.3 3.6-.35.35-.35.7-.3 1.2v2.1" />
  </Base>
);
export const XIcon = (p: P) => (
  <Base {...p}>
    <path d="m2.5 2.5 8 11h3l-8-11h-3ZM13.25 2.5 8.9 7.3M2.75 13.5l4.35-4.8" />
  </Base>
);
export const ThreadsIcon = (p: P) => (
  <Base {...p}>
    <path d="M11.4 7.4c-.3-2-1.6-3-3.4-3-2.2 0-3.6 1.6-3.6 3.6S5.8 11.6 8 11.6c1.7 0 2.9-.9 2.9-2.4 0-1.5-1.2-2.2-2.7-2.2-1.4 0-2.3.7-2.3 1.7s.8 1.5 1.8 1.5c1.6 0 2.6-1.3 2.6-3.9" />
    <path d="M13.5 8c0 3.5-2.2 5.75-5.5 5.75S2.5 11.5 2.5 8 4.7 2.25 8 2.25c2.4 0 4.1 1.1 4.9 3.1" />
  </Base>
);
export const InstagramIcon = (p: P) => (
  <Base {...p}>
    <rect x="2.25" y="2.25" width="11.5" height="11.5" rx="3.25" />
    <circle cx="8" cy="8" r="2.6" />
    <circle cx="11.4" cy="4.6" r=".4" fill="currentColor" />
  </Base>
);
export const YouTubeIcon = (p: P) => (
  <Base {...p}>
    <rect x="1.75" y="3.5" width="12.5" height="9" rx="2.5" />
    <path d="M6.75 6v4l3.5-2-3.5-2Z" />
  </Base>
);
export const GlobeIcon = (p: P) => (
  <Base {...p}>
    <circle cx="8" cy="8" r="6" />
    <path d="M2 8h12M8 2c1.6 1.7 2.4 3.7 2.4 6S9.6 12.3 8 14C6.4 12.3 5.6 10.3 5.6 8S6.4 3.7 8 2Z" />
  </Base>
);
export const GoogleIcon = ({ size = 16 }: { size?: number }) => (
  <svg viewBox="0 0 18 18" width={size} height={size} aria-hidden="true">
    <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z" />
    <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z" />
    <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z" />
    <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z" />
  </svg>
);

export const FacebookIcon = (p: P) => (
  <Base {...p}>
    <circle cx="8" cy="8" r="6.25" />
    <path d="M9.6 5.1H8.8c-.75 0-1.3.55-1.3 1.3v7.35M6 8.5h3.6" />
  </Base>
);
export const LinkedInIcon = (p: P) => (
  <Base {...p}>
    <rect x="2" y="2" width="12" height="12" rx="2.5" />
    <path d="M5.25 7v4.25M5.25 4.9v.1M8 11.25V7M8 9a1.75 1.75 0 0 1 3.5 0v2.25" />
  </Base>
);

export const SOCIAL_ICONS = {
  site: GlobeIcon,
  instagram: InstagramIcon,
  threads: ThreadsIcon,
  facebook: FacebookIcon,
  x: XIcon,
  youtube: YouTubeIcon,
  linkedin: LinkedInIcon,
  github: GitHubIcon,
} as const;

export const STAMP_ICONS = {
  hype: BoltIcon,
  relatable: BugIcon,
  smart: BulbIcon,
  cooking: FireIcon,
  shipped: CheckIcon,
} as const;

export const CameraIcon = (p: P) => (
  <Base {...p}>
    <path d="M2 5.5A1.5 1.5 0 0 1 3.5 4h1.25L6 2.5h4L11.25 4h1.25A1.5 1.5 0 0 1 14 5.5v6a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5v-6Z" />
    <circle cx="8" cy="8.5" r="2.25" />
  </Base>
);
export const PlusIcon = (p: P) => (
  <Base {...p}>
    <path d="M8 3.5v9M3.5 8h9" />
  </Base>
);
export const NoteIcon = (p: P) => (
  <Base {...p}>
    <path d="M3.5 2.5h6l3 3v8h-9v-11Z" />
    <path d="M9.5 2.5v3h3M5.75 8.5h4.5M5.75 11h3" />
  </Base>
);
export const SmileIcon = (p: P) => (
  <Base {...p}>
    <circle cx="8" cy="8" r="6.25" />
    <path d="M5.5 9.5c.6.9 1.5 1.4 2.5 1.4s1.9-.5 2.5-1.4" />
    <path d="M6 6.4v.2M10 6.4v.2" strokeWidth={1.9} />
  </Base>
);
export const LogoutIcon = (p: P) => (
  <Base {...p}>
    <path d="M6.5 2.5h-3a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3" />
    <path d="M10 5l3 3-3 3M13 8H6.5" />
  </Base>
);
export const UserIcon = (p: P) => (
  <Base {...p}>
    <circle cx="8" cy="5.5" r="2.75" />
    <path d="M2.75 13.5c.6-2.5 2.7-4 5.25-4s4.65 1.5 5.25 4" />
  </Base>
);
export const BrushIcon = (p: P) => (
  <Base {...p}>
    <path d="M13.5 2.5 7.75 8.25" />
    <path d="M7.75 8.25c-1.2-.9-3.1-.3-3.4 1.4-.2 1.2-.5 2.1-1.85 2.85 2.4.9 5.6.3 6.1-1.9.2-.9-.2-1.8-.85-2.35Z" />
  </Base>
);
export const BadgeIcon = (p: P) => (
  <Base {...p}>
    <rect x="2.5" y="4" width="11" height="8" rx="1.5" />
    <path d="M5 7h3.5M5 9.25h6" />
  </Base>
);
export const LifebuoyIcon = (p: P) => (
  <Base {...p}>
    <circle cx="8" cy="8" r="6" />
    <circle cx="8" cy="8" r="2.5" />
    <path d="m3.75 3.75 2.5 2.5M9.75 9.75l2.5 2.5M12.25 3.75l-2.5 2.5M6.25 9.75l-2.5 2.5" />
  </Base>
);
export const BookmarkIcon = ({ filled, ...p }: P & { filled?: boolean }) => (
  <Base {...p}>
    <path d="M4.25 2.25h7.5v11.5L8 11l-3.75 2.75z" fill={filled ? "currentColor" : "none"} />
  </Base>
);

/* Switchboard rail + app arcade. Same 16px grid, 1.5px strokes. */
export const ChatIcon = (p: P) => (
  <Base {...p}>
    <path d="M2.5 3.75a1.25 1.25 0 0 1 1.25-1.25h8.5a1.25 1.25 0 0 1 1.25 1.25v6a1.25 1.25 0 0 1-1.25 1.25H7l-3 2.5V11h-.25A1.25 1.25 0 0 1 2.5 9.75v-6Z" />
    <path d="M5.25 6.25h5.5M5.25 8.25h3.5" />
  </Base>
);
export const BookIcon = (p: P) => (
  <Base {...p}>
    <path d="M3 3.25A1.25 1.25 0 0 1 4.25 2h8.25v10H4.25A1.25 1.25 0 0 0 3 13.25v-10Z" />
    <path d="M3 13.25A1.25 1.25 0 0 0 4.25 14.5h8.25V12M6 5h4" />
  </Base>
);
export const GridIcon = (p: P) => (
  <Base {...p}>
    <rect x="2.25" y="2.25" width="4.5" height="4.5" rx="1" />
    <rect x="9.25" y="2.25" width="4.5" height="4.5" rx="1" />
    <rect x="2.25" y="9.25" width="4.5" height="4.5" rx="1" />
    <rect x="9.25" y="9.25" width="4.5" height="4.5" rx="1" />
  </Base>
);
/** Character Builder: a figure on a stand, like a dress form. */
export const FigureIcon = (p: P) => (
  <Base {...p}>
    <circle cx="8" cy="3.75" r="1.75" />
    <path d="M5.25 7.25c0-.8.6-1.5 1.5-1.5h2.5c.9 0 1.5.7 1.5 1.5l-.5 3.25h-4.5l-.5-3.25ZM8 10.5v3.25M5.5 13.75h5" />
  </Base>
);
export const LockIcon = (p: P) => (
  <Base {...p}>
    <rect x="3.25" y="7" width="9.5" height="6.75" rx="1.5" />
    <path d="M5.25 7V5a2.75 2.75 0 0 1 5.5 0v2M8 9.75v1.25" />
  </Base>
);
export const CoinIcon = (p: P) => (
  <Base {...p}>
    <ellipse cx="8" cy="5" rx="5.25" ry="2.25" />
    <path d="M2.75 5v6c0 1.25 2.35 2.25 5.25 2.25s5.25-1 5.25-2.25V5M2.75 8c0 1.25 2.35 2.25 5.25 2.25S13.25 9.25 13.25 8" />
  </Base>
);
export const WaveHandIcon = (p: P) => (
  <Base {...p}>
    <path d="M5.5 8.5V4a1 1 0 0 1 2 0v3.5M7.5 7V3a1 1 0 0 1 2 0v4M9.5 7.25V4.5a1 1 0 0 1 2 0V9c0 2.75-1.75 4.75-4.25 4.75-1.75 0-2.75-.9-3.75-2.5L2.25 9.2a1 1 0 0 1 1.7-1.05L5.5 10" />
  </Base>
);
export const SwatchIcon = (p: P) => (
  <Base {...p}>
    <rect x="2.25" y="2.25" width="4.5" height="11.5" rx="1.25" />
    <path d="M6.75 5.5 9.9 2.85a1.25 1.25 0 0 1 1.77.15l1.15 1.37a1.25 1.25 0 0 1-.15 1.76L6.75 11" />
    <path d="M6.75 13.75h5.75a1.25 1.25 0 0 0 1.25-1.25v-2a1.25 1.25 0 0 0-1.25-1.25H11" />
    <path d="M4.5 11.25v.01" strokeWidth={1.9} />
  </Base>
);
export const FrameIcon = (p: P) => (
  <Base {...p}>
    <rect x="1.75" y="3.25" width="12.5" height="9.5" rx="1.5" />
    <path d="m1.75 10.5 3.5-3 2.75 2.25L10.5 7.5l3.75 3.25" />
    <circle cx="10.75" cy="5.5" r=".5" fill="currentColor" stroke="none" />
  </Base>
);
export const BoxIcon = (p: P) => (
  <Base {...p}>
    <path d="M8 1.75 13.75 4.5v7L8 14.25 2.25 11.5v-7L8 1.75Z" />
    <path d="M2.25 4.5 8 7.25l5.75-2.75M8 7.25v7" />
  </Base>
);
export const PortraitIcon = (p: P) => (
  <Base {...p}>
    <rect x="2.75" y="1.75" width="10.5" height="12.5" rx="1.5" />
    <circle cx="8" cy="6.5" r="2" />
    <path d="M4.75 12c.5-1.6 1.7-2.5 3.25-2.5s2.75.9 3.25 2.5" />
  </Base>
);
export const ShipIcon = (p: P) => (
  <Base {...p}>
    <path d="M2 10h12l-1.75 3.25H3.75L2 10Z" />
    <path d="M4 10V7h8v3M6.5 7V4.5h3V7M8 4.5V2.25" />
  </Base>
);
export const DeviceIcon = (p: P) => (
  <Base {...p}>
    <rect x="1.75" y="2.75" width="9" height="7" rx="1" />
    <path d="M4.25 12.75h4M6.25 9.75v3" />
    <rect x="11.25" y="5.75" width="3" height="7" rx=".75" />
  </Base>
);
export const StickerIcon = (p: P) => (
  <Base {...p}>
    <path d="M13.75 9.25V3.5a1.25 1.25 0 0 0-1.25-1.25h-9A1.25 1.25 0 0 0 2.25 3.5v9a1.25 1.25 0 0 0 1.25 1.25h5.75l4.5-4.5Z" />
    <path d="M9.25 13.75v-3.25a1.25 1.25 0 0 1 1.25-1.25h3.25" />
  </Base>
);
export const FilmIcon = (p: P) => (
  <Base {...p}>
    <rect x="2.25" y="2.25" width="11.5" height="11.5" rx="1.5" />
    <path d="M5 2.25v11.5M11 2.25v11.5M2.25 5.5H5M2.25 8H5M2.25 10.5H5M11 5.5h2.75M11 8h2.75M11 10.5h2.75" />
  </Base>
);
export const WaveformIcon = (p: P) => (
  <Base {...p}>
    <path d="M2 8h1M4.75 5.5v5M7.25 3v10M9.75 5v6M12.25 6.75v2.5M14 8h.01" />
  </Base>
);
export const TrophyIcon = (p: P) => (
  <Base {...p}>
    <path d="M4.75 2.25h6.5V6a3.25 3.25 0 0 1-6.5 0V2.25Z" />
    <path d="M4.75 3.75H2.5v1a2.25 2.25 0 0 0 2.4 2.25M11.25 3.75h2.25v1a2.25 2.25 0 0 1-2.4 2.25M8 9.25v2.5M5.25 13.75h5.5l-.5-2h-4.5l-.5 2Z" />
  </Base>
);

/* Character Builder */
export const PinIcon = (p: P) => (
  <Base {...p}>
    <path d="M6 2.75h4M7 2.75v3.5L4.75 8.5h6.5L9 6.25v-3.5M8 8.5v4.75" />
  </Base>
);
export const ChevronUpIcon = (p: P) => (
  <Base {...p}>
    <path d="M4 10l4-4 4 4" />
  </Base>
);
export const ChevronDownIcon = (p: P) => (
  <Base {...p}>
    <path d="M4 6l4 4 4-4" />
  </Base>
);
export const RedoIcon = (p: P) => (
  <Base {...p}>
    <path d="M12.75 4.75v3h-3M12.5 7.5A4.75 4.75 0 1 0 11.6 11" />
  </Base>
);
