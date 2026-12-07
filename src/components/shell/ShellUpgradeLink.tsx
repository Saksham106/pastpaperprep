"use client";

import type { ReactNode } from "react";
import { ChatCircleDots, EnvelopeSimple, PlusCircle, Sparkle } from "@phosphor-icons/react/dist/ssr";
import { IntentPrefetchLink } from "@/components/IntentPrefetchLink";
import { PAGE_NAVIGATION } from "@/components/PageTransition";
import type { ShellUpgrade } from "@/lib/shell-upgrade";

export function ShellUpgradeIcon({ item }: { item: ShellUpgrade["item"] }) {
  if (item === "upgrade") return <Sparkle weight="fill" />;
  if (item === "ask_subject") return <EnvelopeSimple weight="bold" />;
  if (item === "pepper_credits") return <ChatCircleDots weight="bold" />;
  return <PlusCircle weight="bold" />;
}

/** The upgrade spot's link: a page in the app, or an email for an upgrade only support can make. */
export function ShellUpgradeLink({ upgrade, className, onClick, tip, children }: { upgrade: ShellUpgrade; className?: string; onClick: () => void; tip?: string; children: ReactNode }) {
  if (upgrade.href.startsWith("mailto:")) return <a href={upgrade.href} className={className} data-tip={tip} onClick={onClick}>{children}</a>;
  return <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} href={upgrade.href} className={className} data-tip={tip} onClick={onClick}>{children}</IntentPrefetchLink>;
}
