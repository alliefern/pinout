"use client";

import type { ReactNode } from "react";

/**
 * The page template for single-job apps: a plain title and subtitle, the tool
 * itself above the fold (inputs, options, one generate button), then the
 * results strip and an optional examples row.
 */
export function AppToolLayout({
  title,
  subtitle,
  inputs,
  options,
  action,
  results,
  examples,
}: {
  title: string;
  subtitle: string;
  inputs: ReactNode;
  options?: ReactNode;
  action: ReactNode;
  results?: ReactNode[];
  examples?: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-[880px] px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-[28px] leading-tight sm:text-[32px]">{title}</h1>
      <p className="mt-1.5 max-w-[560px] text-[14px] text-ink-2">{subtitle}</p>

      <div className="panel mt-6 p-4 sm:p-5">
        <div className="space-y-4">{inputs}</div>
        {options && (
          <div className="mt-4 border-t pt-4" style={{ borderColor: "var(--line)" }}>
            {options}
          </div>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-3">{action}</div>
      </div>

      {results && results.length > 0 && (
        <section className="mt-8" aria-label="Results">
          <h2 className="micro mb-3">Results</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{results}</div>
        </section>
      )}

      {examples && (
        <section className="mt-10" aria-label="Examples">
          <h2 className="micro mb-3">Examples</h2>
          {examples}
        </section>
      )}
    </div>
  );
}
