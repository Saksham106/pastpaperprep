"use client";

import { IntentPrefetchLink } from "@/components/IntentPrefetchLink";
import { useEffect, useId, useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import { BookOpenText, ChartLineUp, CreditCard, Files, Gear, House, Medal, Notebook, SidebarSimple, SignOut, Stack, Target } from "@phosphor-icons/react/dist/ssr";
import { signOut } from "@/app/auth/actions";
import { CourseIcon } from "@/components/CourseIcon";
import { PAGE_NAVIGATION } from "@/components/PageTransition";
import { ThemeToggle } from "@/components/ThemeToggle";
import { currentBank, currentPlace, type ShellPlace } from "@/lib/app-shell";
import { NOTES_HOME_HREF } from "@/lib/course-notes/visibility";
import { trackProductEvent } from "@/lib/product-analytics";
import type { ShellState } from "@/lib/shell-subjects";
import { shellUpgrade } from "@/lib/shell-upgrade";
import { saveSidebarPreference, useSidebarPreference } from "@/components/shell/shell-hints";
import { ShellUpgradeIcon, ShellUpgradeLink } from "@/components/shell/ShellUpgradeLink";

export type ShellLinks = { papersHref: string; notes: boolean; pastPapers: boolean };

type Item = { place: ShellPlace; label: string; href: string; icon: ReactNode };

/**
 * The four places, then the student's own things. New features go inside these, never as a new item (see the spec).
 * The one exception is Ambassador, shown only to accepted ambassadors (the owner's call, 2026-12-11).
 */
export function shellItems({ papersHref, notes, pastPapers }: ShellLinks, ambassador = false): { places: Item[]; yours: Item[] } {
  return {
    places: [
      { place: "home", label: "Dashboard", href: "/dashboard", icon: <House weight="bold" /> },
      { place: "practice", label: "Topic practice", href: "/practice", icon: <Target weight="bold" /> },
      ...(pastPapers ? [{ place: "papers" as const, label: "Past papers", href: papersHref, icon: <Files weight="bold" /> }] : []),
      ...(notes ? [{ place: "notes" as const, label: "Notes", href: NOTES_HOME_HREF, icon: <Notebook weight="bold" /> }] : []),
    ],
    yours: [
      { place: "progress", label: "Progress", href: "/progress", icon: <ChartLineUp weight="bold" /> },
      { place: "worksheets", label: "My worksheets", href: "/worksheets", icon: <Stack weight="bold" /> },
      ...(ambassador ? [{ place: "ambassador" as const, label: "Ambassador", href: "/ambassador/hub", icon: <Medal weight="bold" /> }] : []),
    ],
  };
}

export function AppSidebar({ pathname, workspace, links, state }: { pathname: string; workspace: boolean; links: ShellLinks; state: ShellState | null }) {
  const preference = useSidebarPreference();
  const rail = preference === "rail" || (preference === null && workspace);
  const place = currentPlace(pathname);
  const bank = currentBank(pathname);
  const { places, yours } = shellItems(links, state?.ambassador === true);
  const upgrade = shellUpgrade(state);
  const navId = useId();
  const toggle = () => saveSidebarPreference(rail ? "full" : "rail");
  // The shell mounts after hydration, so reading the platform here can't mismatch the server HTML.
  const shortcut = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘\\" : "Ctrl+\\";
  // Tablets always get the rail (CSS), whatever the saved choice.
  const track = (item: string) => trackProductEvent("nav_click", { surface: rail || !window.matchMedia("(min-width: 1100px)").matches ? "rail" : "sidebar", item });

  // ⌘\ / Ctrl+\ collapses or expands the sidebar (as in Notion). A modifier, not a bare key: WCAG 2.1.4.
  const toggleRef = useRef(toggle);
  useEffect(() => { toggleRef.current = toggle; });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "\\" || event.repeat || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      if (!window.matchMedia("(min-width: 1100px)").matches) return;
      event.preventDefault();
      toggleRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Rail names on hover/focus. Fixed to the viewport so the icon list can scroll on short screens without clipping them.
  const [tip, setTip] = useState<{ text: string; top: number; left: number; at: string } | null>(null);
  const tipAt = `${pathname}|${rail}`;
  const showTip = (event: SyntheticEvent<HTMLElement>) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-tip]");
    // Only while it is a rail (the tablet rail is CSS-only, so measure it).
    if (!target || event.currentTarget.getBoundingClientRect().width > 100) { setTip(null); return; }
    const box = target.getBoundingClientRect();
    setTip({ text: target.dataset.tip ?? "", top: box.top + box.height / 2, left: box.right + 10, at: tipAt });
  };
  const hideTip = () => setTip(null);

  const link = (item: Item) => (
    <IntentPrefetchLink key={item.place} transitionTypes={PAGE_NAVIGATION} href={item.href} className="app-nav-item" data-tip={item.label}
      aria-current={place === item.place && !(item.place === "practice" && bank && state?.subjects.some((subject) => subject.slug === bank)) ? "page" : undefined}
      onClick={() => track(item.place)}>
      {item.icon}<span className="app-nav-label">{item.label}</span>
    </IntentPrefetchLink>
  );

  return (
    <div className="app-sidebar" data-rail={rail ? "" : undefined} onPointerOver={showTip} onFocus={showTip} onPointerLeave={hideTip} onBlur={hideTip}
      onPointerDown={hideTip} onKeyDown={(event) => { if (event.key === "Escape") hideTip(); }}>
      <div className="app-sidebar-head">
        <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} className="app-brand" href="/dashboard" aria-label="PastPaperPrep home" onClick={() => track("logo")}>
          <span className="brand-mark"><BookOpenText weight="bold" /></span><span className="app-nav-label">PastPaperPrep</span>
        </IntentPrefetchLink>
        <button type="button" className="app-collapse" aria-controls={navId} aria-expanded={!rail} aria-label="Sidebar" title={`${rail ? "Expand" : "Collapse"} sidebar (${shortcut})`} onClick={toggle}>
          <SidebarSimple weight="bold" aria-hidden="true" />
        </button>
      </div>
      <nav id={navId} className="app-nav" aria-label="App" onScroll={hideTip}>
        <div className="app-nav-group">{places.map(link)}</div>
        <div className="app-nav-group"><p className="app-nav-heading">Yours</p>{yours.map(link)}</div>
        {state && state.subjects.length > 0 ? (
          <div className="app-nav-group">
            <p className="app-nav-heading">Subjects</p>
            {state.subjects.map((subject) => (
              <IntentPrefetchLink key={subject.slug} transitionTypes={PAGE_NAVIGATION} href={`/banks/${subject.slug}`} className="app-nav-item app-subject" data-subject-tone={subject.tone} data-tip={subject.name}
                aria-current={bank === subject.slug ? "page" : undefined} onClick={() => track("subject")}>
                <CourseIcon tone={subject.tone} marker={false} /><span className="app-nav-label">{subject.name}</span>
              </IntentPrefetchLink>
            ))}
          </div>
        ) : null}
      </nav>
      <div className="app-sidebar-foot">
        {upgrade ? (
          <ShellUpgradeLink upgrade={upgrade} className="app-nav-item app-upgrade" tip={upgrade.title} onClick={() => track(upgrade.item)}>
            <ShellUpgradeIcon item={upgrade.item} />
            <span className="app-nav-label app-upgrade-copy"><strong>{upgrade.title}</strong><small>{upgrade.detail}</small></span>
          </ShellUpgradeLink>
        ) : null}
        <AccountMenu name={state?.name ?? null} active={place === "account"} onPick={track} />
      </div>
      {/* A tip from before a page change or a toggle is stale: its icon has moved. */}
      {tip && tip.at === tipAt ? <span className="app-rail-tip" aria-hidden="true" style={{ top: tip.top, left: tip.left }}>{tip.text}</span> : null}
    </div>
  );
}

/** The account button: a disclosure with Plan & credits, Settings, the theme and Sign out. */
export function AccountMenu({ name, active, onPick }: { name: string | null; active: boolean; onPick: (item: string) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>(".app-account-menu a, .app-account-menu button")?.focus();
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); button.current?.focus(); } };
    const onPointerDown = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);
  const label = name ?? "Account";
  const pick = (item: string) => { onPick(item); setOpen(false); };
  return (
    <div ref={root} className="app-account">
      <button ref={button} type="button" className={`app-nav-item app-account-button${active ? " is-active" : ""}`} data-tip={label} aria-expanded={open} aria-controls={menuId} onClick={() => setOpen((value) => !value)}>
        <span className="app-avatar" aria-hidden="true">{label.charAt(0).toUpperCase()}</span><span className="app-nav-label">{label}</span>
      </button>
      <div id={menuId} className="app-account-menu" hidden={!open}>
        <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} href="/account" onClick={() => pick("plan_credits")}><CreditCard weight="bold" aria-hidden="true" />Plan &amp; credits</IntentPrefetchLink>
        <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} href="/account/security" onClick={() => pick("settings")}><Gear weight="bold" aria-hidden="true" />Settings</IntentPrefetchLink>
        <ThemeToggle showLabel />
        <form action={signOut} onSubmit={() => onPick("sign_out")}><button type="submit"><SignOut weight="bold" aria-hidden="true" />Sign out</button></form>
      </div>
    </div>
  );
}
