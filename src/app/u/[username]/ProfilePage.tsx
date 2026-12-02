"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { backend } from "@/lib/backend";
import { ART_THEMES, DARK_ART_THEMES, FOUNDING_PINS, formatPin, SOCIALS, STAMPS } from "@/lib/constants";
import { exportElementToPng } from "@/lib/exportPng";
import { formatMinutes, getCountry, localTime, withinHours } from "@/lib/time";
import type { Message, Profile, ProfileStats, Reaction } from "@/lib/types";
import { StatsReceiptCard } from "@/components/cards";
import { socialHref } from "@/components/ProfileCard";
import { headerArt } from "@/lib/image";
import { isHex } from "@/lib/color";
import { RoomIcon } from "@/components/RoomIcons";
import { SiteNav } from "@/components/SiteNav";
import { ArrowRightIcon, CopyIcon, GlobeIcon, SOCIAL_ICONS, STAMP_ICONS } from "@/components/Icons";
import { Avatar, Flag, FlipButton, Segmented, useToast } from "@/components/ui";
import { LinkCards, MessageText } from "@/components/chat/MessageParts";

type Range = "month" | "all";

function monthStart() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

/** Counts up from 0 to `target` whenever it changes. */
function useCountUp(target: number, ms = 700) {
  const [v, setV] = useState(0);
  const raf = useRef<number | null>(null);
  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || target === 0) {
      setV(target);
      return;
    }
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [target, ms]);
  return v;
}

function TimerIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" aria-hidden="true">
      <circle cx="8" cy="9" r="5.25" />
      <path d="M8 9V6.25M6.25 1.75h3.5" />
    </svg>
  );
}

function StatTile({ label, icon, value, sub }: { label: string; icon: ReactNode; value: ReactNode; sub?: string }) {
  return (
    <div className="stat-tile">
      <div className="flex items-center justify-between">
        <span className="mono text-[9.5px] tracking-[0.14em] text-ink-3">{label}</span>
        <span className="stat-icon">{icon}</span>
      </div>
      <div className="stat-value">{value}</div>
      {sub && <div className="mono mt-0.5 text-[10.5px] text-ink-3">{sub}</div>}
    </div>
  );
}

function StatsGrid({ stats, profile }: { stats: ProfileStats; profile: Profile }) {
  const ships = useCountUp(stats.ships);
  const focus = useCountUp(stats.focus_minutes);
  const copies = useCountUp(stats.prompts_copied);
  const top = useCountUp(stats.top_stamp?.count ?? 0);
  const TopIcon = stats.top_stamp ? STAMP_ICONS[stats.top_stamp.stamp] : null;
  const since = new Date(profile.created_at).toLocaleDateString(undefined, { month: "short", year: "numeric" });
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      <StatTile label="SHIPS LOGGED" icon={<RoomIcon slug="ship-it" size={16} />} value={ships} />
      <StatTile label="FOCUS TIME" icon={<TimerIcon />} value={formatMinutes(focus)} />
      <StatTile label="PROMPTS COPIED" icon={<CopyIcon size={16} />} value={copies} />
      <StatTile
        label="TOP STAMP"
        icon={TopIcon ? <TopIcon size={16} /> : <span className="mono">--</span>}
        value={stats.top_stamp ? `${top}x` : "--"}
        sub={stats.top_stamp ? stats.top_stamp.stamp.toUpperCase() : "no stamps yet"}
      />
      <StatTile
        label="HOME ROOM"
        icon={stats.home_room ? <RoomIcon slug={stats.home_room} size={16} /> : <span className="mono">--</span>}
        value={<span className="text-[18px]">{stats.home_room ?? "--"}</span>}
      />
      <StatTile label="MEMBER SINCE" icon={<span className="mono text-[11px]">#</span>} value={<span className="text-[18px]">{since}</span>} />
    </div>
  );
}

export function ProfilePage({ handle }: { handle: string }) {
  const toast = useToast();
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [viewer, setViewer] = useState<string | null>(null);
  const [range, setRange] = useState<Range>("all");
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [ships, setShips] = useState<Message[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [ratio, setRatio] = useState<"4:5" | "16:9">("4:5");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const [p, uid] = await Promise.all([backend.getProfileByHandle(handle), backend.getUserId()]);
      setProfile(p);
      setViewer(uid);
      if (!p) return;
      const s = await backend.listShips(p.id, 12);
      setShips(s);
      setReactions(await backend.listReactions(s.map((m) => m.id)));
    })();
  }, [handle]);

  useEffect(() => {
    if (!profile) return;
    setStats(null);
    backend.getProfileStats(profile.id, range === "month" ? monthStart() : null).then(setStats);
  }, [profile, range]);

  const nav = (back: string) => <SiteNav back={back} closable={Boolean(viewer)} closeLabel="Back to chat" closeText="Back to chat" />;

  if (profile === undefined) {
    return (
      <div className="min-h-dvh">
        {nav("/chat")}
        <div className="mx-auto max-w-[600px] px-4 py-10">
          <div className="skeleton h-[260px] rounded-xl" />
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-dvh">
        {nav(viewer ? "/chat" : "/")}
        <div className="mx-auto max-w-[600px] px-4 py-24 text-center">
          <p className="mono text-[12px] text-ink-3">No pin soldered to @{handle}.</p>
        </div>
      </div>
    );
  }

  const isOwner = viewer === profile.id;
  const founding = profile.pin <= FOUNDING_PINS;
  const photo = headerArt(profile.header_url);
  const pageBg = headerArt(profile.page_bg_url);
  const art = Boolean(photo) || ART_THEMES.has(profile.card_theme);
  const tz = profile.timezone || getCountry(profile.country)?.tz;
  const time = localTime(tz);
  const note = withinHours(profile.wiring_note_at, 24) ? profile.wiring_note : null;
  const site = profile.socials?.site;
  const socials = SOCIALS.filter((s) => s.id !== "site" && profile.socials?.[s.id]);
  let siteLabel = site ?? "";
  try {
    if (site) siteLabel = new URL(socialHref("site", site)).host.replace(/^www\./, "");
  } catch {}

  const exportStats = async () => {
    if (!stats) return;
    setBusy(true);
    try {
      const [w, h] = ratio === "4:5" ? [1080, 1350] : [1600, 900];
      await exportElementToPng(<StatsReceiptCard profile={profile} stats={stats} range={range} ratio={ratio} />, `pinout-${profile.handle}-stats-${ratio.replace(":", "x")}.png`, {
        width: w,
        height: h,
        pixelRatio: 1,
        theme: DARK_ART_THEMES.has(profile.card_theme) ? "pcb" : "paper",
      });
    } catch {
      toast("Export failed. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={`relative flex min-h-dvh flex-col ${pageBg ? "has-pbg" : ""}`}
      data-accent={profile.profile_accent ?? "blue"}
      style={isHex(profile.accent_color) ? { ["--pa" as string]: profile.accent_color } : undefined}
    >
      {pageBg && <div className="profile-bg" style={{ ["--pbg" as string]: pageBg }} aria-hidden="true" />}
      {nav(viewer ? "/chat" : "/")}
      <main className="mx-auto w-full max-w-[600px] flex-1 px-4 py-8 sm:py-10">
        {/* top card, Threads-style: name left, photo right */}
        <section
          className="pcard profile-top"
          data-theme-card={profile.card_theme}
          data-art={art ? "true" : undefined}
          style={photo ? { ["--art" as string]: photo } : undefined}
        >
          <div className="pcard-band" style={{ height: art ? 128 : 6 }} />
          <div className="px-5 pb-5 pt-5 sm:px-6" style={art ? { marginTop: -56, position: "relative" } : undefined}>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 pt-1">
                <h1 className="flex items-center gap-2 text-[28px] leading-tight sm:text-[32px]" style={{ color: "var(--ink)" }}>
                  <span className="truncate">{profile.handle}</span>
                  <Flag code={profile.country} size={14} />
                </h1>
                {profile.pronouns && <div className="pronouns mt-1 text-[12.5px]">{profile.pronouns}</div>}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className={`pin-chip ${founding ? "pin-chip-founding" : ""}`}>
                    {formatPin(profile.pin)}
                    {founding && <span className="opacity-80">· FOUNDING</span>}
                  </span>
                  <span className="pill">
                    <span className="led" data-on={profile.status !== "unplugged" && profile.status !== "sleeping zzz"} />
                    {profile.status}
                  </span>
                </div>
              </div>
              <Avatar profile={profile} size={84} animate />
            </div>

            {profile.bio && (
              <p className="mt-4 whitespace-pre-wrap break-words text-[15px] leading-relaxed" style={{ color: "var(--ink)" }}>
                {profile.bio}
              </p>
            )}

            {site && (
              <a href={socialHref("site", site)} target="_blank" rel="noopener noreferrer me" className="profile-link mt-3">
                <GlobeIcon size={14} />
                {siteLabel}
              </a>
            )}

            {socials.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {socials.map((s) => {
                  const Icon = SOCIAL_ICONS[s.id];
                  return (
                    <a
                      key={s.id}
                      href={socialHref(s.id, profile.socials[s.id] as string)}
                      target="_blank"
                      rel="noopener noreferrer me"
                      className="social-btn"
                      aria-label={s.label}
                      title={s.label}
                    >
                      <Icon size={16} />
                    </a>
                  );
                })}
              </div>
            )}

            {(note || time || profile.stack_tags.length > 0) && (
              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px]" style={{ color: "var(--ink-2)" }}>
                {note && (
                  <span>
                    <span className="mono text-[11px]" style={{ color: "var(--ink-3)" }}>
                      wiring:{" "}
                    </span>
                    {note}
                  </span>
                )}
                {time && (
                  <span className="mono text-[11px]" style={{ color: "var(--ink-3)" }}>
                    {time} local
                  </span>
                )}
                {profile.stack_tags.map((t) => (
                  <span key={t} className="tag">
                    {t}
                  </span>
                ))}
              </div>
            )}

            {isOwner && (
              <Link href="/settings" className="edit-profile-btn mt-5">
                Edit profile
              </Link>
            )}
          </div>
        </section>

        {/* stats */}
        <section className="mt-6">
          <div className="mb-2.5 flex items-center justify-between gap-3">
            <Segmented
              value={range}
              onChange={setRange}
              options={[
                { id: "month", label: "THIS MONTH" },
                { id: "all", label: "ALL TIME" },
              ]}
            />
            {isOwner && (
              <span className="flex items-center gap-2">
                <Segmented
                  value={ratio}
                  onChange={setRatio}
                  options={[
                    { id: "4:5", label: "4:5" },
                    { id: "16:9", label: "16:9" },
                  ]}
                />
                <FlipButton variant="ghost" size="sm" label="Export Stats" hoverLabel="Download PNG" onClick={exportStats} disabled={busy || !stats} />
              </span>
            )}
          </div>
          {stats ? (
            <StatsGrid stats={stats} profile={profile} />
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="skeleton h-[86px] rounded-xl" />
              ))}
            </div>
          )}
        </section>

        {/* recent ships */}
        <section className="mt-8">
          {ships.length === 0 ? (
            <p className="mono py-6 text-center text-[11.5px] text-ink-3">No ships logged yet.</p>
          ) : (
            <div className="space-y-3">
              {ships.map((m) => {
                const rs = reactions.filter((r) => r.message_id === m.id);
                return (
                  <article key={m.id} className="ship" style={{ maxWidth: "none" }}>
                    <span className="ship-stamp">SHIPPED</span>
                    <div className="mono text-[10.5px] text-ink-3">{new Date(m.created_at).toISOString().slice(0, 10)}</div>
                    <div className="mt-1 pr-24 text-[14px]">{m.body ? <MessageText text={m.body} /> : "Shipped."}</div>
                    <LinkCards text={m.body} />
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {STAMPS.map((s) => {
                        const n = rs.filter((r) => r.stamp === s.id).length;
                        if (!n) return null;
                        const Icon = STAMP_ICONS[s.id];
                        return (
                          <span key={s.id} className="stamp-chip" data-tip={s.label}>
                            <Icon size={13} />
                            {n}
                          </span>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {!viewer && (
        <footer className="sticky bottom-0 border-t px-4 py-3" style={{ borderColor: "var(--line)", background: "var(--surface)" }}>
          <Link href="/" className="mx-auto flex max-w-[600px] items-center justify-between text-[13.5px] font-medium">
            Want your own pin? Plug into Pinout
            <ArrowRightIcon />
          </Link>
        </footer>
      )}
    </div>
  );
}
