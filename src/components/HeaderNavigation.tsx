"use client";

import { IntentPrefetchLink } from "@/components/IntentPrefetchLink";
import { PAGE_NAVIGATION } from "@/components/PageTransition";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { NOTES_HOME_HREF } from "@/lib/course-notes/visibility";
import { requestPracticeMode } from "@/lib/practice-mode";
import { BOARD_CHANGE_EVENT, readRememberedBoard } from "@/lib/remembered-board";

function current(pathname: string, destination: "papers" | "predicted" | "banks" | "pricing" | "account" | "worksheets" | "dashboard" | "login" | "notes") {
  if (destination === "papers") return pathname === "/past-papers" || pathname.startsWith("/past-papers/");
  if (destination === "predicted") return pathname === "/predicted-papers" || pathname.startsWith("/predicted-papers/");
  // Topic practice lives on the course picker (/dashboard) and the banks it opens.
  if (destination === "banks") return pathname === "/dashboard" || pathname.startsWith("/banks/");
  if (destination === "pricing") return pathname === "/pricing";
  if (destination === "account") return pathname === "/account" || pathname.startsWith("/account/") || pathname === "/progress";
  if (destination === "worksheets") return pathname === "/worksheets" || pathname.startsWith("/worksheets/");
  if (destination === "notes") return pathname === NOTES_HOME_HREF || pathname.startsWith(`${NOTES_HOME_HREF}/`);
  if (destination === "login") return pathname === "/login";
  return pathname === "/dashboard";
}

export function HeaderNavigation({ authenticated, workspaceIcon, menuOpen = false, onNavigate, trailing, pastPapers = false, paperBoards = [], notes = false, predicted = false }: { authenticated: boolean; workspaceIcon: ReactNode; menuOpen?: boolean; onNavigate?: () => void; trailing?: ReactNode; pastPapers?: boolean; paperBoards?: readonly string[]; notes?: boolean; predicted?: boolean }) {
  const pathname = usePathname();
  // "Full past papers" opens the student's remembered board (set by the home tabs, pricing, banks and paper pages) when
  // that board has a past-papers hub (`paperBoards`, from pastPaperHubBoards); otherwise, and for a board without whole
  // papers yet (CBSE), the all-board index /past-papers. Re-read on each navigation, after hydration.
  const [papersHref, setPapersHref] = useState("/past-papers");
  useEffect(() => {
    const sync = () => {
      const board = readRememberedBoard();
      setPapersHref(board && paperBoards.includes(board) ? `/past-papers/${board}` : "/past-papers");
    };
    sync();
    // The page below may remember a new board after this effect runs (a board hub, a bank); follow it.
    window.addEventListener(BOARD_CHANGE_EVENT, sync);
    return () => window.removeEventListener(BOARD_CHANGE_EVENT, sync);
  }, [pathname, paperBoards]);
  return (
    <nav id="site-menu" className="site-menu" data-open={menuOpen ? "true" : "false"} aria-label="Main navigation" onClick={(event) => { if ((event.target as Element).closest("a")) onNavigate?.(); }}>
      {/* Desktop: page links sit in the bar's center column, account actions on the right. The phone menu lists both. */}
      <div className="nav-pages">
        {pastPapers && <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} className={current(pathname, "papers") ? "nav-active" : undefined} aria-current={current(pathname, "papers") ? "page" : undefined} href={papersHref}>Full past papers</IntentPrefetchLink>}
        {predicted && <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} className={current(pathname, "predicted") ? "nav-active" : undefined} aria-current={current(pathname, "predicted") ? "page" : undefined} href="/predicted-papers">Predicted papers</IntentPrefetchLink>}
        <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} className={current(pathname, "banks") ? "nav-active" : undefined} aria-current={current(pathname, "banks") ? "page" : undefined} href="/dashboard" onClick={() => requestPracticeMode("topics")}>Practice by topic</IntentPrefetchLink>
        {notes && <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} className={current(pathname, "notes") ? "nav-active" : undefined} aria-current={current(pathname, "notes") ? "page" : undefined} href={NOTES_HOME_HREF}>Notes</IntentPrefetchLink>}
        <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} className={`nav-pricing${current(pathname, "pricing") ? " nav-active" : ""}`} aria-current={current(pathname, "pricing") ? "page" : undefined} href="/pricing">Pricing</IntentPrefetchLink>
      </div>
      <div className="nav-actions">
        {authenticated && <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} className={`nav-worksheets${current(pathname, "worksheets") ? " nav-active" : ""}`} aria-current={current(pathname, "worksheets") ? "page" : undefined} href="/worksheets">My worksheets</IntentPrefetchLink>}
        <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} className={`${authenticated ? "" : "nav-login "}${current(pathname, authenticated ? "account" : "login") ? "nav-active" : ""}`.trim() || undefined} aria-current={current(pathname, authenticated ? "account" : "login") ? "page" : undefined} href={authenticated ? "/progress" : "/login?next=/pricing"}>{authenticated ? "My account" : "Log in"}</IntentPrefetchLink>
        <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION}
          className={`nav-cta${current(pathname, "dashboard") ? " nav-active" : ""}`}
          aria-current={current(pathname, "dashboard") ? "page" : undefined}
          href="/dashboard"
          title="Open question banks"
        >
          <span className="nav-cta-label">{authenticated ? "Dashboard" : "Start practising"}</span>
          {workspaceIcon}
        </IntentPrefetchLink>
        {trailing}
      </div>
    </nav>
  );
}
