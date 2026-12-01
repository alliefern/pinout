import Link from "next/link";
import { PinoutLogo } from "./PinoutLogo";
import { ThemeToggle } from "./HeaderToggles";

export function SiteNav({ back = "/chat" }: { back?: string }) {
  return (
    <header className="flex h-[52px] items-center justify-between border-b px-4" style={{ borderColor: "var(--line)" }}>
      <Link href={back} aria-label="Back to the board">
        <PinoutLogo variant="navbar" size={24} />
      </Link>
      <ThemeToggle />
    </header>
  );
}
