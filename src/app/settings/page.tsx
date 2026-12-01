"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { backend } from "@/lib/backend";
import { formatPin, SOCIALS, STACK_SUGGESTIONS, STATUSES, THEMES } from "@/lib/constants";
import { PinoutError } from "@/lib/errors";
import { COUNTRIES, pickTimezone } from "@/lib/time";
import type { CardTheme, Profile, Socials } from "@/lib/types";
import { ProfileCard } from "@/components/ProfileCard";
import { SiteNav } from "@/components/SiteNav";
import { Avatar, Flag, FlipButton, Segmented, useToast } from "@/components/ui";
import { downloadLaunchPass } from "@/components/chat/Onboarding";

type Tab = "profile" | "card" | "embeds";

const MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="24" height="24" fill="none" aria-label="Pinout"><path d="M7 7H25M7 7V25M25 7V25M16 16V25M7 25H25" stroke="currentColor" stroke-width="2"/><g fill="currentColor"><circle cx="7" cy="7" r="4.2"/><circle cx="25" cy="7" r="4.2"/><circle cx="16" cy="16" r="4.2"/><circle cx="7" cy="25" r="4.2"/><circle cx="25" cy="25" r="4.2"/></g></svg>`;

function CopyBlock({ code, label }: { code: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="overflow-hidden rounded-lg border" style={{ borderColor: "var(--line)", background: "var(--surface-2)" }}>
      <pre className="mono scroll-quiet max-h-40 overflow-auto whitespace-pre-wrap break-all p-3 text-[11px] leading-relaxed text-ink-2">{code}</pre>
      <div className="flex items-center justify-between border-t px-3 py-1.5" style={{ borderColor: "var(--line)" }}>
        <span className="mono text-[10px] text-ink-3">{label}</span>
        <FlipButton
          size="sm"
          variant="ghost"
          label="Copy"
          hoverLabel="Copied!"
          hover={false}
          flipped={copied}
          onClick={async () => {
            await navigator.clipboard.writeText(code).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        />
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const toast = useToast();
  const [me, setMe] = useState<Profile | null>(null);
  const [draft, setDraft] = useState<Profile | null>(null);
  const [tab, setTab] = useState<Tab>("profile");
  const [busy, setBusy] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [origin, setOrigin] = useState("https://pinout.chat");
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setOrigin(process.env.NEXT_PUBLIC_SITE_URL || window.location.origin);
    backend.getMyProfile().then((p) => {
      if (!p) return router.replace("/");
      if (!p.handle) return router.replace("/chat");
      setMe(p);
      setDraft(p);
    });
  }, [router]);

  const dirty = useMemo(() => JSON.stringify(me) !== JSON.stringify(draft), [me, draft]);

  // Escape closes settings and goes back to the board
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      router.push("/chat");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  if (!me || !draft) {
    return (
      <div className="min-h-dvh">
        <SiteNav closable closeLabel="Close settings" />
      </div>
    );
  }

  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setDraft({ ...draft, [k]: v });
  const setSocial = (k: keyof Socials, v: string) => set("socials", { ...draft.socials, [k]: v.trim() || undefined });
  const addTag = (t: string) => {
    const v = t.trim().slice(0, 16);
    if (!v || draft.stack_tags.includes(v) || draft.stack_tags.length >= 2) return;
    set("stack_tags", [...draft.stack_tags, v]);
    setTagInput("");
  };

  const save = async () => {
    setBusy(true);
    try {
      const p = await backend.updateMyProfile({
        handle: draft.handle,
        country: draft.country,
        timezone: draft.country !== me.country ? pickTimezone(draft.country!) : draft.timezone,
        status: draft.status,
        avatar_url: draft.avatar_url,
        stack_tags: draft.stack_tags,
        socials: draft.socials,
        card_theme: draft.card_theme,
      });
      setMe(p);
      setDraft(p);
      toast("Locked in.");
    } catch (e) {
      toast(e instanceof PinoutError ? e.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  };

  const profileUrl = `${origin}/u/${me.handle}`;
  const demoQs = backend.mode === "demo" ? `?pin=${me.pin}&status=${encodeURIComponent(me.status)}` : "";
  const badgeUrl = `${origin}/api/badge/${me.handle}${demoQs}`;
  const badgeAlt = `${formatPin(me.pin)} | ${me.status}`;
  const badgeHtml = `<a href="${profileUrl}"><img src="${badgeUrl}" alt="${badgeAlt}" height="24"></a>`;
  const badgeMd = `[![${badgeAlt}](${badgeUrl})](${profileUrl})`;
  const iconHtml = `<a href="${profileUrl}" title="Pinout" rel="me">${MARK_SVG}</a>`;

  return (
    <div className="min-h-dvh">
      <SiteNav closable closeLabel="Close settings" />
      <main className="mx-auto grid max-w-[980px] gap-8 px-4 py-8 md:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-3">
            <Segmented
              value={tab}
              onChange={setTab}
              options={[
                { id: "profile", label: "Profile" },
                { id: "card", label: "Card" },
                { id: "embeds", label: "Badges & Embeds" },
              ]}
            />
            {tab !== "embeds" && <FlipButton label="Save" hoverLabel="Lock it in" onClick={save} disabled={!dirty || busy} />}
          </div>

          {tab === "profile" && (
            <div className="mt-6 space-y-5">
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => file.current?.click()} aria-label="Change avatar" className="rounded-full">
                  <Avatar profile={draft} size={52} />
                </button>
                <input
                  ref={file}
                  type="file"
                  hidden
                  accept="image/png,image/jpeg,image/gif,image/webp"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      set("avatar_url", await backend.uploadAvatar(f));
                    } catch (err) {
                      toast(err instanceof PinoutError ? err.message : "Upload failed.");
                    }
                  }}
                />
                <div className="mono text-[11px] text-ink-3">{formatPin(me.pin)}</div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="s-handle">Public name</label>
                  <input id="s-handle" className="field" value={draft.handle ?? ""} maxLength={24} onChange={(e) => set("handle", e.target.value.replace(/\s/g, ""))} />
                </div>
                <div>
                  <label className="label" htmlFor="s-country">Country</label>
                  <div className="flex items-center gap-2">
                    <select id="s-country" className="field" value={draft.country ?? ""} onChange={(e) => set("country", e.target.value)}>
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>{c.name}</option>
                      ))}
                    </select>
                    <Flag code={draft.country} size={14} />
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="s-status">Status</label>
                  <select id="s-status" className="field" value={draft.status} onChange={(e) => set("status", e.target.value)}>
                    {STATUSES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="s-tags">Stack today <span className="text-ink-3">(max 2)</span></label>
                  <div className="field flex min-h-[38px] flex-wrap items-center gap-1.5 py-1.5">
                    {draft.stack_tags.map((t) => (
                      <button key={t} type="button" className="tag" onClick={() => set("stack_tags", draft.stack_tags.filter((x) => x !== t))} aria-label={`Remove ${t}`}>
                        {t} ×
                      </button>
                    ))}
                    {draft.stack_tags.length < 2 && (
                      <input
                        id="s-tags"
                        className="min-w-[80px] flex-1 bg-transparent text-[13px] outline-none"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        onKeyDown={(e) => (e.key === "Enter" || e.key === ",") && (e.preventDefault(), addTag(tagInput))}
                        placeholder="type + enter"
                        maxLength={16}
                      />
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {STACK_SUGGESTIONS.filter((s) => !draft.stack_tags.includes(s)).map((s) => (
                      <button key={s} type="button" className="tag opacity-70 hover:opacity-100" onClick={() => addTag(s)} disabled={draft.stack_tags.length >= 2}>
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <div className="label">Links</div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {SOCIALS.map((s) => (
                    <div key={s.id} className="flex items-center gap-2">
                      <span className="mono w-[70px] flex-none text-[11px] text-ink-3">{s.label}</span>
                      <input
                        className="field"
                        value={draft.socials[s.id] ?? ""}
                        onChange={(e) => setSocial(s.id, e.target.value)}
                        placeholder={s.id === "site" ? "https://" : "handle or URL"}
                        maxLength={200}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t pt-5" style={{ borderColor: "var(--line)" }}>
                <button
                  className="text-link text-[13px]"
                  onClick={async () => {
                    await backend.signOut();
                    window.location.href = "/";
                  }}
                >
                  Sign out
                </button>
              </div>
            </div>
          )}

          {tab === "card" && (
            <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => set("card_theme", t.id as CardTheme)}
                  className="pcard text-left"
                  data-theme-card={t.id}
                  style={{ boxShadow: draft.card_theme === t.id ? "0 0 0 2px var(--copper)" : "var(--shadow)" }}
                  aria-pressed={draft.card_theme === t.id}
                >
                  <div className="pcard-band" style={{ height: 18 }} />
                  <div className="px-3 py-2.5 text-[12.5px] font-medium" style={{ color: "var(--ink)" }}>
                    {t.label}
                  </div>
                </button>
              ))}
            </div>
          )}

          {tab === "embeds" && (
            <div className="mt-6 space-y-7">
              <section>
                <h3 className="text-[14px]">Pinout icon</h3>
                <p className="mt-1 text-[12.5px] text-ink-3">Sits next to your GitHub and X icons. Inherits your text color.</p>
                <div className="my-3 flex items-center gap-3 text-ink">
                  <span dangerouslySetInnerHTML={{ __html: MARK_SVG }} />
                </div>
                <CopyBlock code={iconHtml} label="HTML" />
              </section>

              <section>
                <h3 className="text-[14px]">Live badge</h3>
                <p className="mt-1 text-[12.5px] text-ink-3">Updates with your status pill. Links to your profile.</p>
                <div className="my-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/badge/${me.handle}${demoQs}`} alt={badgeAlt} height={24} />
                </div>
                <div className="space-y-2">
                  <CopyBlock code={badgeHtml} label="HTML" />
                  <CopyBlock code={badgeMd} label="MARKDOWN" />
                </div>
              </section>

              <section className="flex items-center justify-between gap-3 rounded-lg border p-4" style={{ borderColor: "var(--line)" }}>
                <div>
                  <h3 className="text-[14px]">Launch pass</h3>
                  <p className="mono mt-0.5 text-[11px] text-ink-3">{formatPin(me.pin)}</p>
                </div>
                <FlipButton
                  variant="ghost"
                  label="Share Card"
                  hoverLabel="Export PNG"
                  onClick={() => downloadLaunchPass(me).catch(() => toast("Export failed."))}
                />
              </section>
            </div>
          )}
        </div>

        <aside className="md:pt-12">
          <div className="md:sticky md:top-6">
            <ProfileCard profile={draft} presence={{ online: true, idle: false }} showProfileLink={false} />
          </div>
        </aside>
      </main>
    </div>
  );
}
