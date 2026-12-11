"use client";

import { IntentPrefetchLink } from "@/components/IntentPrefetchLink";
import { useEffect, useRef } from "react";
import { BookOpenText, CreditCard, Gear, SignOut, UserCircle } from "@phosphor-icons/react/dist/ssr";
import { signOut } from "@/app/auth/actions";
import { PAGE_NAVIGATION } from "@/components/PageTransition";
import { ThemeToggle } from "@/components/ThemeToggle";
import { currentPlace } from "@/lib/app-shell";
import { trackProductEvent } from "@/lib/product-analytics";
import type { ShellState } from "@/lib/shell-subjects";
import { shellUpgrade } from "@/lib/shell-upgrade";
import { shellItems, type ShellLinks } from "@/components/shell/AppSidebar";
import { ShellUpgradeIcon, ShellUpgradeLink } from "@/components/shell/ShellUpgradeLink";

/**
 * Phones: a slim top bar (logo, account) and a bottom tab bar with Dashboard, Topics (topic practice), Papers and Me. Me opens a
 * sheet with everything else, so the bar never grows.
 */
export function AppTabBar({ pathname, links, state }: { pathname: string; links: ShellLinks; state: ShellState | null }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const place = currentPlace(pathname);
  const { places, yours } = shellItems(links, state?.ambassador === true);
  const tabs = places.filter((item) => item.place !== "notes");
  const inSheet = [...places.filter((item) => item.place === "notes"), ...yours];
  const meActive = place !== null && !tabs.some((item) => item.place === place);
  const openedOn = useRef(pathname);
  const open = (button: HTMLButtonElement) => {
    opener.current = button;
    openedOn.current = pathname;
    trackProductEvent("nav_click", { surface: "tabbar", item: "me" });
    sheet.current?.showModal();
  };
  const close = () => sheet.current?.close();
  // A client navigation from the sheet leaves this layout mounted: close it when the page changes.
  useEffect(() => { close(); }, [pathname]);
  // Rotating or widening past the phone layout swaps in the sidebar: the phone sheet shouldn't stay over it.
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 768px)");
    const onChange = () => { if (wide.matches) close(); };
    wide.addEventListener("change", onChange);
    return () => wide.removeEventListener("change", onChange);
  }, []);
  const label = state?.name ?? "Account";
  const upgrade = shellUpgrade(state);

  return (
    <>
      <div className="app-topbar">
        <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} className="brand" href="/dashboard" aria-label="PastPaperPrep home">
          <span className="brand-mark"><BookOpenText weight="bold" /></span><span>PastPaperPrep</span>
        </IntentPrefetchLink>
        <button type="button" className="app-topbar-account" aria-label="Open account menu" aria-haspopup="dialog" onClick={(event) => open(event.currentTarget)}>
          <span className="app-avatar" aria-hidden="true">{label.charAt(0).toUpperCase()}</span>
        </button>
      </div>
      <nav className="app-tabbar" aria-label="App tabs">
        {tabs.map((item) => (
          <IntentPrefetchLink key={item.place} transitionTypes={PAGE_NAVIGATION} href={item.href} aria-current={place === item.place ? "page" : undefined}
            onClick={() => trackProductEvent("nav_click", { surface: "tabbar", item: item.place })}>
            {item.icon}<span>{item.place === "papers" ? "Papers" : item.place === "practice" ? "Topics" : item.label}</span>
          </IntentPrefetchLink>
        ))}
        <button type="button" aria-haspopup="dialog" aria-current={meActive ? "page" : undefined} onClick={(event) => open(event.currentTarget)}>
          <UserCircle weight="bold" /><span>Me</span>
        </button>
      </nav>
      <dialog ref={sheet} className="app-me-sheet" aria-label="Me"
        onClick={(event) => { if (event.target === event.currentTarget) close(); }}
        // Back to the button that opened it, unless a link in it opened another page.
        onClose={() => {
          const button = opener.current;
          // A hidden opener (the phone bar after a resize) can't take focus; leave it with the page.
          if (openedOn.current === pathname && button?.getClientRects().length) button.focus();
        }}>
        <div className="app-me-body">
          <p className="app-me-name">{label}</p>
          {inSheet.map((item) => (
            <IntentPrefetchLink key={item.place} transitionTypes={PAGE_NAVIGATION} href={item.href} aria-current={place === item.place ? "page" : undefined}
              onClick={() => { trackProductEvent("nav_click", { surface: "me_sheet", item: item.place }); close(); }}>
              {item.icon}{item.label}
            </IntentPrefetchLink>
          ))}
          <hr />
          {upgrade ? (
            <ShellUpgradeLink upgrade={upgrade} className="app-me-upgrade" onClick={() => { trackProductEvent("nav_click", { surface: "me_sheet", item: upgrade.item }); close(); }}>
              <ShellUpgradeIcon item={upgrade.item} /><span><strong>{upgrade.title}</strong><small>{upgrade.detail}</small></span>
            </ShellUpgradeLink>
          ) : null}
          <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} href="/account" onClick={() => { trackProductEvent("nav_click", { surface: "me_sheet", item: "plan_credits" }); close(); }}><CreditCard weight="bold" />Plan &amp; credits</IntentPrefetchLink>
          <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} href="/account/security" onClick={() => { trackProductEvent("nav_click", { surface: "me_sheet", item: "settings" }); close(); }}><Gear weight="bold" />Settings</IntentPrefetchLink>
          <ThemeToggle showLabel />
          <form action={signOut} onSubmit={() => trackProductEvent("nav_click", { surface: "me_sheet", item: "sign_out" })}><button type="submit"><SignOut weight="bold" />Sign out</button></form>
          <button type="button" className="app-me-close" onClick={close}>Close</button>
        </div>
      </dialog>
    </>
  );
}
