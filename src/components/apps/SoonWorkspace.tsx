"use client";

import Link from "next/link";
import { LockIcon } from "../Icons";
import { useCurrentApp } from "./AppContext";

/** What a `soon` app shows if someone lands on its URL. */
export default function SoonWorkspace() {
  const { app } = useCurrentApp();
  const Icon = app.icon;
  return (
    <div className="mx-auto max-w-[460px] px-6 py-16 text-center">
      <div className="soon-plate mx-auto mb-5">
        <Icon size={28} />
        <span className="soon-lock" aria-hidden="true">
          <LockIcon size={12} />
        </span>
      </div>
      <p className="micro">Soon</p>
      <h1 className="mt-1 text-[24px]">{app.name}</h1>
      <p className="mt-2 text-[14px] text-ink-2">{app.tagline}</p>
      <p className="mt-4 text-[13px] text-ink-3">Still on the bench. It&apos;ll light up here when it&apos;s wired in.</p>
      <Link href="/apps" className="text-link mono mt-6 inline-block text-[11px]">
        Back to the Arcade
      </Link>
    </div>
  );
}
