"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { IntentPrefetchLink } from "@/components/IntentPrefetchLink";
import { isAppPage, isWorkspacePage } from "@/lib/app-shell";
import { AppSidebar, type ShellLinks } from "@/components/shell/AppSidebar";
import { AppTabBar } from "@/components/shell/AppTabBar";
import { useSignedInHint } from "@/components/shell/shell-hints";
import { forgetShellState, useShellState } from "@/components/shell/shell-state";
import { usePapersHref } from "@/components/shell/usePapersHref";

/** The app's footer: one quiet line instead of the marketing footer (hidden in the shell by app-shell.css). */
function AppFooter() {
  return (
    <footer className="app-footer">
      <span>PastPaperPrep</span>
      <nav aria-label="Policies">
        <IntentPrefetchLink href="/terms">Terms</IntentPrefetchLink>
        <IntentPrefetchLink href="/privacy">Privacy</IntentPrefetchLink>
        <IntentPrefetchLink href="/refund-policy">Refunds</IntentPrefetchLink>
        <a href="mailto:hello@pastpaperprep.com">hello@pastpaperprep.com</a>
      </nav>
    </footer>
  );
}

/**
 * Wraps the page in the signed-in app shell on app pages (src/lib/app-shell.ts). The wrapper's data attributes are
 * known at render time (the route), so CSS reserves the sidebar's space before paint for signed-in visitors only
 * (`html[data-session="1"]`). The sidebar itself mounts after hydration and only for them: guests and crawlers get
 * exactly today's markup and header.
 */
export function SiteFrame({ children, pastPapers = false, paperBoards = [], notes = false }: { children: ReactNode; pastPapers?: boolean; paperBoards?: readonly string[]; notes?: boolean }) {
  const pathname = usePathname() ?? "";
  const app = isAppPage(pathname);
  const signedIn = useSignedInHint();
  const hadSession = useRef(false);
  const shell = app && signedIn;
  const state = useShellState(shell, pathname);
  // Signed out (in this tab or another): forget the cached name and subjects.
  useEffect(() => { if (!signedIn && hadSession.current) forgetShellState(); if (signedIn) hadSession.current = true; }, [signedIn]);
  const papersHref = usePapersHref(pathname, paperBoards);
  const links: ShellLinks = { papersHref, notes, pastPapers };
  return (
    <div className="site-frame" data-app={app ? "" : undefined} data-workspace={app && isWorkspacePage(pathname) ? "" : undefined}>
      {shell ? <>
        <a className="app-skip-link" href="#main-content">Skip to content</a>
        <AppSidebar pathname={pathname} workspace={isWorkspacePage(pathname)} links={links} state={state} />
        <AppTabBar pathname={pathname} links={links} state={state} />
      </> : null}
      {children}
      {shell ? <AppFooter /> : null}
    </div>
  );
}
