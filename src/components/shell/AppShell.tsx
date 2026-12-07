"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getApp, isPrivateApp, walletVisible } from "@/apps/registry";
import { backend } from "@/lib/backend";
import { bus } from "@/lib/bus";
import { COPY, formatPin } from "@/lib/constants";
import { isHex, readableOn } from "@/lib/color";
import { applyCursor } from "@/lib/cursors";
import type { Profile } from "@/lib/types";
import { ChatApp } from "../chat/ChatApp";
import { ReleaseNotesButton } from "../chat/ReleaseNotes";
import { GoneShippingLogo } from "../GoneShippingLogo";
import { SoundToggle, ThemeToggle } from "../HeaderToggles";
import { CloseIcon, GearIcon, LogoutIcon, MenuIcon } from "../Icons";
import { Avatar } from "../ui";
import { lazyFor } from "../apps/lazy";
import { WalletChip } from "../wallet/WalletChip";
import { WalletProvider } from "../wallet/WalletProvider";
import { BottomBar, Rail } from "./Rail";
import { InShellContext, ShellContext, toolFor, type ShellCtx } from "./ShellContext";

type Auth = { state: "loading" } | { state: "out" } | { state: "in"; me: Profile };

/** Tools a signed-out visitor can still see, standalone, without the shell. */
const PUBLIC_TOOLS = new Set(["prompts"]);

/**
 * The signed-in shell: header, Switchboard rail (bottom bar on small screens),
 * contextual sidebar and workspace. It's mounted by the (shell) route group's
 * layout, so it survives client navigation between chat, prompts and apps.
 *
 * ChatApp is mounted here once and only hidden when another tool is open. That
 * keeps the realtime connection and presence alive, so moving between chat and
 * an app never drops you off the roster or prints enter/leave notes.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const tool = toolFor(pathname);
  const [auth, setAuth] = useState<Auth>({ state: "loading" });
  const [unreadTags, setUnreadTags] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const [headerStart, setHeaderStart] = useState<HTMLElement | null>(null);
  const [headerEnd, setHeaderEnd] = useState<HTMLElement | null>(null);
  const fuseClicks = useRef<number[]>([]);

  /* ---------- boot ---------- */
  useEffect(() => {
    let alive = true;
    (async () => {
      const uid = await backend.getUserId();
      const me = uid ? await backend.getMyProfile() : null;
      if (!alive) return;
      // your cursor follows you to this device (it's saved on your profile)
      if (me) applyCursor(me.cursor);
      setAuth(me ? { state: "in", me } : { state: "out" });
    })();
    return () => {
      alive = false;
    };
  }, []);

  // signed-out visitors only get the public tools; everything else goes home
  useEffect(() => {
    if (auth.state === "out" && !(tool && PUBLIC_TOOLS.has(tool))) router.replace("/");
  }, [auth.state, tool, router]);

  // close the app drawer on navigation
  useEffect(() => setDrawer(false), [pathname]);

  const setMe = useCallback((p: Profile) => setAuth({ state: "in", me: p }), []);
  const me = auth.state === "in" ? auth.me : null;
  const chrome = Boolean(me && !me.banned_at);

  const ctx: ShellCtx | null = useMemo(
    () => (me ? { me, setMe, unreadTags, setUnreadTags, headerStart, headerEnd, tool } : null),
    [me, setMe, unreadTags, headerStart, headerEnd, tool],
  );

  const app = tool && tool !== "chat" && !PUBLIC_TOOLS.has(tool) ? getApp(tool, me) : null;
  const AppSidebar = app?.Sidebar && app.status !== "soon" ? lazyFor(`${app.id}:sidebar`, app.Sidebar) : null;

  const onLogoClick = () => {
    const t = Date.now();
    fuseClicks.current = [...fuseClicks.current.filter((x) => t - x < 2500), t];
    if (fuseClicks.current.length >= 5) {
      fuseClicks.current = [];
      bus.emit("fuse", undefined);
    }
  };

  const isPublic = Boolean(tool && PUBLIC_TOOLS.has(tool));
  const inChat = chrome && tool === "chat";
  const chatAccent = inChat && me && isHex(me.chat_accent) ? me.chat_accent! : null;
  // a private app never shows up next to anyone's name
  const presenceApp = tool === "chat" || isPrivateApp(tool) ? null : tool;

  // Public tools (the prompt library) render straight away and stay standalone for
  // signed-out visitors. Everything below keeps `children` at the same spot in the
  // tree, so a page doesn't remount when the shell's chrome appears around it.
  const blocker =
    !chrome && !isPublic ? (
      me?.banned_at ? (
        <div className="flex h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
          <GoneShippingLogo variant="navbar" size={28} />
          <p className="mono text-[12px] text-ink-2">{COPY.banned}</p>
        </div>
      ) : (
        <div className="flex h-dvh items-center justify-center">
          <span className="mono text-[11px] text-ink-3">powering up the board...</span>
        </div>
      )
    ) : null;

  return (
    <ShellContext.Provider value={ctx}>
      <InShellContext.Provider value={chrome}>
        <MaybeWallet userId={me?.id ?? null} enabled={walletVisible(me)}>
        {blocker}
        <div
          className={chrome ? `app-shell flex h-dvh flex-col ${chatAccent ? "has-chat-accent" : ""}` : undefined}
          style={
            chrome
              ? {
                  background: "var(--shell)",
                  ...(chatAccent
                    ? { ["--signal" as string]: chatAccent, ["--chat-accent" as string]: chatAccent, ["--on-accent" as string]: readableOn(chatAccent) }
                    : {}),
                }
              : undefined
          }
        >
          {chrome && me && (
            <header className="flex h-[52px] flex-none items-center gap-2 px-3 sm:px-4">
              <span ref={setHeaderStart} className="contents" />
              {AppSidebar && (
                <button className="icon-btn lg:hidden" onClick={() => setDrawer(true)} aria-label={`${app!.name} menu`}>
                  <MenuIcon />
                </button>
              )}
              <button type="button" onClick={onLogoClick} aria-label="Gone Shipping" className="select-none">
                {/* the full wordmark doesn't fit next to the header's buttons on narrow phones */}
                <GoneShippingLogo variant="navbar" size={26} className="max-[399px]:hidden" />
                <GoneShippingLogo variant="favicon" size={30} className="min-[400px]:hidden" />
              </button>
              {backend.mode === "demo" && (
                <span
                  className="mono ml-1 hidden rounded border px-1.5 text-[9.5px] leading-[16px] text-ink-3 sm:inline"
                  style={{ borderColor: "var(--line)" }}
                  title="Running on a local demo board until the database is connected"
                >
                  DEMO
                </span>
              )}
              <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
                <WalletChip active={tool === "wallet"} />
                <SoundToggle />
                <span className="sm:mx-1">
                  <ThemeToggle />
                </span>
                <span ref={setHeaderEnd} className="contents" />
                {me.is_admin && (
                  <Link href="/admin" className="text-link mono hidden px-1.5 text-[10.5px] sm:inline">
                    admin
                  </Link>
                )}
                <ReleaseNotesButton />
                <Link href="/settings" className="icon-btn" aria-label="Profile settings" data-tip="Settings">
                  <GearIcon />
                </Link>
                <button
                  type="button"
                  className="logout-btn"
                  aria-label="Log out"
                  onClick={async () => {
                    await backend.signOut();
                    router.replace("/");
                  }}
                >
                  <LogoutIcon size={15} />
                  <span className="hidden sm:inline">Log out</span>
                </button>
                <Link href={`/u/${me.handle ?? ""}`} className="ml-1 flex items-center gap-2 rounded-full" aria-label="Your profile">
                  <Avatar profile={me} size={26} />
                  <span className="mono hidden text-[10.5px] text-ink-3 md:inline">{formatPin(me.pin)}</span>
                </Link>
              </div>
            </header>
          )}

          <div className={chrome ? "flex min-h-0 flex-1" : undefined}>
            {chrome && <Rail tool={tool} unreadInChat={!inChat && unreadTags > 0} />}

            {/* chat stays mounted; it's only hidden while another tool is open */}
            {chrome && (
              <div className={inChat ? "flex min-h-0 min-w-0 flex-1" : "hidden"}>
                <ChatApp active={inChat} presenceApp={presenceApp} />
              </div>
            )}

            <div className={chrome ? (inChat ? "hidden" : "flex min-h-0 min-w-0 flex-1") : undefined}>
              {chrome && AppSidebar && (
                <aside className="scroll-quiet hidden w-[248px] flex-none overflow-y-auto lg:block" aria-label={`${app!.name} sidebar`}>
                  <Suspense fallback={null}>
                    <AppSidebar />
                  </Suspense>
                </aside>
              )}
              <main
                className={chrome ? "workspace scroll-quiet relative min-w-0 flex-1 overflow-y-auto border-t lg:rounded-t-[14px] lg:border-x" : undefined}
                style={chrome ? { borderColor: "var(--line-strong)", boxShadow: "var(--panel-shadow)" } : undefined}
              >
                {chrome || isPublic ? children : null}
              </main>
            </div>
          </div>

          {chrome && <BottomBar tool={tool} unreadInChat={!inChat && unreadTags > 0} />}

          {/* app sidebar drawer on small screens */}
          {chrome && drawer && AppSidebar && (
            <>
              <div className="scrim lg:hidden" onClick={() => setDrawer(false)} />
              <div
                className="fixed inset-y-0 left-0 z-[61] w-[280px] max-w-[85vw] overflow-y-auto border-r bg-[var(--shell)] lg:hidden"
                style={{ borderColor: "var(--line)", animation: "fade-in .15s ease" }}
              >
                <div className="flex justify-end p-2">
                  <button className="icon-btn" onClick={() => setDrawer(false)} aria-label="Close">
                    <CloseIcon />
                  </button>
                </div>
                <Suspense fallback={null}>
                  <AppSidebar />
                </Suspense>
              </div>
            </>
          )}
        </div>
        </MaybeWallet>
      </InShellContext.Provider>
    </ShellContext.Provider>
  );
}

/** The wallet only exists for signed-in people; signed-out visitors (the public prompt library) skip it. */
function MaybeWallet({ userId, enabled, children }: { userId: string | null; enabled: boolean; children: ReactNode }) {
  return userId ? (
    <WalletProvider userId={userId} enabled={enabled}>
      {children}
    </WalletProvider>
  ) : (
    <>{children}</>
  );
}
