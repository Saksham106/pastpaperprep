"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef } from "react";
import { trackProductEvent } from "@/lib/product-analytics";
import { BookOpenText, FilePdf, Sparkle } from "@phosphor-icons/react";
import type { CourseTone } from "@/components/CourseIcon";
import { ANNUAL_SALE, annualSaleCents, formatSaleCents } from "@/lib/annual-sale";
import { HELPER_WEEKLY_CREDITS } from "@/lib/helper/credits";
import { PEPPER_OPEN_EVENT, type PepperOpenDetail } from "@/lib/helper/site-config";
import { PRICING_MODEL } from "@/lib/pricing-model";
import { UPGRADE_PRICE_LABEL, type BankYearFacts, type UpgradePlacement } from "@/lib/upgrade-copy";
import "./upgrade-nudges.css";

const EVENT_NAMES = { view: "upgrade_prompt_view", click: "upgrade_prompt_click", dismiss: "upgrade_prompt_dismiss" } as const;

export function trackUpgrade(kind: keyof typeof EVENT_NAMES, bank: string, placement: UpgradePlacement) {
  trackProductEvent(EVENT_NAMES[kind], { bank, placement });
}

/**
 * Ref callback that reports one view once half the prompt is on screen. Pass a shared
 * `sentViews` set and a `key` to keep it to once per page even when the prompt remounts.
 */
export function useUpgradeView(bank: string, placement: UpgradePlacement, sentViews?: Set<string>, key = "") {
  const sentRef = useRef(false);
  const observerRef = useRef<IntersectionObserver | null>(null);
  useEffect(() => () => observerRef.current?.disconnect(), []);
  return useCallback((node: Element | null) => {
    observerRef.current?.disconnect();
    observerRef.current = null;
    const viewKey = `${placement}:${key}`;
    const alreadySent = () => sentRef.current || Boolean(sentViews?.has(viewKey));
    if (!node || alreadySent()) return;
    const send = () => {
      if (alreadySent()) return;
      sentRef.current = true;
      sentViews?.add(viewKey);
      trackUpgrade("view", bank, placement);
    };
    if (typeof IntersectionObserver === "undefined") { send(); return; }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5)) return;
      send();
      observer.disconnect();
    }, { threshold: 0.5 });
    observer.observe(node);
    observerRef.current = observer;
  }, [bank, placement, sentViews, key]);
}

// In-feed cards can't be dismissed: free readers keep seeing them every few questions (owner, 2026-11-29).
type CardProps = { bank: string; href: string; slot: number; sentViews?: Set<string> };

function Actions({ bank, placement, href, label }: { bank: string; placement: UpgradePlacement; href: string; label: string }) {
  return (
    <div className="upgrade-actions">
      <Link className="button primary" href={href} onClick={() => trackUpgrade("click", bank, placement)}>{label}</Link>
    </div>
  );
}

export function FeedTimelineCard({ bank, shortName, facts, href, slot, sentViews }: CardProps & { shortName: string; facts: BankYearFacts }) {
  const viewRef = useUpgradeView(bank, "feed_timeline", sentViews, String(slot));
  return (
    <aside ref={viewRef} className="upgrade-card is-timeline" aria-label="Upgrade: exam years">
      <p className="upgrade-eyebrow">Missing the latest papers</p>
      <h3>Exams change. Practise the newest papers.</h3>
      <p>{facts.newerPaidLabel} papers, with every mark scheme, are on any plan.</p>
      <ol className="upgrade-years" aria-label="Exam years">
        {facts.coverage.map((year) => { const free = facts.freeYears.includes(year); return <li key={year} className={free ? "is-free" : "is-paid"}>{year}<span className="sr-only"> {free ? "free" : "on a plan"}</span></li>; })}
      </ol>
      <Actions bank={bank} placement="feed_timeline" href={href} label={`Unlock ${shortName} · ${UPGRADE_PRICE_LABEL}`} />
    </aside>
  );
}

export type TeaserQuestion = { year: number; session: string; paper: string | number; number: string | number; marks: number | null; primaryTopic: string };

export function FeedTeaserCard({ bank, question, topicLabel, href, slot, sentViews }: CardProps & { question: TeaserQuestion; topicLabel: string }) {
  const viewRef = useUpgradeView(bank, "feed_teaser", sentViews, String(slot));
  return (
    <aside ref={viewRef} className="upgrade-card is-teaser" aria-label="Upgrade: newest paper">
      <header className="question-card-header">
        <div className="question-meta"><span>{question.year} {question.session}</span>{" "}{!bank.startsWith("cbse-") && <><span>Paper {question.paper}</span>{" "}</>}<span>Question {question.number}</span>{question.marks !== null && <>{" "}<span>{question.marks} {question.marks === 1 ? "mark" : "marks"}</span></>}</div>
        <span className="upgrade-lock">{question.year} paper</span>
      </header>
      <div className="question-topic"><strong>{topicLabel}</strong></div>
      <div className="upgrade-teaser-body">
        <div className="upgrade-skeleton" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /></div>
        <div className="upgrade-overlay">
          <strong>This is from the {question.year} paper</strong>
          <p>Practise the newest questions on {topicLabel}, with mark schemes.</p>
          <Actions bank={bank} placement="feed_teaser" href={href} label={`Unlock from ${UPGRADE_PRICE_LABEL}`} />
        </div>
      </div>
    </aside>
  );
}

export function PracticeMilestone({ bank, facts, href, onDismiss }: { bank: string; facts: BankYearFacts | null; href: string; onDismiss: () => void }) {
  const viewRef = useUpgradeView(bank, "practice_milestone");
  return (
    <div ref={viewRef} className="upgrade-milestone">
      <p><strong>10 practised. Nice.</strong> <span>{facts ? `Keep going with ${facts.newerPaidLabel} papers.` : "Keep going with every year."}</span></p>
      <Link href={href} onClick={() => trackUpgrade("click", bank, "practice_milestone")}>Unlock <span aria-hidden="true">→</span></Link>
      <button type="button" aria-label="Dismiss" onClick={() => { trackUpgrade("dismiss", bank, "practice_milestone"); onDismiss(); }}><span aria-hidden="true">×</span></button>
    </div>
  );
}

/** A topic's free questions against what a plan adds, led by a multiplier ("3× as many questions") where it fits. */
export function FeedDepthCard({ bank, label, headline, free, paid, yearsLabel, explained, shortName, href, slot, sentViews }: CardProps & { label: string; headline: string; free: number; paid: number; yearsLabel: string; explained: boolean; shortName: string }) {
  const viewRef = useUpgradeView(bank, "feed_depth", sentViews, String(slot));
  const freeShare = Math.round((free / (free + paid)) * 100);
  return (
    <aside ref={viewRef} className="upgrade-card is-timeline" aria-label="Upgrade: more questions on this topic">
      <p className="upgrade-eyebrow">{label}</p>
      <h3>{headline} on this topic</h3>
      <p>A plan adds the {yearsLabel} papers, each with its mark scheme{explained ? " and a worked explanation" : ""}.</p>
      <div className="upgrade-split" aria-hidden="true"><i style={{ width: `${freeShare}%` }} /><i /></div>
      <p className="upgrade-split-key"><span><b>{free.toLocaleString("en-US")}</b> free</span><span><b>{paid.toLocaleString("en-US")}</b> more on a plan</span></p>
      <Actions bank={bank} placement="feed_depth" href={href} label={`Unlock ${shortName} · ${UPGRADE_PRICE_LABEL}`} />
    </aside>
  );
}

/** The newest exam series, once it is in the bank: "The May 2026 papers are in". */
export function FeedNewPapersCard({ bank, title, year, count, label, href, slot, sentViews }: CardProps & { title: string; year: number; count: number; label?: string }) {
  const viewRef = useUpgradeView(bank, "feed_new_papers", sentViews, String(slot));
  return (
    <aside ref={viewRef} className="upgrade-card is-timeline has-icon" aria-label="Upgrade: newest papers">
      <span className="upgrade-card-icon" aria-hidden="true"><Sparkle weight="fill" /></span>
      <div>
        <p className="upgrade-eyebrow">Just added</p>
        <h3>{title}</h3>
        <p>{count.toLocaleString("en-US")} {count === 1 ? "question" : "questions"}{label ? ` on ${label}` : ""} from this year&apos;s exams, sorted by topic with mark schemes.</p>
        <Actions bank={bank} placement="feed_new_papers" href={href} label={`Practise ${year} · ${UPGRADE_PRICE_LABEL}`} />
      </div>
    </aside>
  );
}

/** Printable worksheets: opens the page's own PDF flow, which asks a free reader to upgrade. */
export function FeedPdfCard({ bank, onBuild, slot, sentViews }: Omit<CardProps, "href"> & { onBuild: (opener: HTMLElement) => void }) {
  const viewRef = useUpgradeView(bank, "feed_pdf", sentViews, String(slot));
  return (
    <aside ref={viewRef} className="upgrade-card is-timeline has-icon" aria-label="Upgrade: printable worksheets">
      <span className="upgrade-card-icon" aria-hidden="true"><FilePdf weight="bold" /></span>
      <div>
        <p className="upgrade-eyebrow">Printable worksheets</p>
        <h3>Turn this topic into a worksheet</h3>
        <p>Pick questions, then save one PDF with the mark scheme at the back. Ready for timed practice.</p>
        <div className="upgrade-pages" aria-hidden="true"><i /><i /><i /><i className="is-scheme" /></div>
        <div className="upgrade-actions"><button type="button" className="button primary" onClick={(event) => { trackUpgrade("click", bank, "feed_pdf"); onBuild(event.currentTarget); }}>Build a worksheet</button></div>
      </div>
    </aside>
  );
}

/** Free course notes for the bank's subject. Value, not a paywall. */
export function FeedNotesCard({ bank, courseName, lessons, href, tone, slot, sentViews }: CardProps & { courseName: string; lessons: number; tone?: CourseTone }) {
  const viewRef = useUpgradeView(bank, "feed_notes", sentViews, String(slot));
  return (
    <aside ref={viewRef} className={`upgrade-card is-value has-icon${tone ? ` course-tone-${tone}` : ""}`} data-subject-tone={tone} aria-label="Free course notes">
      <span className="upgrade-card-icon" aria-hidden="true"><BookOpenText weight="bold" /></span>
      <div>
        <p className="upgrade-eyebrow">Free with PastPaperPrep</p>
        <h3>{courseName} notes, free</h3>
        <p>{lessons} lessons with worked examples and quick checks, linked back to these questions.</p>
        <div className="upgrade-actions"><Link className="button secondary" href={href} onClick={() => trackUpgrade("click", bank, "feed_notes")}>Open the notes</Link></div>
      </div>
    </aside>
  );
}

/** Pepper, the study helper: free with weekly credits, more on a plan. Opens Pepper's general chat, not a question. */
export function FeedPepperCard({ bank, tone, slot, sentViews }: Omit<CardProps, "href"> & { tone?: CourseTone }) {
  const viewRef = useUpgradeView(bank, "feed_pepper", sentViews, String(slot));
  return (
    <aside ref={viewRef} className={`upgrade-card is-value${tone ? ` course-tone-${tone}` : ""}`} data-subject-tone={tone} aria-label="Ask Pepper">
      <p className="upgrade-eyebrow">Need a hand?</p>
      <h3>Ask Pepper, your study helper</h3>
      <div className="upgrade-chat" aria-hidden="true"><span className="is-student">Can you explain this topic simply?</span><span>Sure. Here&apos;s the key idea, then we&apos;ll try a question together.</span></div>
      <p>Free accounts get {HELPER_WEEKLY_CREDITS.free} credits a week. A plan gives you {HELPER_WEEKLY_CREDITS.bank1}.</p>
      <div className="upgrade-actions"><button type="button" className="button secondary" onClick={(event) => { trackUpgrade("click", bank, "feed_pepper"); window.dispatchEvent(new CustomEvent<PepperOpenDetail>(PEPPER_OPEN_EVENT, { detail: { question: null, opener: event.currentTarget } })); }}>Ask Pepper</button></div>
    </aside>
  );
}

/** A live annual sale, said per month as the owner prefers (One Bank tier). Rendered only while the sale is live. */
export function FeedSaleCard({ bank, shortName, href, slot, sentViews }: CardProps & { shortName: string }) {
  const viewRef = useUpgradeView(bank, "feed_sale", sentViews, String(slot));
  const percent = ANNUAL_SALE.tiers.single.percentOff;
  const monthly = (cents: number) => formatSaleCents(Math.round(cents / 12));
  return (
    <aside ref={viewRef} className="upgrade-card is-sale" aria-label={`${ANNUAL_SALE.name} offer`}>
      <span className="upgrade-sale-ends">Ends {ANNUAL_SALE.endLabel}</span>
      <p className="upgrade-eyebrow">{ANNUAL_SALE.name}</p>
      <h3>{shortName} for {monthly(annualSaleCents(PRICING_MODEL.oneBank.annualCents, percent))} a month <s>{monthly(PRICING_MODEL.oneBank.annualCents)}</s></h3>
      <p>{percent}% off your first year on an annual plan, billed yearly. Bigger plans save more.</p>
      <Actions bank={bank} placement="feed_sale" href={href} label="Get the deal" />
    </aside>
  );
}
