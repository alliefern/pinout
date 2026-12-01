"use client";

import { useEffect, useState } from "react";
import { backend } from "@/lib/backend";
import type { Idea, Profile, Sponsor, SponsorInquiry } from "@/lib/types";
import { SiteNav } from "@/components/SiteNav";
import { Switch, useToast } from "@/components/ui";

export default function AdminPage() {
  const toast = useToast();
  const [me, setMe] = useState<Profile | null | undefined>(undefined);
  const [inquiries, setInquiries] = useState<SponsorInquiry[]>([]);
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [banned, setBanned] = useState<Profile[]>([]);

  const load = async () => {
    const [q, s, i, ps] = await Promise.all([
      backend.adminListInquiries(),
      backend.adminListSponsors(),
      backend.listIdeas(),
      backend.listProfiles(),
    ]);
    setInquiries(q);
    setSponsors(s);
    setIdeas(i.sort((a, b) => b.votes - a.votes));
    setBanned(ps.filter((p) => p.banned_at));
  };

  useEffect(() => {
    backend.getMyProfile().then((p) => {
      setMe(p);
      if (p?.is_admin) void load();
    });
  }, []);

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
      <main className="mx-auto max-w-[900px] space-y-10 px-4 py-8">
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
                    <td className={`${td} text-ink-2`}>{q.pitch}</td>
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
                      <Switch checked={s.active} label={`${s.name} live`} onChange={(v) => run(() => backend.adminSetSponsorActive(s.id, v), v ? "Live." : "Paused.")} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2 className="text-[16px]">Vote Box</h2>
          <div className="panel mt-3 divide-y" style={{ borderColor: "var(--line)" }}>
            {ideas.length === 0 && <p className="mono px-3 py-2.5 text-[11.5px] text-ink-3">No pitches yet.</p>}
            {ideas.map((i) => (
              <div key={i.id} className="flex items-center gap-3 px-3 py-2.5" style={{ borderColor: "var(--line)" }}>
                <span className="mono w-8 text-right text-[12px]">{i.votes}</span>
                <span className="pill">{i.kind}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-semibold">{i.title}</div>
                  <div className="truncate text-[12px] text-ink-3">{i.pitch}</div>
                </div>
                <button
                  className="text-link mono text-[11px]"
                  onClick={() => run(() => backend.adminSetIdeaStatus(i.id, i.status === "shipped" ? "open" : "shipped"), "Updated.")}
                >
                  {i.status === "shipped" ? "shipped ✓" : "mark shipped"}
                </button>
              </div>
            ))}
          </div>
        </section>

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
      </main>
    </div>
  );
}
