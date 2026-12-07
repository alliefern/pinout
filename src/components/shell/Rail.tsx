"use client";

import Link from "next/link";
import type { ComponentType } from "react";
import { runnableApps } from "@/apps/registry";
import { BookIcon, ChatIcon, GridIcon } from "../Icons";

interface Item {
  id: string;
  href: string;
  label: string;
  /** shorter label for the mobile bottom bar */
  short?: string;
  icon: ComponentType<{ size?: number }>;
  dot?: boolean;
  tag?: string;
}

function items(unreadInChat: boolean): { main: Item[]; end: Item } {
  return {
    main: [
      { id: "chat", href: "/chat", label: "Chat", icon: ChatIcon, dot: unreadInChat },
      { id: "prompts", href: "/prompts", label: "Prompt library", short: "Prompts", icon: BookIcon },
      ...runnableApps().map((a) => ({
        id: a.id,
        href: `/apps/${a.id}`,
        label: a.name,
        short: a.name.split(/[\s+]/)[0],
        icon: a.icon,
        tag: a.status === "beta" ? "BETA" : a.status === "dev" ? "DEV" : undefined,
      })),
    ],
    end: { id: "arcade", href: "/apps", label: "Arcade: every app", short: "Arcade", icon: GridIcon },
  };
}

function RailLink({ item, active, variant }: { item: Item; active: boolean; variant: "rail" | "bar" }) {
  const Icon = item.icon;
  const name = `${item.label}${item.dot ? ", unread tags" : ""}${item.tag ? ` (${item.tag.toLowerCase()})` : ""}`;
  return (
    <Link
      href={item.href}
      className={`switch-key ${variant === "bar" ? "switch-key-bar" : ""}`}
      aria-current={active ? "page" : undefined}
      aria-label={name}
      data-tip={variant === "rail" ? item.label : undefined}
    >
      <span className="led switch-led" data-on={active} aria-hidden="true" />
      <Icon size={18} />
      {variant === "bar" && <span className="switch-key-label">{item.short ?? item.label}</span>}
      {item.dot && <span className="release-dot switch-dot" aria-hidden="true" />}
      {item.tag && variant === "rail" && <span className="switch-tag mono" aria-hidden="true">{item.tag}</span>}
    </Link>
  );
}

/** The Switchboard: far-left rail on large screens. */
export function Rail({ tool, unreadInChat }: { tool: string | null; unreadInChat: boolean }) {
  const { main, end } = items(unreadInChat);
  const known = new Set(main.map((i) => i.id));
  const arcadeActive = tool === "arcade" || (tool !== null && !known.has(tool) && tool !== "wallet");
  return (
    <nav className="switchboard hidden lg:flex" aria-label="Switchboard">
      <div className="flex flex-col items-center gap-1.5">
        {main.map((i) => (
          <RailLink key={i.id} item={i} active={tool === i.id} variant="rail" />
        ))}
      </div>
      <div className="mt-auto flex flex-col items-center">
        <RailLink item={end} active={arcadeActive} variant="rail" />
      </div>
    </nav>
  );
}

/** The same switchboard as a bottom tab bar below the lg breakpoint. */
export function BottomBar({ tool, unreadInChat }: { tool: string | null; unreadInChat: boolean }) {
  const { main, end } = items(unreadInChat);
  const known = new Set(main.map((i) => i.id));
  const arcadeActive = tool === "arcade" || (tool !== null && !known.has(tool) && tool !== "wallet");
  return (
    <nav className="switchbar lg:hidden" aria-label="Switchboard">
      {[...main, end].map((i) => (
        <RailLink key={i.id} item={i} active={i.id === "arcade" ? arcadeActive : tool === i.id} variant="bar" />
      ))}
    </nav>
  );
}
