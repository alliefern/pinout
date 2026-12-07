"use client";

import Link from "next/link";
import { arcadeApps, fromCredits } from "@/apps/registry";
import { SHELVES, type AppManifest } from "@/apps/types";
import { LockIcon } from "../Icons";

function StateTag({ app }: { app: AppManifest }) {
  if (app.status === "soon")
    return (
      <span className="arcade-state" data-state="soon">
        <LockIcon size={10} /> Soon
      </span>
    );
  return (
    <span className="arcade-state" data-state={app.status}>
      <span className="led" data-on="true" aria-hidden="true" />
      {app.status === "live" ? "Live" : app.status === "beta" ? "Beta" : "Dev"}
    </span>
  );
}

function Tile({ app }: { app: AppManifest }) {
  const from = fromCredits(app);
  const locked = app.status === "soon";
  const Icon = app.icon;
  return (
    <Link
      href={`/apps/${app.id}`}
      className="arcade-tile"
      data-locked={locked ? "true" : undefined}
      aria-label={`${app.name}. ${app.tagline}${locked ? " Coming soon." : ""}`}
    >
      <span className="arcade-preview">
        {/* already a small webp, so it skips the image optimizer */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/apps/${app.id}/tile.webp`} alt="" width={640} height={400} loading="lazy" />
        {app.badge && <span className="arcade-badge mono">{app.badge.toUpperCase()}</span>}
      </span>
      <span className="flex items-start gap-2.5 px-3.5 pb-3.5 pt-3">
        <span className="arcade-icon" aria-hidden="true">
          <Icon size={15} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold">{app.name}</span>
          <span className="mt-0.5 block text-[12.5px] leading-snug text-ink-3">{app.tagline}</span>
          <span className="mt-2.5 flex items-center gap-2">
            <StateTag app={app} />
            {from !== null && (
              <span className="mono text-[10px] text-ink-3">
                from {from} credit{from === 1 ? "" : "s"}
              </span>
            )}
          </span>
        </span>
      </span>
    </Link>
  );
}

/** /apps: every app on the registry, grouped into shelves. */
export function Arcade() {
  const apps = arcadeApps();
  return (
    <div className="mx-auto w-full max-w-[1080px] px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-[30px] leading-tight sm:text-[36px]">Arcade</h1>
      <p className="mt-1.5 max-w-[560px] text-[14px] text-ink-2">
        Small tools that each do one job. Same login, same library, one credit wallet for all of them.
      </p>
      {SHELVES.map((shelf) => {
        const list = apps
          .filter((a) => a.shelf === shelf.id)
          .sort((a, b) => Number(a.status === "soon") - Number(b.status === "soon"));
        if (!list.length) return null;
        return (
          <section key={shelf.id} className="mt-9" aria-labelledby={`shelf-${shelf.id}`}>
            <h2 id={`shelf-${shelf.id}`} className="micro mb-3">
              {shelf.label}
            </h2>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((a) => (
                <Tile key={a.id} app={a} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
