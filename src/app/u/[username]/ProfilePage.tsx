"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { backend } from "@/lib/backend";
import { ART_THEMES, DARK_ART_THEMES, FOUNDING_PINS, formatPin, SOCIALS } from "@/lib/constants";
import { BuildLog } from "@/components/BuildLog";
import { exportElementToPng } from "@/lib/exportPng";
import { formatMinutes, getCountry, localTime, withinHours } from "@/lib/time";
import type { BuildLogEntry, Profile, ProfileFeed, ProfileLink, ProfileStats, Reaction } from "@/lib/types";
import { AboutContent, aboutIsEmpty } from "@/components/profile/AboutBox";
import { FeaturedBox, LinkRows } from "@/components/profile/ProfileBlocks";
import { TopFriendsGrid } from "@/components/profile/TopFriends";
import { FollowButton, FollowContext, type FollowCtxT } from "@/components/chat/Follow";
import { StatsReceiptCard } from "@/components/cards";
import { socialHref } from "@/components/ProfileCard";
import { headerArt } from "@/lib/image";
import { isHex } from "@/lib/color";
import { RoomIcon } from "@/components/RoomIcons";
import { SiteNav } from "@/components/SiteNav";
import { ArrowRightIcon, CopyIcon, GlobeIcon, LifebuoyIcon, SOCIAL_ICONS, STAMP_ICONS } from "@/components/Icons";
import { Avatar, Flag, FlipButton, Segmented, useToast } from "@/components/ui";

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

/** A MySpace-style box: a colored title strip, then the content. */
function Box({ title, action, id, children }: { title: ReactNode; action?: ReactNode; id?: string; children: ReactNode }) {
  return (
    <section className="ms-box" id={id}>
      <div className="ms-head">
        <h2>{title}</h2>
        {action}
      </div>
      <div className="ms-body">{children}</div>
    </section>
  );
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ms-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function ProfilePage({ handle }: { handle: string }) {
  const toast = useToast();
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [viewer, setViewer] = useState<string | null>(null);
  const [range, setRange] = useState<Range>("all");
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [log, setLog] = useState<BuildLogEntry[] | null>(null);
  const [unstuck, setUnstuck] = useState(0);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [ratio, setRatio] = useState<"4:5" | "16:9">("4:5");
  const [busy, setBusy] = useState(false);
  const [about, setAbout] = useState("");
  const [links, setLinks] = useState<ProfileLink[]>([]);
  const [feeds, setFeeds] = useState<ProfileFeed[]>([]);
  const [friends, setFriends] = useState<Profile[]>([]);
  const [following, setFollowing] = useState<Set<string>>(new Set());

  useEffect(() => {
    (async () => {
      const [p, uid] = await Promise.all([backend.getProfileByHandle(handle), backend.getUserId()]);
      setProfile(p);
      setViewer(uid);
      if (!p) return;
      backend.getAboutHtml(p.id).then(setAbout, () => {});
      backend.listProfileLinks(p.id).then(setLinks, () => {});
      backend.listTopFriends(p.id).then(setFriends, () => {});
      if (uid && uid !== p.id) backend.listFollowing().then((ids) => setFollowing(new Set(ids)), () => {});
      backend.listProfileFeeds(p.id).then((f) => {
        setFeeds(f);
        // anything past its refresh time gets re-read in the background; the old item shows meanwhile
        if (f.some((x) => Date.parse(x.refresh_after) < Date.now())) {
          backend.refreshProfileFeeds(p.id).then((fresh) => fresh.length && setFeeds(fresh), () => {});
        }
      }, () => {});
      backend.unstuckCount(p.id).then(setUnstuck).catch(() => {});
      const entries = await backend.listBuildLog(p.id, 60);
      setLog(entries);
      setReactions(await backend.listReactions(entries.flatMap((e) => (e.kind === "checkin" ? [] : [e.message.id]))));
    })();
  }, [handle]);

  useEffect(() => {
    if (!profile) return;
    setStats(null);
    backend.getProfileStats(profile.id, range === "month" ? monthStart() : null).then(setStats);
  }, [profile, range]);

  const followCtx = useMemo<FollowCtxT | null>(
    () =>
      viewer
        ? {
            meId: viewer,
            following,
            toggle: (id: string) => {
              const on = !following.has(id);
              setFollowing((prev) => {
                const next = new Set(prev);
                if (on) next.add(id);
                else next.delete(id);
                return next;
              });
              backend.setFollow(id, on).catch(() => {
                toast("Couldn't update that. Try again.");
                setFollowing((prev) => {
                  const next = new Set(prev);
                  if (on) next.delete(id);
                  else next.add(id);
                  return next;
                });
              });
            },
          }
        : null,
    [viewer, following, toast],
  );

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

  const shareLog = async () => {
    const url = `${window.location.origin}/u/${encodeURIComponent(profile.handle ?? handle)}#log`;
    try {
      await navigator.clipboard.writeText(url);
      toast("Link copied.");
    } catch {
      toast(url);
    }
  };

  const removeCheckin = async (id: string) => {
    try {
      await backend.deleteCheckin(id);
      setLog((prev) => prev?.filter((e) => !(e.kind === "checkin" && e.id === id)) ?? prev);
    } catch {
      toast("Couldn't remove it. Try again.");
    }
  };

  const exportStats = async () => {
    if (!stats) return;
    setBusy(true);
    try {
      const [w, h] = ratio === "4:5" ? [1080, 1350] : [1600, 900];
      await exportElementToPng(<StatsReceiptCard profile={profile} stats={stats} range={range} ratio={ratio} />, `goneshipping-${profile.handle}-stats-${ratio.replace(":", "x")}.png`, {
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

  const name = profile.handle ?? handle;
  const profileUrl = `goneshipping.io/u/${name}`;
  const country = getCountry(profile.country);
  const since = new Date(profile.created_at).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const hasFeatured = feeds.some((f) => f.item);
  const hasAbout = !aboutIsEmpty(about);

  const copyProfileUrl = async () => {
    const url = `${window.location.origin}/u/${encodeURIComponent(name)}`;
    try {
      await navigator.clipboard.writeText(url);
      toast("Profile link copied.");
    } catch {
      toast(url);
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
      <main className="mx-auto w-full max-w-[1040px] flex-1 px-4 py-8 sm:py-10">
        <div className="ms-grid">
          {/* ------------------------------------------------ left column */}
          <div className="ms-col">
            {/* the profile box keeps the card theme and header photo */}
            <section
              className="pcard profile-top"
              data-theme-card={profile.card_theme}
              data-art={art ? "true" : undefined}
              style={photo ? { ["--art" as string]: photo } : undefined}
            >
              <div className="pcard-band" style={{ height: art ? 96 : 6 }} />
              <div className="px-4 pb-4 pt-4" style={art ? { marginTop: -40, position: "relative" } : undefined}>
                <h1 className="flex items-center gap-2 text-[24px] leading-tight" style={{ color: "var(--ink)" }}>
                  <span className="truncate">{name}</span>
                  <Flag code={profile.country} size={13} />
                </h1>
                <div className="mt-3 flex items-start gap-4">
                  <div className="ms-photo" data-crown={founding ? "true" : undefined}>
                    <Avatar profile={profile} size={112} animate />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5 pt-1 text-[12.5px]" style={{ color: "var(--ink-2)" }}>
                    {profile.pronouns && <div className="pronouns">{profile.pronouns}</div>}
                    <div>
                      <span className={`pin-chip ${founding ? "pin-chip-founding" : ""}`}>
                        {formatPin(profile.pin)}
                        {founding && <span className="opacity-80">· FOUNDING</span>}
                      </span>
                    </div>
                    <div>
                      <span className="pill">
                        <span className="led" data-on={profile.status !== "unplugged" && profile.status !== "sleeping zzz"} />
                        {profile.status}
                      </span>
                    </div>
                    {country && <div>{country.name}</div>}
                    {time && <div className="mono text-[11px] text-ink-3">{time} local</div>}
                    {unstuck > 0 && (
                      <div>
                        <span className="pill unstuck-pill" title="Different people they helped get unstuck">
                          <LifebuoyIcon size={12} />
                          Unstuck {unstuck}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {profile.bio && (
                  <p className="mt-4 whitespace-pre-wrap break-words text-[14.5px] leading-relaxed" style={{ color: "var(--ink)" }}>
                    {profile.bio}
                  </p>
                )}

                {isOwner && (
                  <Link href="/settings" className="edit-profile-btn mt-4">
                    Edit profile
                  </Link>
                )}
              </div>
            </section>

            <Box title={`Contacting ${name}`}>
              <div className="flex flex-wrap items-center gap-2">
                {followCtx && !isOwner && (
                  <FollowContext.Provider value={followCtx}>
                    <FollowButton userId={profile.id} />
                  </FollowContext.Provider>
                )}
                {!viewer && (
                  <Link href="/" className="text-link text-[13px]">
                    Sign in to follow
                  </Link>
                )}
                <button type="button" className="page-btn page-btn-sm" onClick={copyProfileUrl}>
                  <CopyIcon size={13} />
                  Copy profile link
                </button>
              </div>
              <div className="ms-url">
                <span className="mono text-[10px] tracking-[0.12em] text-ink-3">PROFILE URL</span>
                <span className="mono break-all text-[12.5px]">{profileUrl}</span>
              </div>
            </Box>

            {links.length > 0 && (
              <Box title={`${name}'s Links`}>
                <LinkRows links={links} />
              </Box>
            )}

            {(site || socials.length > 0 || note || profile.stack_tags.length > 0) && (
              <Box title={`${name}'s Details`}>
                <dl className="ms-table">
                  {profile.stack_tags.length > 0 && (
                    <DetailRow label="Stack">
                      <span className="flex flex-wrap gap-1">
                        {profile.stack_tags.map((t) => (
                          <span key={t} className="tag">
                            {t}
                          </span>
                        ))}
                      </span>
                    </DetailRow>
                  )}
                  {note && <DetailRow label="Wiring">{note}</DetailRow>}
                  {site && (
                    <DetailRow label="Website">
                      <a href={socialHref("site", site)} target="_blank" rel="noopener noreferrer me" className="profile-link">
                        <GlobeIcon size={13} />
                        {siteLabel}
                      </a>
                    </DetailRow>
                  )}
                  {socials.length > 0 && (
                    <DetailRow label="Elsewhere">
                      <span className="flex flex-wrap gap-1.5">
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
                              <Icon size={15} />
                            </a>
                          );
                        })}
                      </span>
                    </DetailRow>
                  )}
                  <DetailRow label="Member since">{since}</DetailRow>
                </dl>
              </Box>
            )}
          </div>

          {/* ------------------------------------------------ right column */}
          <div className="ms-col">
            {hasFeatured && (
              <Box title={`${name}'s Latest`}>
                <FeaturedBox feeds={feeds} />
              </Box>
            )}

            {(hasAbout || isOwner) && (
              <Box title={`${name}'s Blurbs`}>
                <h3 className="ms-sub">About me</h3>
                {hasAbout ? (
                  <AboutContent html={about} />
                ) : (
                  <p className="text-[13px] text-ink-3">
                    Empty. Tragic.{" "}
                    <Link href="/settings#page" className="text-link">
                      Fill in your About box
                    </Link>
                  </p>
                )}
              </Box>
            )}

            {(friends.length > 0 || isOwner) && (
              <Box title={`${name}'s Friend Space`}>
                {friends.length > 0 ? (
                  <>
                    <p className="ms-sub">
                      {name} has {friends.length} top {friends.length === 1 ? "friend" : "friends"}.
                    </p>
                    <TopFriendsGrid friends={friends} />
                  </>
                ) : (
                  <p className="text-[13px] text-ink-3">
                    No top friends yet, and only you can see this box until you pick some.{" "}
                    <Link href="/settings#page" className="text-link">
                      Pick your top 8
                    </Link>
                  </p>
                )}
                {isOwner && friends.length > 0 && (
                  <Link href="/settings#page" className="text-link mono mt-3 inline-block text-[11px]">
                    Edit top friends
                  </Link>
                )}
              </Box>
            )}

            <Box
              title={`${name}'s Stats`}
              action={
                isOwner ? (
                  <FlipButton variant="ghost" size="sm" label="Export" hoverLabel="Download PNG" onClick={exportStats} disabled={busy || !stats} />
                ) : undefined
              }
            >
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <Segmented
                  value={range}
                  onChange={setRange}
                  options={[
                    { id: "month", label: "THIS MONTH" },
                    { id: "all", label: "ALL TIME" },
                  ]}
                />
                {isOwner && (
                  <Segmented
                    value={ratio}
                    onChange={setRatio}
                    options={[
                      { id: "4:5", label: "4:5" },
                      { id: "16:9", label: "16:9" },
                    ]}
                  />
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
            </Box>

            <Box
              id="log"
              title={`${name}'s Build Log`}
              action={
                <button type="button" className="ms-head-btn" onClick={shareLog}>
                  Copy link
                </button>
              }
            >
              {log ? (
                <BuildLog entries={log} reactions={reactions} isOwner={isOwner} onDeleteCheckin={removeCheckin} />
              ) : (
                <div className="skeleton h-[160px] rounded-xl" />
              )}
            </Box>
          </div>
        </div>
      </main>

      {!viewer && (
        <footer className="sticky bottom-0 border-t px-4 py-3" style={{ borderColor: "var(--line)", background: "var(--surface)" }}>
          <Link href="/" className="mx-auto flex max-w-[1040px] items-center justify-between text-[13.5px] font-medium">
            Want your own pin? Plug into Gone Shipping
            <ArrowRightIcon />
          </Link>
        </footer>
      )}
    </div>
  );
}
