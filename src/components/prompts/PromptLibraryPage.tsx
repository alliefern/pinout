"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { backend } from "@/lib/backend";
import { toPinoutError } from "@/lib/errors";
import { categoryLabel, PROMPT_CATEGORIES } from "@/lib/promptLibrary";
import type { LibraryPrompt, Profile, PromptCategory } from "@/lib/types";
import { SiteNav } from "../SiteNav";
import { useInShell } from "../shell/ShellContext";
import { BookmarkIcon } from "../Icons";
import { Avatar, FlipButton, Segmented, useToast } from "../ui";
import { runnableApps } from "@/apps/registry";

const STUDIO_OPEN = runnableApps().some((a) => a.id === "characters");

type Sort = "copied" | "week" | "new";
type Tab = "all" | "saved" | "yours";

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
}

export function PromptLibraryPage() {
  const toast = useToast();
  const inShell = useInShell();
  const [uid, setUid] = useState<string | null>(null);
  const [prompts, setPrompts] = useState<LibraryPrompt[] | null>(null);
  const [mine, setMine] = useState<LibraryPrompt[]>([]);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [profiles, setProfiles] = useState<Map<string, Profile>>(new Map());
  const [unlisted, setUnlisted] = useState(0);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<PromptCategory | "all">("all");
  const [sort, setSort] = useState<Sort>("copied");
  const [tab, setTab] = useState<Tab>("all");
  const [busy, setBusy] = useState(false);

  const refresh = async (signedIn: string | null) => {
    const [lib, ps] = await Promise.all([backend.listLibrary(), backend.listProfiles()]);
    setPrompts(lib);
    setProfiles(new Map(ps.map((p) => [p.id, p])));
    if (signedIn) {
      const [m, s, u] = await Promise.all([backend.listMyLibrary(), backend.listSavedPromptIds(), backend.listMyUnlistedPrompts()]);
      setMine(m);
      setSaved(new Set(s));
      setUnlisted(u.length);
    }
  };

  useEffect(() => {
    backend.getUserId().then((u) => {
      setUid(u);
      refresh(u).catch(() => setPrompts([]));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = useMemo(() => {
    const base = tab === "yours" ? mine.filter((p) => p.status !== "removed") : (prompts ?? []).filter((p) => tab !== "saved" || saved.has(p.id));
    const needle = q.trim().toLowerCase();
    const list = base.filter(
      (p) => (cat === "all" || p.category === cat) && (!needle || p.title.toLowerCase().includes(needle) || p.body.toLowerCase().includes(needle)),
    );
    const live = new Map((prompts ?? []).map((p) => [p.id, p]));
    const withCounts = list.map((p) => ({ ...p, copies: live.get(p.id)?.copies ?? p.copies, copies_week: live.get(p.id)?.copies_week ?? p.copies_week }));
    return withCounts.sort((a, b) =>
      sort === "new"
        ? b.created_at.localeCompare(a.created_at)
        : sort === "week"
          ? b.copies_week - a.copies_week || b.copies - a.copies || b.created_at.localeCompare(a.created_at)
          : b.copies - a.copies || b.created_at.localeCompare(a.created_at),
    );
  }, [prompts, mine, saved, tab, q, cat, sort]);

  const addOld = async () => {
    setBusy(true);
    try {
      const old = await backend.listMyUnlistedPrompts();
      let live = 0;
      let held = 0;
      for (let i = 0; i < old.length; i += 20) {
        const r = await backend.submitToLibrary(old.slice(i, i + 20).map((m) => m.id));
        live += r.filter((x) => x.status === "live").length;
        held += r.filter((x) => x.status === "review").length;
      }
      toast(held ? `${live} added. ${held} waiting on a quick review.` : `${live} added to the library.`);
      await refresh(uid);
      setTab("yours");
    } catch (e) {
      toast(toPinoutError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const onCopy = async (p: LibraryPrompt) => {
    await copyText(p.body);
    if (uid && uid !== p.user_id) {
      void backend.recordPromptCopy(p.message_id);
      setPrompts((list) => list?.map((x) => (x.id === p.id ? { ...x, copies: x.copies + 1, copies_week: x.copies_week + 1 } : x)) ?? list);
    }
  };

  const toggleSave = async (p: LibraryPrompt) => {
    if (!uid) {
      toast("Sign in to save prompts.");
      return;
    }
    const on = !saved.has(p.id);
    setSaved((s) => {
      const n = new Set(s);
      if (on) n.add(p.id);
      else n.delete(p.id);
      return n;
    });
    try {
      await backend.setPromptSaved(p.id, on);
    } catch (e) {
      toast(toPinoutError(e).message);
    }
  };

  const edit = async (p: LibraryPrompt, patch: { category?: PromptCategory; remove?: boolean }) => {
    if (patch.remove && !window.confirm("Take this prompt out of the library? It stays in the chat.")) return;
    try {
      await backend.updateMyPrompt(p.id, patch);
      await refresh(uid);
    } catch (e) {
      toast(toPinoutError(e).message);
    }
  };

  return (
    <div className={inShell ? undefined : "min-h-dvh"}>
      {/* signed in, the shell's header and rail replace the standalone top bar */}
      {!inShell && <SiteNav back={uid ? "/chat" : "/"} closable={Boolean(uid)} closeLabel="Back to chat" closeText="Back to chat" />}
      <main className="mx-auto w-full max-w-[1040px] px-4 py-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[30px] leading-tight sm:text-[36px]">Prompt library</h1>
            <p className="mt-1.5 max-w-[520px] text-[14px] text-ink-2">
              Prompts the crew actually uses. Share one in chat with <span className="mono">/prompt</span> and it lands here after a safety check.
            </p>
          </div>
          {uid && unlisted > 0 && (
            <FlipButton variant="ghost" label={`Add my old prompts (${unlisted})`} hoverLabel="Run the check" onClick={addOld} disabled={busy} />
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search prompts"
            aria-label="Search prompts"
            className="field min-w-0 flex-1 text-[16px] sm:max-w-[320px] sm:text-[14px]"
          />
          <Segmented
            value={sort}
            onChange={setSort}
            options={[
              { id: "copied", label: "MOST COPIED" },
              { id: "week", label: "THIS WEEK" },
              { id: "new", label: "NEWEST" },
            ]}
          />
          {uid && (
            <Segmented
              value={tab}
              onChange={setTab}
              options={[
                { id: "all", label: "ALL" },
                { id: "saved", label: `SAVED${saved.size ? ` ${saved.size}` : ""}` },
                { id: "yours", label: "YOURS" },
              ]}
            />
          )}
        </div>

        <div className="lib-cats mt-3" role="tablist" aria-label="What it's for">
          {[{ id: "all" as const, label: "Everything" }, ...PROMPT_CATEGORIES].map((c) => (
            <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} className="lib-cat" data-on={cat === c.id ? "true" : undefined} onClick={() => setCat(c.id)}>
              {c.label}
            </button>
          ))}
        </div>

        {prompts === null ? (
          <div className="mt-6 grid gap-3 md:grid-cols-2">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="skeleton h-[200px] rounded-xl" />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <p className="mono py-16 text-center text-[12px] text-ink-3">
            {tab === "saved" ? "Nothing saved yet. Hit the bookmark on any prompt." : tab === "yours" ? "You haven't shared a prompt yet. Type /prompt in chat." : q || cat !== "all" ? "No prompts match that." : "No prompts yet. Be the first: type /prompt in chat."}
          </p>
        ) : (
          <div className="mt-6 grid items-start gap-3 md:grid-cols-2">
            {shown.map((p) => (
              <PromptCard
                key={p.id}
                p={p}
                author={profiles.get(p.user_id)}
                isOwn={p.user_id === uid}
                showStatus={tab === "yours"}
                saved={saved.has(p.id)}
                onCopy={() => onCopy(p)}
                onSave={() => toggleSave(p)}
                onEdit={(patch) => edit(p, patch)}
                runHref={uid && STUDIO_OPEN ? `/apps/characters?${new URLSearchParams({ prompt: p.body.slice(0, 600), lib: p.id })}` : null}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function PromptCard({
  p,
  author,
  isOwn,
  showStatus,
  saved,
  onCopy,
  onSave,
  onEdit,
  runHref,
}: {
  p: LibraryPrompt;
  author: Profile | undefined;
  isOwn: boolean;
  showStatus: boolean;
  saved: boolean;
  onCopy: () => void;
  onSave: () => void;
  onEdit: (patch: { category?: PromptCategory; remove?: boolean }) => void;
  /** "Run with Character": the studio with this prompt loaded. null when the studio isn't open here. */
  runHref: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const long = p.body.length > 420 || p.body.split("\n").length > 8;
  return (
    <article className="lib-card">
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <div className="min-w-0">
          <h2 className="text-[15.5px] leading-snug">{p.title}</h2>
          <span className="lib-tag mt-1.5">{categoryLabel(p.category)}</span>
          {showStatus && p.status && p.status !== "live" && (
            <span className="lib-status ml-1.5" data-status={p.status}>
              {p.status === "review" ? "IN REVIEW" : "REMOVED"}
            </span>
          )}
        </div>
        <button type="button" className="icon-btn h-8 w-8 flex-none" onClick={onSave} aria-pressed={saved} aria-label={saved ? "Unsave" : "Save"} title={saved ? "Saved" : "Save"}>
          <BookmarkIcon size={15} filled={saved} />
        </button>
      </div>
      {showStatus && p.status === "review" && p.review_note && <p className="lib-note mx-4 mt-2">{p.review_note} An admin will take a look.</p>}
      <pre className="lib-body" data-open={open || !long ? "true" : undefined}>{p.body}</pre>
      {long && (
        <button type="button" className="mono px-4 pb-1 text-left text-[11px] text-ink-3 hover:text-ink-2" onClick={() => setOpen((o) => !o)}>
          {open ? "Show less" : "Show all"}
        </button>
      )}
      <div className="lib-foot">
        <Link href={author?.handle ? `/u/${author.handle}` : "#"} className="flex min-w-0 items-center gap-2">
          <Avatar profile={author} size={22} />
          <span className="truncate text-[12.5px] font-medium">{author?.handle ?? "someone"}</span>
        </Link>
        <span className="mono ml-auto whitespace-nowrap text-[10.5px] text-ink-3">
          {p.copies} {p.copies === 1 ? "copy" : "copies"}
        </span>
        {isOwn && showStatus ? (
          <>
            <select
              value={p.category}
              onChange={(e) => onEdit({ category: e.target.value as PromptCategory })}
              className="lib-select"
              aria-label="Category"
            >
              {PROMPT_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <button type="button" className="text-[12px] text-ink-3 hover:text-ink-2" onClick={() => onEdit({ remove: true })}>
              Remove
            </button>
          </>
        ) : (
          <>
            {runHref && (
              <Link href={runHref} className="mono whitespace-nowrap rounded-md border px-2 text-[10.5px] leading-[26px]" style={{ borderColor: "var(--line-strong)" }}>
                Run with Character
              </Link>
            )}
            <FlipButton
              size="sm"
              variant="ghost"
              label="Copy"
              hoverLabel="Copied!"
              hover={false}
              flipped={copied}
              onClick={() => {
                onCopy();
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1600);
              }}
            />
          </>
        )}
      </div>
    </article>
  );
}
