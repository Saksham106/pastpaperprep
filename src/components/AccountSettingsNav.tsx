"use client";

import { ChartLineUp, CreditCard, Gear, Gift, Sparkle, type Icon } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** Progress first: it's what students come back for. Each tab has one job. */
const sections: readonly { href: string; label: string; icon: Icon; also?: readonly string[] }[] = [
  { href: "/progress", label: "Progress", icon: ChartLineUp },
  { href: "/account", label: "Plan & credits", icon: Sparkle },
  { href: "/account/billing", label: "Billing", icon: CreditCard, also: ["/account/subscription"] },
  { href: "/account/referrals", label: "Referrals", icon: Gift },
  { href: "/account/security", label: "Settings", icon: Gear, also: ["/account/password"] },
];

export function AccountSettingsNav({ activePath, email }: { activePath?: string; email?: string | null } = {}) {
  const actualPath = usePathname();
  const pathname = activePath ?? actualPath;
  const nav = useRef<HTMLElement>(null);
  // On narrow phones (or with large text) the tab row scrolls sideways: centre the current tab, so a cut-off
  // neighbour shows on either side and tells the student there is more.
  useEffect(() => {
    const row = nav.current;
    const tab = row?.querySelector<HTMLElement>('a[aria-current="page"]');
    if (!row || !tab || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft = Math.max(0, tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2);
  }, [pathname]);
  return (
    <nav ref={nav} className="account-settings-nav" aria-label="Account settings">
      {email ? <p className="account-settings-identity"><span aria-hidden="true">{email.slice(0, 1).toUpperCase()}</span><span>{email}</span></p> : null}
      {sections.map(({ href, label, icon: SectionIcon, also }) => {
        const active = pathname === href || Boolean(also?.includes(pathname));
        return <Link key={href} href={href} aria-current={active ? "page" : undefined}><SectionIcon aria-hidden="true" weight={active ? "fill" : "regular"} />{label}</Link>;
      })}
    </nav>
  );
}
