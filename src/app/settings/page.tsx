"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { backend } from "@/lib/backend";
import { ACCENTS, ART_THEMES, formatPin, FOUNDING_PINS, FRAMES, SITE_URL, SOCIALS, STACK_SUGGESTIONS, STATUSES, THEMES } from "@/lib/constants";
import { PinoutError } from "@/lib/errors";
import { AVATAR_ACCEPT, headerArt } from "@/lib/image";
import { isHex, readableOn } from "@/lib/color";
import { COUNTRIES, pickTimezone } from "@/lib/time";
import type { AvatarFrame, CardTheme, Profile, ProfileAccent, Socials } from "@/lib/types";
import { ProfileCard } from "@/components/ProfileCard";
import { BadgeIcon, BrushIcon, CameraIcon, LinkIcon, SOCIAL_ICONS, UserIcon } from "@/components/Icons";
import { AboutEditor, FeaturedEditor, LinksEditor } from "@/components/profile/PageEditor";
import { TopFriendsEditor } from "@/components/profile/TopFriends";
import { applyCursor, CURSORS, cursorCss } from "@/lib/cursors";
import { SiteNav } from "@/components/SiteNav";
import { Avatar, Flag, FlipButton, useToast } from "@/components/ui";
import { downloadLaunchPass } from "@/components/chat/Onboarding";

type Tab = "profile" | "page" | "style" | "embeds";

const CHAT_ACCENTS: { label: string; hex: string | null }[] = [
  { label: "Default", hex: null },
  { label: "Rose", hex: "#e0577b" },
  { label: "Lilac", hex: "#8b6fd6" },
  { label: "Mint", hex: "#2fb98a" },
  { label: "Amber", hex: "#e8922e" },
  { label: "Graphite", hex: "#4a4f58" },
];

/** A pill that opens the system color picker. */
function ColorPill({ value, onChange, label }: { value: string | null | undefined; onChange: (hex: string) => void; label: string }) {
  const on = isHex(value);
  return (
    <label className="accent-pick color-pill" data-on={on} style={on ? { ["--pa" as string]: value! } : undefined}>
      <span className="accent-dot color-pill-dot" />
      {on ? value!.toUpperCase() : "Custom"}
      <input type="color" className="sr-only" aria-label={label} value={on ? value! : "#2f6fb0"} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

const TABS: { id: Tab; label: string; hint: string; title: string; Icon: (p: { size?: number }) => React.ReactElement }[] = [
  { id: "profile", label: "Profile", hint: "Photo, name, bio, links", title: "Your profile", Icon: UserIcon },
  { id: "page", label: "Page", hint: "Featured, links, friends, About", title: "Your page", Icon: LinkIcon },
  { id: "style", label: "Style", hint: "Frames, themes, cursor", title: "Your style", Icon: BrushIcon },
  { id: "embeds", label: "Badges & Embeds", hint: "Share your pin anywhere", title: "Badges & embeds", Icon: BadgeIcon },
];

const MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="24" height="24" fill="none" aria-label="Gone Shipping"><path d="M7 7H25M7 7V25M25 7V25M16 16V25M7 25H25" stroke="currentColor" stroke-width="2"/><g fill="currentColor"><circle cx="7" cy="7" r="4.2"/><circle cx="25" cy="7" r="4.2"/><circle cx="16" cy="16" r="4.2"/><circle cx="7" cy="25" r="4.2"/><circle cx="25" cy="25" r="4.2"/></g></svg>`;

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
  // /settings#page (from the profile's "pick your top 8" nudges) opens that tab
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (TABS.some((t) => t.id === h)) setTab(h as Tab);
  }, []);
  const [busy, setBusy] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [origin, setOrigin] = useState(SITE_URL);
  const file = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const headerFile = useRef<HTMLInputElement>(null);
  const [headerBusy, setHeaderBusy] = useState(false);
  const bgFile = useRef<HTMLInputElement>(null);
  const [bgBusy, setBgBusy] = useState(false);
  const chatBgFile = useRef<HTMLInputElement>(null);
  const [chatBgBusy, setChatBgBusy] = useState(false);
  // About box: saved copy and what's in the editor
  const [about, setAbout] = useState<string | null>(null);
  const [aboutDraft, setAboutDraft] = useState("");

  useEffect(() => {
    setOrigin(process.env.NEXT_PUBLIC_SITE_URL || window.location.origin);
    backend.getMyProfile().then((p) => {
      if (!p) return router.replace("/");
      if (!p.handle) return router.replace("/chat");
      setMe(p);
      setDraft(p);
      backend.getAboutHtml(p.id).then(
        (h) => {
          setAbout(h);
          setAboutDraft(h);
        },
        () => setAbout(""),
      );
    });
  }, [router]);

  const profileDirty = useMemo(() => JSON.stringify(me) !== JSON.stringify(draft), [me, draft]);
  const aboutDirty = about !== null && aboutDraft !== about;
  const dirty = profileDirty || aboutDirty;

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
      if (aboutDirty) {
        await backend.saveAboutHtml(aboutDraft);
        setAbout(aboutDraft);
      }
      if (!profileDirty) {
        toast("Locked in.");
        return;
      }
      const p = await backend.updateMyProfile({
        handle: draft.handle,
        country: draft.country,
        timezone: draft.country !== me.country ? pickTimezone(draft.country!) : draft.timezone,
        status: draft.status,
        avatar_url: draft.avatar_url,
        stack_tags: draft.stack_tags,
        bio: draft.bio?.trim() ? draft.bio.trim().slice(0, 200) : null,
        pronouns: draft.pronouns?.trim() ? draft.pronouns.trim().slice(0, 24) : null,
        avatar_frame: draft.avatar_frame ?? "none",
        profile_accent: draft.profile_accent ?? "blue",
        accent_color: isHex(draft.accent_color) ? draft.accent_color : null,
        chat_accent: isHex(draft.chat_accent) ? draft.chat_accent : null,
        socials: draft.socials,
        card_theme: draft.card_theme,
        cursor: draft.cursor ?? "default",
      });
      setMe(p);
      setDraft(p);
      applyCursor(p.cursor);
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
  const iconHtml = `<a href="${profileUrl}" title="Gone Shipping" rel="me">${MARK_SVG}</a>`;
  const logUrl = `${origin}/api/log/${me.handle}`;
  const logAlt = `${me.handle}'s build log on Gone Shipping`;
  const logHtml = `<a href="${profileUrl}#log"><img src="${logUrl}" alt="${logAlt}" width="480"></a>`;
  const logMd = `[![${logAlt}](${logUrl})](${profileUrl}#log)`;

  return (
    <div className="min-h-dvh">
      <SiteNav closable closeLabel="Close settings" />
      <main className="mx-auto grid max-w-[980px] gap-8 px-4 py-8 md:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <div className="settings-tabs" role="tablist" aria-label="Settings sections">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className="settings-tab"
                data-on={tab === t.id ? "true" : undefined}
                onClick={() => setTab(t.id)}
              >
                <span className="settings-tab-icon">
                  <t.Icon size={16} />
                </span>
                <span className="min-w-0 text-left">
                  <span className="block text-[13.5px] font-semibold">{t.label}</span>
                  <span className="hidden truncate text-[11.5px] text-ink-3 sm:block">{t.hint}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="mt-6 flex items-center justify-between gap-3 border-b pb-4" style={{ borderColor: "var(--line)" }}>
            <h2 className="text-[20px]">{TABS.find((t) => t.id === tab)?.title}</h2>
            {tab !== "embeds" && <FlipButton label="Save" hoverLabel="Lock it in" onClick={save} disabled={!dirty || busy} />}
          </div>

          {tab === "profile" && (
            <div className="mt-6 space-y-5">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => file.current?.click()}
                  aria-label="Change photo"
                  className="av-pick"
                  data-busy={uploading ? "true" : undefined}
                >
                  <Avatar profile={draft} size={64} />
                  <span className="av-pick-overlay" aria-hidden="true">
                    <CameraIcon size={18} />
                  </span>
                </button>
                <input
                  ref={file}
                  type="file"
                  hidden
                  accept={AVATAR_ACCEPT}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = ""; // picking the same file twice still fires
                    if (!f) return;
                    setUploading(true);
                    try {
                      const url = await backend.uploadAvatar(f);
                      // photos save on their own; no hunting for the Save button
                      const p = await backend.updateMyProfile({ avatar_url: url });
                      setMe(p);
                      setDraft((d) => (d ? { ...d, avatar_url: p.avatar_url } : d));
                      toast("New photo, who dis.");
                    } catch (err) {
                      toast(err instanceof PinoutError ? err.message : "Upload failed. Try a JPG or PNG.");
                    } finally {
                      setUploading(false);
                    }
                  }}
                />
                <div className="flex flex-col items-start gap-1">
                  <button type="button" className="text-link text-[13px]" onClick={() => file.current?.click()} disabled={uploading}>
                    {uploading ? "Uploading…" : draft.avatar_url ? "Change photo" : "Add a photo"}
                  </button>
                  {draft.avatar_url && !uploading && (
                    <button
                      type="button"
                      className="text-[12px] text-ink-3 hover:text-ink-2"
                      onClick={async () => {
                        const p = await backend.updateMyProfile({ avatar_url: null });
                        setMe(p);
                        setDraft((d) => (d ? { ...d, avatar_url: null } : d));
                      }}
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="mono ml-auto text-[11px] text-ink-3">{formatPin(me.pin)}</div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="s-handle">Public name</label>
                  <input id="s-handle" className="field" value={draft.handle ?? ""} maxLength={24} onChange={(e) => set("handle", e.target.value.replace(/\s/g, ""))} />
                </div>
                <div>
                  <label className="label" htmlFor="s-pronouns">
                    Pronouns <span className="text-ink-3">(optional)</span>
                  </label>
                  <input
                    id="s-pronouns"
                    className="field"
                    value={draft.pronouns ?? ""}
                    maxLength={24}
                    placeholder="she/her, they/them, he/him…"
                    onChange={(e) => set("pronouns", e.target.value)}
                  />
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
                <label className="label" htmlFor="s-bio">
                  Bio
                </label>
                <textarea
                  id="s-bio"
                  className="field resize-none"
                  rows={3}
                  maxLength={200}
                  value={draft.bio ?? ""}
                  onChange={(e) => set("bio", e.target.value)}
                  placeholder="What you build, what you're into. 200 characters."
                />
                <div className="mono mt-1 text-right text-[10px] text-ink-3">{(draft.bio ?? "").length}/200</div>
              </div>

              <div>
                <div className="label">Links</div>
                <p className="-mt-0.5 mb-2.5 text-[12px] text-ink-3">Only the ones you fill in show up on your profile.</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {SOCIALS.map((s) => {
                    const Icon = SOCIAL_ICONS[s.id];
                    return (
                      <div key={s.id} className={`flex items-center gap-2 ${s.id === "site" ? "sm:col-span-2" : ""}`}>
                        <span className="flex w-[104px] flex-none items-center gap-1.5 text-[12px] text-ink-2">
                          <Icon size={14} />
                          {s.label}
                        </span>
                        <input
                          className="field"
                          value={draft.socials[s.id] ?? ""}
                          onChange={(e) => setSocial(s.id, e.target.value)}
                          placeholder={s.id === "site" ? "https://your-site.com" : "username or link"}
                          maxLength={200}
                        />
                      </div>
                    );
                  })}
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

          {tab === "page" && (
            <div className="mt-6 space-y-7">
              <p className="text-[13px] text-ink-2">
                Your corner of the internet, in the order it shows on your profile. Featured, links and top friends save as you go. The About box saves with the Save button.{" "}
                <a className="text-link" href={`/u/${me.handle}`} target="_blank" rel="noopener noreferrer">
                  See your page
                </a>
              </p>
              <section>
                <h3 className="text-[14px]">Featured</h3>
                <p className="mt-0.5 mb-3 text-[12.5px] text-ink-3">Your latest YouTube video and your latest blog post, kept current for you.</p>
                <FeaturedEditor userId={me.id} />
              </section>
              <section>
                <h3 className="text-[14px]">Links</h3>
                <p className="mt-0.5 mb-3 text-[12.5px] text-ink-3">A square picture on the left, words on the right. Drag the dots to reorder. Up to 12.</p>
                <LinksEditor userId={me.id} />
              </section>
              <section>
                <h3 className="text-[14px]">Top Friends</h3>
                <p className="mt-0.5 mb-3 text-[12.5px] text-ink-3">
                  Up to 8 people for your Friend Space. Drag to rank them, if you dare. Who you follow stays private; only the people you pick here show up.
                </p>
                <TopFriendsEditor userId={me.id} />
              </section>
              <section>
                <h3 className="text-[14px]">About box</h3>
                <p className="mt-0.5 mb-3 text-[12.5px] text-ink-3">Go full 2006. Light HTML: colors, fonts, lists, a marquee if you must.</p>
                {about === null ? <div className="skeleton h-[220px] rounded-xl" /> : <AboutEditor value={aboutDraft} onChange={setAboutDraft} />}
              </section>
            </div>
          )}

          {tab === "style" && (
            <div className="mt-6 space-y-7">
              <h3 className="settings-group">Avatar</h3>
              <section>
                <h3 className="text-[14px]">Avatar frame</h3>
                <p className="mt-0.5 text-[12.5px] text-ink-3">Shows everywhere your avatar does.</p>
                <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {FRAMES.map((f) => {
                    const locked = f.foundingOnly && me.pin > FOUNDING_PINS;
                    const on = (draft.avatar_frame ?? "none") === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        disabled={locked}
                        onClick={() => set("avatar_frame", f.id as AvatarFrame)}
                        className="style-pick"
                        data-on={on}
                        aria-pressed={on}
                        title={locked ? `Founding pins only (#0001 to #${String(FOUNDING_PINS).padStart(4, "0")})` : undefined}
                      >
                        <Avatar profile={{ ...draft, avatar_frame: f.id as AvatarFrame }} size={48} animate={on} />
                        <span className="mt-1.5 text-[11.5px] font-medium">{f.label}</span>
                        {f.foundingOnly && <span className="mono text-[9px] tracking-wider" style={{ color: "var(--gold)" }}>{locked ? "FIRST 50" : "YOURS"}</span>}
                      </button>
                    );
                  })}
                </div>
              </section>

              <h3 className="settings-group">Card &amp; profile</h3>
              <section>
                <h3 className="text-[14px]">Accent</h3>
                <p className="mt-0.5 text-[12.5px] text-ink-3">Tints your stats and links on your profile page.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {ACCENTS.map((a) => {
                    const on = !isHex(draft.accent_color) && (draft.profile_accent ?? "blue") === a.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        data-accent={a.id}
                        onClick={() => setDraft({ ...draft, profile_accent: a.id as ProfileAccent, accent_color: null })}
                        className="accent-pick"
                        data-on={on}
                        aria-pressed={on}
                        aria-label={a.label}
                      >
                        <span className="accent-dot" />
                        {a.label}
                      </button>
                    );
                  })}
                  <ColorPill
                    value={draft.accent_color}
                    onChange={(hex) => setDraft({ ...draft, accent_color: hex })}
                    label="Custom profile accent"
                  />
                </div>
              </section>

              <section>
                <h3 className="text-[14px]">Header photo</h3>
                <p className="mt-0.5 text-[12.5px] text-ink-3">Sits at the top of your card and profile, fading into your card color.</p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    className="header-pick pcard"
                    data-theme-card={draft.card_theme}
                    data-art={headerArt(draft.header_url) || ART_THEMES.has(draft.card_theme) ? "true" : undefined}
                    style={headerArt(draft.header_url) ? { ["--art" as string]: headerArt(draft.header_url)! } : undefined}
                    onClick={() => headerFile.current?.click()}
                    aria-label={draft.header_url ? "Change header photo" : "Add a header photo"}
                    data-busy={headerBusy ? "true" : undefined}
                  >
                    <span className="pcard-band block h-full" />
                    <span className="header-pick-overlay" aria-hidden="true">
                      <CameraIcon size={18} />
                    </span>
                  </button>
                  <div className="flex flex-col items-start gap-1">
                    <button type="button" className="text-link text-[13px]" onClick={() => headerFile.current?.click()} disabled={headerBusy}>
                      {headerBusy ? "Uploading…" : draft.header_url ? "Change photo" : "Add a photo"}
                    </button>
                    {draft.header_url && !headerBusy && (
                      <button
                        type="button"
                        className="text-[12px] text-ink-3 hover:text-ink-2"
                        onClick={async () => {
                          const p = await backend.updateMyProfile({ header_url: null });
                          setMe(p);
                          setDraft((d) => (d ? { ...d, header_url: null } : d));
                        }}
                      >
                        Remove, use the theme
                      </button>
                    )}
                  </div>
                  <input
                    ref={headerFile}
                    type="file"
                    hidden
                    accept={AVATAR_ACCEPT}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (!f) return;
                      setHeaderBusy(true);
                      try {
                        const url = await backend.uploadHeader(f);
                        const p = await backend.updateMyProfile({ header_url: url });
                        setMe(p);
                        setDraft((d) => (d ? { ...d, header_url: p.header_url } : d));
                        toast("Header's up.");
                      } catch (err) {
                        toast(err instanceof PinoutError ? err.message : "Upload failed. Try a JPG or PNG.");
                      } finally {
                        setHeaderBusy(false);
                      }
                    }}
                  />
                </div>
              </section>

              <section>
                <h3 className="text-[14px]">Page background</h3>
                <p className="mt-0.5 text-[12.5px] text-ink-3">Fills your whole profile page, behind your card and stats.</p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    className="bg-pick"
                    style={headerArt(draft.page_bg_url) ? { ["--pbg" as string]: headerArt(draft.page_bg_url)! } : undefined}
                    data-empty={draft.page_bg_url ? undefined : "true"}
                    onClick={() => bgFile.current?.click()}
                    aria-label={draft.page_bg_url ? "Change page background" : "Add a page background"}
                    data-busy={bgBusy ? "true" : undefined}
                  >
                    <span className="bg-pick-card" aria-hidden="true" />
                    <span className="header-pick-overlay" aria-hidden="true">
                      <CameraIcon size={18} />
                    </span>
                  </button>
                  <div className="flex flex-col items-start gap-1">
                    <button type="button" className="text-link text-[13px]" onClick={() => bgFile.current?.click()} disabled={bgBusy}>
                      {bgBusy ? "Uploading…" : draft.page_bg_url ? "Change photo" : "Add a photo"}
                    </button>
                    {draft.page_bg_url && !bgBusy && (
                      <button
                        type="button"
                        className="text-[12px] text-ink-3 hover:text-ink-2"
                        onClick={async () => {
                          const p = await backend.updateMyProfile({ page_bg_url: null });
                          setMe(p);
                          setDraft((d) => (d ? { ...d, page_bg_url: null } : d));
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    ref={bgFile}
                    type="file"
                    hidden
                    accept={AVATAR_ACCEPT}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (!f) return;
                      setBgBusy(true);
                      try {
                        const url = await backend.uploadBackground(f);
                        const p = await backend.updateMyProfile({ page_bg_url: url });
                        setMe(p);
                        setDraft((d) => (d ? { ...d, page_bg_url: p.page_bg_url } : d));
                        toast("Background's up.");
                      } catch (err) {
                        toast(err instanceof PinoutError ? err.message : "Upload failed. Try a JPG or PNG.");
                      } finally {
                        setBgBusy(false);
                      }
                    }}
                  />
                </div>
              </section>

              <section>
                <h3 className="text-[14px]">Card theme</h3>
                <p className="mt-0.5 text-[12.5px] text-ink-3">Your hover card and the top of your profile.</p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => set("card_theme", t.id as CardTheme)}
                  className="pcard text-left"
                  data-theme-card={t.id}
                  data-art={ART_THEMES.has(t.id) ? "true" : undefined}
                  style={{ boxShadow: draft.card_theme === t.id ? "0 0 0 2px var(--signal)" : "var(--shadow)" }}
                  aria-pressed={draft.card_theme === t.id}
                >
                  <div className="pcard-band" style={{ height: ART_THEMES.has(t.id) ? 44 : 18 }} />
                  <div className="px-3 py-2.5 text-[12.5px] font-medium" style={{ color: "var(--ink)" }}>
                    {t.label}
                  </div>
                </button>
              ))}
            </div>
              </section>

              <h3 className="settings-group">Just for you</h3>
              <section>
                <h3 className="text-[14px]">Cursor</h3>
                <p className="mt-0.5 text-[12.5px] text-ink-3">Your mouse pointer across the site. Only you see it. Hover one to try it on.</p>
                <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-8">
                  {CURSORS.map((c) => {
                    const on = (draft.cursor ?? "default") === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => set("cursor", c.id)}
                        className="style-pick cursor-pick"
                        data-on={on}
                        aria-pressed={on}
                        style={{ cursor: cursorCss(c.id) }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- a 32px SVG from /public */}
                        {c.id === "default" ? <span className="cursor-pick-normal mono">OS</span> : <img src={`/cursors/${c.id}.svg`} alt="" />}
                        <span className="mt-1.5 text-[11.5px] font-medium">{c.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <h3 className="settings-group">Chat</h3>
              <section>
                <h3 className="text-[14px]">Chat accent</h3>
                <p className="mt-0.5 text-[12.5px] text-ink-3">Colors your own messages and highlights in the chat. Only you see it.</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {CHAT_ACCENTS.map((c) => {
                    const on = (draft.chat_accent ?? null) === c.hex;
                    return (
                      <button
                        key={c.label}
                        type="button"
                        className="accent-pick"
                        style={{ ["--pa" as string]: c.hex ?? "var(--signal)" }}
                        data-on={on}
                        aria-pressed={on}
                        onClick={() => set("chat_accent", c.hex)}
                      >
                        <span className="accent-dot" />
                        {c.label}
                      </button>
                    );
                  })}
                  <ColorPill
                    value={CHAT_ACCENTS.some((c) => c.hex === draft.chat_accent) ? null : draft.chat_accent}
                    onChange={(hex) => set("chat_accent", hex)}
                    label="Custom chat accent"
                  />
                </div>
                <div className="chat-accent-preview" style={isHex(draft.chat_accent) ? { ["--chat-accent" as string]: draft.chat_accent, ["--on-accent" as string]: readableOn(draft.chat_accent) } : undefined}>
                  <span className="bubble">morning board. what are we shipping?</span>
                  <span className="bubble bubble-mine">a tiny agent that waters my plants</span>
                </div>
              </section>
              <section>
                <h3 className="text-[14px]">Chat background</h3>
                <p className="mt-0.5 text-[12.5px] text-ink-3">A heavily faded photo behind your chat. Only you see it.</p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    className="chatbg-pick"
                    style={headerArt(draft.chat_bg_url) ? { ["--cbg" as string]: headerArt(draft.chat_bg_url)! } : undefined}
                    data-empty={draft.chat_bg_url ? undefined : "true"}
                    onClick={() => chatBgFile.current?.click()}
                    aria-label={draft.chat_bg_url ? "Change chat background" : "Add a chat background"}
                    data-busy={chatBgBusy ? "true" : undefined}
                  >
                    <span className="chatbg-pick-bubble" aria-hidden="true" />
                    <span className="chatbg-pick-bubble chatbg-pick-mine" aria-hidden="true" />
                    <span className="header-pick-overlay" aria-hidden="true">
                      <CameraIcon size={18} />
                    </span>
                  </button>
                  <div className="flex flex-col items-start gap-1">
                    <button type="button" className="text-link text-[13px]" onClick={() => chatBgFile.current?.click()} disabled={chatBgBusy}>
                      {chatBgBusy ? "Uploading…" : draft.chat_bg_url ? "Change photo" : "Add a photo"}
                    </button>
                    {draft.chat_bg_url && !chatBgBusy && (
                      <button
                        type="button"
                        className="text-[12px] text-ink-3 hover:text-ink-2"
                        onClick={async () => {
                          const p = await backend.updateMyProfile({ chat_bg_url: null });
                          setMe(p);
                          setDraft((d) => (d ? { ...d, chat_bg_url: null } : d));
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    ref={chatBgFile}
                    type="file"
                    hidden
                    accept={AVATAR_ACCEPT}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (!f) return;
                      setChatBgBusy(true);
                      try {
                        const url = await backend.uploadBackground(f);
                        const p = await backend.updateMyProfile({ chat_bg_url: url });
                        setMe(p);
                        setDraft((d) => (d ? { ...d, chat_bg_url: p.chat_bg_url } : d));
                        toast("Chat background's up.");
                      } catch (err) {
                        toast(err instanceof PinoutError ? err.message : "Upload failed. Try a JPG or PNG.");
                      } finally {
                        setChatBgBusy(false);
                      }
                    }}
                  />
                </div>
              </section>
            </div>
          )}

          {tab === "embeds" && (
            <div className="mt-6 space-y-7">
              <section>
                <h3 className="text-[14px]">Gone Shipping icon</h3>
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

              <section>
                <h3 className="text-[14px]">Build log card</h3>
                <p className="mt-1 text-[12.5px] text-ink-3">Your latest ships, feedback cards and check-ins. Updates on its own.</p>
                <div className="my-3 max-w-[480px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/log/${me.handle}`} alt={logAlt} className="h-auto w-full" />
                </div>
                <div className="space-y-2">
                  <CopyBlock code={logHtml} label="HTML" />
                  <CopyBlock code={logMd} label="MARKDOWN" />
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
