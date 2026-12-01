"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { backend } from "@/lib/backend";
import { STAMPS } from "@/lib/constants";
import { exportElementToPng } from "@/lib/exportPng";
import { formatMinutes } from "@/lib/time";
import type { Message, Profile, ProfileStats, Reaction } from "@/lib/types";
import { StatsReceiptCard } from "@/components/cards";
import { ProfileCard } from "@/components/ProfileCard";
import { SiteNav } from "@/components/SiteNav";
import { ArrowRightIcon, STAMP_ICONS } from "@/components/Icons";
import { FlipButton, Segmented, useToast } from "@/components/ui";
import { LinkCards, MessageText } from "@/components/chat/MessageParts";

type Range = "month" | "all";

function monthStart() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1);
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

  if (profile === undefined) {
    return (
      <div className="min-h-dvh">
        <SiteNav />
        <div className="mx-auto max-w-[640px] px-4 py-10">
          <div className="skeleton h-[260px] rounded-xl" />
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-dvh">
        <SiteNav back="/" />
        <div className="mx-auto max-w-[640px] px-4 py-24 text-center">
          <p className="mono text-[12px] text-ink-3">No pin soldered to @{handle}.</p>
        </div>
      </div>
    );
  }

  const isOwner = viewer === profile.id;
  const rows: [string, string][] = stats
    ? [
        ["SHIPS LOGGED", String(stats.ships)],
        ["FOCUS TIME", formatMinutes(stats.focus_minutes)],
        ["PROMPTS COPIED", String(stats.prompts_copied)],
        ["TOP STAMP", stats.top_stamp ? `${stats.top_stamp.count}x ${stats.top_stamp.stamp.toUpperCase()}` : "--"],
        ["HOME ROOM", stats.home_room ? `#${stats.home_room}` : "--"],
      ]
    : [];

  const exportStats = async () => {
    if (!stats) return;
    setBusy(true);
    try {
      const [w, h] = ratio === "4:5" ? [1080, 1350] : [1600, 900];
      await exportElementToPng(<StatsReceiptCard profile={profile} stats={stats} range={range} ratio={ratio} />, `pinout-${profile.handle}-stats-${ratio.replace(":", "x")}.png`, {
        width: w,
        height: h,
        pixelRatio: 1,
        theme: profile.card_theme === "pcb" ? "pcb" : "paper",
      });
    } catch {
      toast("Export failed. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteNav back={viewer ? "/chat" : "/"} />
      <main className="mx-auto w-full max-w-[640px] flex-1 px-4 py-8 sm:py-12">
        <ProfileCard profile={profile} size="lg" showProfileLink={false} />

        {isOwner && (
          <div className="mt-6 flex items-center justify-between gap-3">
            <Segmented
              value={ratio}
              onChange={setRatio}
              options={[
                { id: "4:5", label: "4:5" },
                { id: "16:9", label: "16:9" },
              ]}
            />
            <FlipButton variant="ghost" size="sm" label="Export Stats" hoverLabel="Download PNG" onClick={exportStats} disabled={busy || !stats} />
          </div>
        )}

        <section className={`${isOwner ? "mt-3" : "mt-6"} overflow-hidden rounded-xl border`} style={{ borderColor: "var(--line)", background: "var(--surface)" }}>
          <div className="flex items-center justify-end border-b px-3 py-2" style={{ borderColor: "var(--line)" }}>
            <Segmented
              value={range}
              onChange={setRange}
              options={[
                { id: "month", label: "THIS MONTH" },
                { id: "all", label: "ALL TIME" },
              ]}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5">
            {(stats ? rows : Array.from({ length: 5 }, (_, i) => [String(i), ""] as [string, string])).map(([k, v], i) => (
              <div
                key={k}
                className={`px-4 py-3.5 ${i < 4 ? "border-b sm:border-b-0" : ""} ${i % 2 === 0 ? "border-r" : ""} ${i < 4 ? "sm:border-r" : "col-span-2 sm:col-span-1"}`}
                style={{ borderColor: "var(--line)" }}
              >
                {stats ? (
                  <>
                    <div className="mono text-[9.5px] tracking-[0.14em] text-ink-3">{k}</div>
                    <div className="mono mt-1 truncate text-[16px] font-semibold">{v}</div>
                  </>
                ) : (
                  <div className="skeleton h-9" />
                )}
              </div>
            ))}
          </div>
        </section>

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
          <Link href="/" className="mx-auto flex max-w-[640px] items-center justify-between text-[13.5px] font-medium">
            Want your own pin? Plug into Pinout
            <ArrowRightIcon />
          </Link>
        </footer>
      )}
    </div>
  );
}
