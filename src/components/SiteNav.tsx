import Link from "next/link";
import { GoneShippingLogo } from "./GoneShippingLogo";
import { ThemeToggle } from "./HeaderToggles";
import { CloseIcon } from "./Icons";

/**
 * Top bar for standalone pages. `closable` adds an X (with optional visible
 * text like "Back to chat") in the upper right that returns to the board.
 */
export function SiteNav({
  back = "/chat",
  closable = false,
  closeLabel = "Close",
  closeText,
}: {
  back?: string;
  closable?: boolean;
  closeLabel?: string;
  closeText?: string;
}) {
  return (
    <header className="flex h-[52px] items-center justify-between border-b px-4" style={{ borderColor: "var(--line)" }}>
      <Link href={back} aria-label="Back to the board">
        <GoneShippingLogo variant="navbar" size={24} />
      </Link>
      <div className="flex items-center gap-3">
        <ThemeToggle />
        {closable &&
          (closeText ? (
            <Link href={back} className="back-pill" aria-label={closeLabel}>
              <span className="hidden sm:inline">{closeText}</span>
              <CloseIcon size={14} />
            </Link>
          ) : (
            <Link href={back} className="icon-btn" aria-label={closeLabel}>
              <CloseIcon />
            </Link>
          ))}
      </div>
    </header>
  );
}
