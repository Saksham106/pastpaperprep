"use client";

import { ChartLineUp, CreditCard, Gear, Gift, Sparkle, type Icon } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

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
  return (
    <nav className="account-settings-nav" aria-label="Account settings">
      {email ? <p className="account-settings-identity"><span aria-hidden="true">{email.slice(0, 1).toUpperCase()}</span><span>{email}</span></p> : null}
      {sections.map(({ href, label, icon: SectionIcon, also }) => {
        const active = pathname === href || Boolean(also?.includes(pathname));
        return <Link key={href} href={href} aria-current={active ? "page" : undefined}><SectionIcon aria-hidden="true" weight={active ? "fill" : "regular"} />{label}</Link>;
      })}
    </nav>
  );
}
