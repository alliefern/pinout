import type { ReactNode } from "react";
import { SiteNav } from "./SiteNav";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <SiteNav back="/" />
      <main className="mx-auto max-w-[620px] px-5 py-12">
        <h1 className="text-[26px]">{title}</h1>
        <p className="mono mt-1 text-[11px] text-ink-3">Last updated {updated}</p>
        <div className="mt-8 space-y-6 text-[14.5px] leading-relaxed text-ink-2 [&_h2]:mb-1.5 [&_h2]:text-[15px] [&_h2]:text-ink [&_a]:underline [&_li]:ml-4 [&_li]:list-disc">
          {children}
        </div>
      </main>
    </div>
  );
}
