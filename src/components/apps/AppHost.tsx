"use client";

import Link from "next/link";
import { Suspense, useContext } from "react";
import { getApp, isPrivateApp } from "@/apps/registry";
import { ShellContext } from "../shell/ShellContext";
import { AppContext } from "./AppContext";
import { lazyFor } from "./lazy";
import SoonWorkspace from "./SoonWorkspace";

/** Renders whichever app lives at /apps/<appId>. The shell supplies the sidebar. */
export function AppHost({ appId, rest }: { appId: string; rest: string[] }) {
  const shell = useContext(ShellContext);
  const app = getApp(appId, shell?.me);
  // a private app waits for the profile; everyone who isn't an admin then gets the same "no app" as a typo
  if (!app && !shell && isPrivateApp(appId)) {
    return (
      <div className="flex justify-center py-20">
        <span className="mono text-[11px] text-ink-3">warming up...</span>
      </div>
    );
  }
  if (!app) {
    return (
      <div className="mx-auto max-w-[420px] px-6 py-20 text-center">
        <h1 className="text-[22px]">No app on that pin.</h1>
        <p className="mt-2 text-[13.5px] text-ink-3">Nothing is wired to /apps/{appId}.</p>
        <Link href="/apps" className="text-link mono mt-5 inline-block text-[11px]">
          Back to the Arcade
        </Link>
      </div>
    );
  }
  const Workspace = app.status === "soon" ? SoonWorkspace : lazyFor(`${app.id}:workspace`, app.Workspace);
  return (
    <AppContext.Provider value={{ app, rest }}>
      <Suspense
        fallback={
          <div className="flex justify-center py-20">
            <span className="mono text-[11px] text-ink-3">warming up {app.name}...</span>
          </div>
        }
      >
        <Workspace />
      </Suspense>
    </AppContext.Provider>
  );
}
