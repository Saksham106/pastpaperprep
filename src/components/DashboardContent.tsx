"use client";

import Link from "next/link";
import { IntentPrefetchLink } from "@/components/IntentPrefetchLink";
import { DashboardAnnouncement, DashboardAnnouncementWithPractice, type DashboardAnnouncementProps } from "@/components/DashboardAnnouncement";
import type { PracticeStrip } from "@/lib/practice-slides";
import { PAGE_NAVIGATION } from "@/components/PageTransition";
import { Suspense, useRef } from "react";
import { ArrowRight, CaretDown, ChartBar, Gear, Key } from "@phosphor-icons/react/dist/ssr";
import { subjectGroups } from "@/components/CourseCards";
import type { CourseTone } from "@/components/CourseIcon";
import { SubjectCatalogue } from "@/components/SubjectCatalogue";
import { BANKS, type Bank, type BankSlug } from "@/lib/banks";
import { UPGRADE_PRICE_MONTH } from "@/lib/upgrade-copy";

export function DashboardContent({ authenticated, accessibleBanks, availableBanks = BANKS, newBanks = [], announcements, practice }: { authenticated: boolean; accessibleBanks: BankSlug[]; availableBanks?: readonly Bank[]; newBanks?: readonly BankSlug[]; announcements?: Omit<DashboardAnnouncementProps, "tones" | "practice">; /** Streamed practice data for a student who has practised: the strip opens on "Continue". */ practice?: Promise<PracticeStrip | null> }) {
  const worksheetTrigger = useRef<HTMLButtonElement>(null);
  const worksheetDialog = useRef<HTMLDialogElement>(null);
  const tones: Record<string, CourseTone> = Object.fromEntries(subjectGroups(availableBanks).flatMap((group) => group.banks.map((bank) => [bank.slug, group.tone])));
  const hasPaidAccess = accessibleBanks.length > 0;
  const planCard = hasPaidAccess ? null : <section className="dashboard-plan-card" aria-label="Your plan: Free"><div><p className="eyebrow">Your plan · Free</p><strong>You have the free exam years of every bank.</strong><span>Plans add the newest papers, every mark scheme and PDFs. From {UPGRADE_PRICE_MONTH}.</span></div><IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} className="button primary" href="/pricing?from=dashboard">See plans <ArrowRight weight="bold" /></IntentPrefetchLink></section>;
  return (
    <section className="dashboard-page dashboard-study-desk shell">
      <header className="dashboard-heading"><h1>{authenticated ? "Dashboard" : "Start practising"}</h1>{authenticated ? <div className="dashboard-heading-actions">{hasPaidAccess ? <Link transitionTypes={PAGE_NAVIGATION} className="dashboard-worksheets-link" href="/worksheets">My worksheets <ArrowRight weight="bold" /></Link> : <button ref={worksheetTrigger} type="button" className="dashboard-worksheets-link" onClick={() => worksheetDialog.current?.showModal()}>My worksheets <ArrowRight weight="bold" /></button>}<details className="dashboard-settings"><summary><Gear /> Account & settings <CaretDown /></summary><div className="dashboard-actions"><Link transitionTypes={PAGE_NAVIGATION} href="/progress"><ChartBar /> My progress</Link><Link transitionTypes={PAGE_NAVIGATION} href={hasPaidAccess ? "/account/subscription" : "/pricing"}><Gear /> {hasPaidAccess ? "View your access" : "View plans"}</Link><Link transitionTypes={PAGE_NAVIGATION} href="/account"><Gear /> Plan &amp; credits</Link><Link transitionTypes={PAGE_NAVIGATION} href="/account/password"><Key /> Password settings</Link></div></details></div> : null}</header>
      {announcements
        ? practice
          ? <Suspense fallback={<div className="dashboard-announcements-skeleton" aria-hidden="true" />}><DashboardAnnouncementWithPractice {...announcements} tones={tones} fallback={planCard} practice={practice} /></Suspense>
          : <DashboardAnnouncement {...announcements} tones={tones} fallback={planCard} />
        : planCard}
      <SubjectCatalogue accessibleBanks={accessibleBanks} availableBanks={availableBanks} newBanks={newBanks} />
      {authenticated && !hasPaidAccess && <dialog ref={worksheetDialog} className="dashboard-worksheets-dialog" aria-labelledby="dashboard-worksheets-dialog-title" onCancel={(event) => { event.preventDefault(); worksheetDialog.current?.close(); }} onClose={() => worksheetTrigger.current?.focus()}><h2 id="dashboard-worksheets-dialog-title">Unlock worksheets</h2><p>Worksheets and PDF exports need a plan.</p><div className="dashboard-worksheets-dialog-actions"><Link transitionTypes={PAGE_NAVIGATION} className="button primary" href="/pricing" onClick={() => worksheetDialog.current?.close()}>See plans</Link><button type="button" className="button secondary" onClick={() => worksheetDialog.current?.close()}>Not now</button></div></dialog>}
    </section>
  );
}
