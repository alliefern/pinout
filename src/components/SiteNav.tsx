import Link from "next/link";
import { PinoutLogo } from "./PinoutLogo";
import { ThemeToggle } from "./HeaderToggles";
import { CloseIcon } from "./Icons";

/** Top bar for standalone pages. `closable` adds an X that returns to the board. */
export function SiteNav({ back = "/chat", closable = false, closeLabel = "Close" }: { back?: string; closable?: boolean; closeLabel?: string }) {
  return (
    <header className="flex h-[52px] items-center justify-between border-b px-4" style={{ borderColor: "var(--line)" }}>
      <Link href={back} aria-label="Back to the board">
        <PinoutLogo variant="navbar" size={24} />
      </Link>
      <div className="flex items-center gap-3">
        <ThemeToggle />
        {closable && (
          <Link href={back} className="icon-btn" aria-label={closeLabel}>
            <CloseIcon />
          </Link>
        )}
      </div>
    </header>
  );
}
