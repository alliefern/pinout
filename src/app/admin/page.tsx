"use client";

import { useEffect, useMemo, useState } from "react";
import { backend } from "@/lib/backend";
import { toPinoutError } from "@/lib/errors";
import type { AdminDigest, AdminNote, BreakerEvent, Idea, LibraryPrompt, Message, Profile, Room, Sponsor, SponsorInquiry } from "@/lib/types";
import { SiteNav } from "@/components/SiteNav";
import { Avatar, Switch, useToast } from "@/components/ui";
import { TrashIcon } from "@/components/Icons";
import { SignupsChart } from "@/components/admin/SignupsChart";
import { GrantCredits } from "@/components/admin/GrantCredits";
import Link from "next/link";
import { APPS } from "@/apps/registry";

const PRIVATE_APPS = APPS.filter((a) => a.status === "private");

const DAY = 86_400_000;

const PACKAGE_LABEL: Record<string, string> = { launch_week: "Launch Week · $49", signal: "Signal · $149/mo", mainboard: "Mainboard · $399/mo" };

function ago(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h}h` : `${Math.round(h / 24)}d`;
}

const BREAKER_LABEL: Record<string, string> = {
  rate_limit: "rate limit",
  duplicate: "duplicate",
  link_spam: "link spam",
  nsfw: "NSFW blocked",
  bad_type: "bad file",
  too_large: "file too big",
  removed: "removed",
  banned: "banned",
  unbanned: "unbanned",
};

function Column({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="panel flex min-h-[260px] flex-col overflow-hidden">
      <header className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: "var(--line)" }}>
        <h2 className="text-[14px]">{title}</h2>
        {count !== undefined && <span className="mono text-[11px] text-ink-3">{count}</span>}
      </header>
      <div className="scroll-quiet max-h-[520px] flex-1 overflow-y-auto">{children}</div>
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="px-4 py-6 text-[12.5px] text-ink-3">{children}</p>;

export default function AdminPage() {
  const toast = useToast();
  const [me, setMe] = useState<Profile | null | undefined>(undefined);
  const [inquiries, setInquiries] = useState<SponsorInquiry[]>([]);
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [banned, setBanned] = useState<Profile[]>([]);
  const [people, setPeople] = useState<Map<string, Profile>>(new Map());
  const [rooms, setRooms] = useState<Room[]>([]);
  const [notes, setNotes] = useState<AdminNote[]>([]);
  const [breakers, setBreakers] = useState<BreakerEvent[]>([]);
  const [mentions, setMentions] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [digest, setDigest] = useState<AdminDigest | null>(null);
  const [digesting, setDigesting] = useState(false);
  const [signupTimes, setSignupTimes] = useState<string[]>([]);
  const [promptQueue, setPromptQueue] = useState<LibraryPrompt[]>([]);

  const load = async (handle = me?.handle) => {
    backend.adminSignupTimes().then(setSignupTimes).catch(() => {});
    backend.adminListPromptReview().then(setPromptQueue).catch(() => {});
    const [q, s, i, ps, rs, ns, bs, ms] = await Promise.all([
      backend.adminListInquiries(),
      backend.adminListSponsors(),
      backend.listIdeas(),
      backend.listProfiles(),
      backend.listRooms(),
      backend.adminListNotes(),
      backend.adminListBreakers(),
      handle ? backend.adminListMentions(handle) : Promise.resolve([] as Message[]),
    ]);
    setInquiries(q);
    setSponsors(s);
    setIdeas(i.sort((a, b) => Number(a.status === "shipped") - Number(b.status === "shipped") || b.votes - a.votes));
    setBanned(ps.filter((p) => p.banned_at));
    setPeople(new Map(ps.map((p) => [p.id, p])));
    setRooms(rs);
    setNotes(ns);
    setBreakers(bs);
    setMentions(ms);
  };

  useEffect(() => {
    backend.getMyProfile().then((p) => {
      setMe(p);
      if (p?.is_admin) void load(p.handle);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const roomSlug = useMemo(() => new Map(rooms.map((r) => [r.id, r.slug])), [rooms]);
  const fresh = (iso: string) => Date.now() - new Date(iso).getTime() < DAY;

  const addNote = async () => {
    const body = draft.trim();
    if (!body) return;
    try {
      const n = await backend.adminAddNote(body, null);
      setNotes((list) => [n, ...list]);
      setDraft("");
    } catch (e) {
      toast(toPinoutError(e).message);
    }
  };

  const sumUp = async () => {
    setDigesting(true);
    try {
      setDigest(await backend.adminDigest());
    } catch (e) {
      toast(toPinoutError(e).message);
    } finally {
      setDigesting(false);
    }
  };

  const run = async (fn: () => Promise<void>, ok: string) => {
    try {
      await fn();
      toast(ok);
      await load();
    } catch {
      toast("That didn't work.");
    }
  };

  if (me === undefined) return <div className="min-h-dvh"><SiteNav closable closeLabel="Close admin" /></div>;
  if (!me?.is_admin) {
    return (
      <div className="min-h-dvh">
        <SiteNav closable closeLabel="Close admin" />
        <p className="mono py-24 text-center text-[12px] text-ink-3">Admins only.</p>
      </div>
    );
  }

  const td = "px-3 py-2.5 align-top";
  return (
    <div className="min-h-dvh">
      <SiteNav closable closeLabel="Close admin" />
      <main className="mx-auto max-w-[1280px] space-y-8 px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[22px]">Dashboard</h1>
          <button type="button" className="sumup" data-quiet={digesting ? "true" : undefined} onClick={sumUp} disabled={digesting}>
            {digesting ? "Summing up…" : "Sum up the last 24 hours"}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { n: notes.filter((x) => fresh(x.created_at)).length, label: "notes today" },
            { n: mentions.length, label: "tagged you this week" },
            { n: ideas.filter((i) => i.status === "open").length, label: "open ideas" },
            { n: breakers.filter((b) => fresh(b.created_at)).length, label: "breakers tripped today" },
          ].map((t) => (
            <div key={t.label} className="stat-tile px-4 py-3">
              <div className="display text-[26px] leading-none">{t.n}</div>
              <div className="mt-1.5 text-[12px] text-ink-3">{t.label}</div>
            </div>
          ))}
        </div>

        <SignupsChart times={signupTimes} />

        {digest && (
          <section className="panel p-5">
            {digest.empty ? (
              <p className="text-[14px] text-ink-2">Nothing to sum up. No notes, tags, breakers or posts in the last 24 hours.</p>
            ) : (
              <>
                <h2 className="text-[17px]">{digest.headline}</h2>
                {digest.pulse && <p className="mt-1.5 text-[13.5px] text-ink-2">{digest.pulse}</p>}
                <div className="mt-5 grid gap-6 md:grid-cols-3">
                  {[
                    { title: "From your notes", items: digest.from_notes },
                    { title: "Needs you", items: digest.needs_you },
                    { title: "Breakers", items: digest.breakers },
                  ].map((g) => (
                    <div key={g.title}>
                      <h3 className="text-[13px]">{g.title}</h3>
                      {g.items.length ? (
                        <ul className="mt-2 space-y-1.5">
                          {g.items.map((it, i) => (
                            <li key={i} className="digest-item text-[13px] leading-[1.5] text-ink-2">
                              {it}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-[12.5px] text-ink-3">Nothing here.</p>
                      )}
                    </div>
                  ))}
                </div>
                <p className="mono mt-5 text-[10.5px] text-ink-3">
                  {digest.ai ? "summarized by Claude" : "AI summary unavailable, so here’s the raw rundown"}
                </p>
              </>
            )}
          </section>
        )}

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Column title="Notes" count={notes.length}>
            <form
              className="border-b p-3"
              style={{ borderColor: "var(--line)" }}
              onSubmit={(e) => {
                e.preventDefault();
                void addNote();
              }}
            >
              <textarea
                className="field min-h-[64px] resize-none text-[13px]"
                placeholder="Or type /note in chat"
                value={draft}
                maxLength={2000}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void addNote();
                }}
              />
              {draft.trim() && (
                <div className="mt-2 flex justify-end">
                  <button type="submit" className="flip flip-primary flip-sm">
                    <span className="flip-track"><span>Save note</span><span>Noted</span></span>
                  </button>
                </div>
              )}
            </form>
            {notes.length === 0 && <Empty>Type /note anything in chat and it lands here. Only you can see it.</Empty>}
            {notes.map((n) => (
              <div key={n.id} className="admin-row group flex gap-2.5 px-4 py-3" data-done={n.done ? "true" : undefined}>
                <input
                  type="checkbox"
                  className="mt-[3px] flex-none accent-[var(--signal)]"
                  checked={n.done}
                  aria-label={n.done ? "Mark not done" : "Mark done"}
                  onChange={async (e) => {
                    const done = e.target.checked;
                    setNotes((list) => list.map((x) => (x.id === n.id ? { ...x, done } : x)));
                    await backend.adminSetNoteDone(n.id, done).catch(() => toast("That didn't save."));
                  }}
                />
                <div className="min-w-0 flex-1">
                  <p className="note-body whitespace-pre-wrap break-words text-[13px] leading-[1.5]">{n.body}</p>
                  <div className="mono mt-1 text-[10.5px] text-ink-3">
                    {ago(n.created_at)}
                    {n.room_id && roomSlug.get(n.room_id) ? ` · #${roomSlug.get(n.room_id)}` : ""}
                  </div>
                </div>
                <button
                  className="icon-btn h-6 w-6 flex-none opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  aria-label="Delete note"
                  onClick={async () => {
                    setNotes((list) => list.filter((x) => x.id !== n.id));
                    await backend.adminDeleteNote(n.id).catch(() => toast("That didn't delete."));
                  }}
                >
                  <TrashIcon size={13} />
                </button>
              </div>
            ))}
          </Column>

          <Column title="Tagged you" count={mentions.length}>
            {mentions.length === 0 && <Empty>Nobody has tagged @{me.handle} this week.</Empty>}
            {mentions.map((m) => {
              const who = people.get(m.user_id);
              return (
                <div key={m.id} className="admin-row flex gap-2.5 px-4 py-3">
                  <Avatar profile={who} size={24} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-[12.5px] font-semibold">{who?.handle ?? "someone"}</span>
                      <span className="mono text-[10.5px] text-ink-3">
                        #{roomSlug.get(m.room_id) ?? "room"} · {ago(m.created_at)}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-4 break-words text-[13px] leading-[1.5] text-ink-2">{m.body}</p>
                  </div>
                </div>
              );
            })}
          </Column>

          <Column title="Vote Box" count={ideas.filter((i) => i.status === "open").length}>
            {ideas.length === 0 && <Empty>No pitches yet.</Empty>}
            {ideas.map((i) => (
              <div key={i.id} className="admin-row flex items-start gap-3 px-4 py-3" data-done={i.status === "shipped" ? "true" : undefined}>
                <span className="mono w-6 flex-none pt-0.5 text-right text-[12px]">{i.votes}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-semibold">{i.title}</div>
                  <div className="text-[12px] text-ink-3">{i.pitch}</div>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="mono text-[10.5px] text-ink-3">
                      {i.kind} · {people.get(i.user_id)?.handle ?? "someone"} · {ago(i.created_at)}
                    </span>
                    <button
                      className="text-link mono ml-auto text-[10.5px]"
                      onClick={() => run(() => backend.adminSetIdeaStatus(i.id, i.status === "shipped" ? "open" : "shipped"), "Updated.")}
                    >
                      {i.status === "shipped" ? "shipped ✓" : "mark shipped"}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </Column>

          <Column title="Breakers" count={breakers.length}>
            {breakers.length === 0 && <Empty>No tripped breakers. Clean board.</Empty>}
            {breakers.map((b) => {
              const who = b.user_id ? people.get(b.user_id) : undefined;
              const detail = String(b.detail?.excerpt ?? b.detail?.name ?? "");
              return (
                <div key={b.id} className="admin-row px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="breaker-chip" data-kind={b.kind}>
                      {BREAKER_LABEL[b.kind] ?? b.kind.replace(/_/g, " ")}
                    </span>
                    <span className="truncate text-[12.5px] font-semibold">{who?.handle ?? "unknown"}</span>
                    <span className="mono ml-auto flex-none text-[10.5px] text-ink-3">{ago(b.created_at)}</span>
                  </div>
                  {detail && <p className="mt-1 line-clamp-2 break-words text-[12.5px] text-ink-3">{detail}</p>}
                </div>
              );
            })}
          </Column>
        </div>

        <div className="grid gap-8 lg:grid-cols-2">
        <section>
          <h2 className="text-[16px]">Sponsor inquiries</h2>
          <div className="panel mt-3 overflow-x-auto">
            <table className="w-full text-[13px]">
              <tbody>
                {inquiries.length === 0 && (
                  <tr><td className={`${td} mono text-[11.5px] text-ink-3`}>Nothing in the queue.</td></tr>
                )}
                {inquiries.map((q) => (
                  <tr key={q.id} className="border-t first:border-t-0" style={{ borderColor: "var(--line)" }}>
                    <td className={td}>
                      <div className="font-semibold">{q.tool_name}</div>
                      <a className="text-link mono text-[11px]" href={q.url} target="_blank" rel="noopener noreferrer">{q.url}</a>
                    </td>
                    <td className={`${td} text-ink-2`}>
                      {q.package && <span className="pill mb-1 inline-flex">{PACKAGE_LABEL[q.package] ?? q.package}</span>}
                      <div>{q.pitch}</div>
                      {q.notes && <div className="mt-1 text-[12px] text-ink-3">{q.notes}</div>}
                    </td>
                    <td className={`${td} mono text-[11px]`}>{q.email}</td>
                    <td className={`${td} text-right`}>
                      {q.status === "new" ? (
                        <button className="flip flip-primary flip-sm" onClick={() => run(() => backend.adminApproveInquiry(q.id), "Approved and live.")}>
                          <span className="flip-track"><span>Approve</span><span>Go live</span></span>
                        </button>
                      ) : (
                        <span className="pill">{q.status}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2 className="text-[16px]">Sponsors</h2>
          <div className="panel mt-3 overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="micro text-left">
                  <th className={td}>Tool</th>
                  <th className={td}>Impressions</th>
                  <th className={td}>Clicks</th>
                  <th className={td}>CTR</th>
                  <th className={td}>Homepage</th>
                  <th className={td}>Live</th>
                </tr>
              </thead>
              <tbody>
                {sponsors.map((s) => (
                  <tr key={s.id} className="border-t" style={{ borderColor: "var(--line)" }}>
                    <td className={td}>
                      <div className="font-semibold">{s.name}</div>
                      <div className="text-[12px] text-ink-3">{s.description}</div>
                    </td>
                    <td className={`${td} mono`}>{s.impressions}</td>
                    <td className={`${td} mono`}>{s.clicks}</td>
                    <td className={`${td} mono`}>{s.impressions ? ((s.clicks / s.impressions) * 100).toFixed(1) + "%" : "--"}</td>
                    <td className={td}>
                      <Switch
                        checked={Boolean(s.featured)}
                        label={`${s.name} on the homepage`}
                        onChange={(v) => run(() => backend.adminSetSponsorFeatured(s.id, v), v ? "Named on the homepage." : "Off the homepage.")}
                      />
                    </td>
                    <td className={td}>
                      <Switch checked={s.active} label={`${s.name} live`} onChange={(v) => run(() => backend.adminSetSponsorActive(s.id, v), v ? "Live." : "Paused.")} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2 className="text-[16px]">Prompt review</h2>
          <p className="mt-1 text-[12.5px] text-ink-3">Prompts the safety check held back. Nothing here is public until you approve it.</p>
          <div className="panel mt-3 divide-y" style={{ borderColor: "var(--line)" }}>
            {promptQueue.length === 0 && <p className="mono px-3 py-2.5 text-[11.5px] text-ink-3">Queue&apos;s empty.</p>}
            {promptQueue.map((p) => (
              <div key={p.id} className="px-3 py-3" style={{ borderColor: "var(--line)" }}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-[13.5px] font-semibold">{p.title}</span>
                  <span className="mono text-[11px] text-ink-3">
                    {people.get(p.user_id)?.handle ?? "someone"} · {p.category}
                  </span>
                </div>
                {p.review_note && <p className="mt-1 text-[12.5px] text-ink-2">Why: {p.review_note}</p>}
                <pre className="mono mt-2 max-h-[200px] overflow-auto whitespace-pre-wrap break-words rounded-md p-2.5 text-[11.5px]" style={{ background: "var(--surface-2)" }}>
                  {p.body}
                </pre>
                <div className="mt-2 flex gap-4">
                  <button className="text-link mono text-[11px]" onClick={() => run(() => backend.adminReviewPrompt(p.id, "live"), "Approved. It's in the library.")}>
                    approve
                  </button>
                  <button className="text-link mono text-[11px]" onClick={() => run(() => backend.adminReviewPrompt(p.id, "removed"), "Removed. The chat message stays.")}>
                    remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {PRIVATE_APPS.length > 0 && (
          <section>
            <h2 className="text-[16px]">Private apps</h2>
            <p className="mt-1 text-[12.5px] text-ink-3">Admins only. Members can&apos;t see these anywhere, and nothing in them can be dropped to chat.</p>
            <div className="panel mt-3 divide-y" style={{ borderColor: "var(--line)" }}>
              {PRIVATE_APPS.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-3 px-3 py-2.5" style={{ borderColor: "var(--line)" }}>
                  <span className="min-w-0 text-[13px]">
                    {a.name} <span className="text-ink-3">· {a.tagline}</span>
                  </span>
                  <Link href={`/apps/${a.id}`} className="text-link mono shrink-0 px-1 py-2 text-[11px]">
                    open
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}

        <GrantCredits people={people} />

        <section>
          <h2 className="text-[16px]">Banned</h2>
          <div className="panel mt-3 divide-y" style={{ borderColor: "var(--line)" }}>
            {banned.length === 0 && <p className="mono px-3 py-2.5 text-[11.5px] text-ink-3">Nobody. Clean board.</p>}
            {banned.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-3 py-2.5" style={{ borderColor: "var(--line)" }}>
                <span className="text-[13px]">{p.handle}</span>
                <button className="text-link mono text-[11px]" onClick={() => run(() => backend.adminBanUser(p.id, false), "Unbanned.")}>
                  unban
                </button>
              </div>
            ))}
          </div>
        </section>
        </div>
      </main>
    </div>
  );
}
