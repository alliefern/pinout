"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ART_THEMES, awayMessageFor, formatPin, SOCIALS } from "@/lib/constants";
import { getCountry, localTime, withinHours } from "@/lib/time";
import { headerArt } from "@/lib/image";
import type { Profile } from "@/lib/types";
import { Avatar, Flag } from "./ui";
import { FollowButton } from "./chat/Follow";
import { ArrowRightIcon, SOCIAL_ICONS } from "./Icons";

export interface PresenceInfo {
  online: boolean;
  idle: boolean;
  roomSlug?: string | null;
}

function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}

export function socialHref(id: string, value: string) {
  if (/^https?:\/\//i.test(value)) return value;
  const s = SOCIALS.find((x) => x.id === id);
  return s?.prefix ? s.prefix + value.replace(/^@/, "") : `https://${value}`;
}

export function ProfileCard({
  profile,
  presence,
  size = "sm",
  showProfileLink = true,
}: {
  profile: Profile;
  presence?: PresenceInfo;
  size?: "sm" | "lg";
  showProfileLink?: boolean;
}) {
  const now = useNow();
  const time = localTime(profile.timezone || getCountry(profile.country)?.tz, now);
  const note = withinHours(profile.wiring_note_at, 24) ? profile.wiring_note : null;
  const away = presence?.idle || profile.status === "sleeping zzz";
  const lg = size === "lg";
  // a custom header photo wins over the theme's painted art; both fade into the card color
  const photo = headerArt(profile.header_url);
  const art = Boolean(photo) || ART_THEMES.has(profile.card_theme);
  const socials = Object.entries(profile.socials || {}).filter(([, v]) => v);

  return (
    <div
      className="pcard"
      data-theme-card={profile.card_theme}
      data-art={art ? "true" : undefined}
      style={{ width: lg ? "100%" : 284, ...(photo ? { ["--art" as string]: photo } : {}) }}
    >
      <div className="pcard-band" style={{ height: art ? (lg ? 120 : 76) : lg ? 56 : 34 }} />
      <div className={lg ? "px-6 pb-6" : "px-4 pb-4"}>
        <div className="flex items-end justify-between" style={{ marginTop: lg ? -30 : -20 }}>
          <span className="rounded-full" style={{ boxShadow: "0 0 0 3px var(--surface)" }}>
            <Avatar profile={profile} size={lg ? 64 : 46} animate />
          </span>
          <span className="mono pb-0.5 text-[11px] font-semibold tracking-wider" style={{ color: "var(--ink)" }}>
            {formatPin(profile.pin)}
          </span>
        </div>

        <div className="mt-2 flex items-center gap-1.5">
          <span className={`display truncate ${lg ? "text-[22px]" : "text-[15px]"}`} style={{ color: "var(--ink)" }}>
            {profile.handle}
          </span>
          <Flag code={profile.country} size={lg ? 13 : 11} />
          {profile.pronouns && <span className="pronouns">{profile.pronouns}</span>}
          <span className="ml-auto" />
          <FollowButton userId={profile.id} />
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="pill">
            <span className="led" data-on={presence?.online && !presence.idle ? "true" : "false"} />
            {profile.status}
          </span>
          {profile.stack_tags.map((t) => (
            <span key={t} className="tag">
              {t}
            </span>
          ))}
        </div>

        {profile.bio && (
          <p className={`mt-2.5 line-clamp-3 break-words ${lg ? "text-[14px]" : "text-[12.5px]"}`} style={{ color: "var(--ink)" }}>
            {profile.bio}
          </p>
        )}

        {away && (
          <p className="mono mt-2.5 text-[11px]" style={{ color: "var(--ink-3)" }}>
            {awayMessageFor(profile.id)}
          </p>
        )}

        {note && (
          <p className={`mt-2.5 ${lg ? "text-[14px]" : "text-[12.5px]"}`} style={{ color: "var(--ink-2)" }}>
            <span className="mono text-[11px]" style={{ color: "var(--ink-3)" }}>
              Currently wiring:{" "}
            </span>
            {note}
          </p>
        )}

        <div className="mt-3 flex items-center justify-between gap-2">
          {time ? (
            <span className="mono text-[10.5px]" style={{ color: "var(--ink-3)" }}>
              Local time: {time}
            </span>
          ) : (
            <span />
          )}
          {socials.length > 0 && (
            <span className="flex items-center gap-0.5">
              {socials.map(([k, v]) => {
                const Icon = SOCIAL_ICONS[k as keyof typeof SOCIAL_ICONS];
                if (!Icon) return null;
                return (
                  <a
                    key={k}
                    href={socialHref(k, v as string)}
                    target="_blank"
                    rel="noopener noreferrer me"
                    className="icon-btn h-6 w-6"
                    aria-label={k}
                    style={{ color: "var(--ink-2)" }}
                  >
                    <Icon size={13} />
                  </a>
                );
              })}
            </span>
          )}
        </div>

        {showProfileLink && profile.handle && (
          <Link href={`/u/${profile.handle}`} className="visit-profile">
            Visit profile
            <ArrowRightIcon size={13} />
          </Link>
        )}
      </div>
    </div>
  );
}
