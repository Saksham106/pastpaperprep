"use client";

import { IntentPrefetchLink } from "@/components/IntentPrefetchLink";
import { Suspense, use, useEffect } from "react";
import { ArrowRight, Target } from "@phosphor-icons/react/dist/ssr";
import { DashboardAnnouncement, DashboardAnnouncementWithPractice, type DashboardAnnouncementProps } from "@/components/DashboardAnnouncement";
import { CourseIcon, type CourseTone } from "@/components/CourseIcon";
import { PAGE_NAVIGATION } from "@/components/PageTransition";
import { SubjectCatalogue, usePaperLinks } from "@/components/SubjectCatalogue";
import { seedShellState } from "@/components/shell/shell-state";
import type { Bank, BankSlug } from "@/lib/banks";
import type { PracticeStrip } from "@/lib/practice-slides";
import { trackProductEvent } from "@/lib/product-analytics";
import type { ShellState } from "@/lib/shell-subjects";
import { shellUpgrade } from "@/lib/shell-upgrade";
import { ShellUpgradeLink } from "@/components/shell/ShellUpgradeLink";

/** One row in "Your subjects", built on the server. */
export type HomeSubject = { slug: BankSlug; name: string; tone: CourseTone; status: string; topicsHref: string; notesHref: string | null };

/** Streamed per practised subject: "Last: topic · when", and that topic for the row's Practise link. */
export type SubjectLineData = { text: string; href?: string };
type SubjectLines = Promise<Record<string, SubjectLineData>>;

/** A row's second line: the last topic practised once the streamed lines arrive, its years (or free years) until then. */
function SubjectLine({ status, slug, lines }: { status: string; slug: string; lines: SubjectLines }) {
  return <span>{use(lines)[slug]?.text ?? status}</span>;
}

/** A row's Practise button. */
function PractiseLink({ subject, href, onOpen }: { subject: HomeSubject; href: string; onOpen: () => void }) {
  return <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} className="button primary" href={href} aria-label={`Practise ${subject.name}`} onClick={onOpen}>Practise</IntentPrefetchLink>;
}

/** Practise opens the topic the row's "Last:" names once the lines arrive; the subject's topics until then. */
function StreamedPractiseLink({ subject, lines, onOpen }: { subject: HomeSubject; lines: SubjectLines; onOpen: () => void }) {
  return <PractiseLink subject={subject} href={use(lines)[subject.slug]?.href ?? subject.topicsHref} onOpen={onOpen} />;
}

/**
 * The signed-in dashboard: the "For you" strip (Continue first), the student's subjects with their places, and a plan
 * line for free accounts. A student with no subjects yet gets the subject picker instead, so it is never empty and
 * never lists subjects twice.
 */
export function HomeContent({ subjects, shell, accessibleBanks, availableBanks, newBanks, announcements, tones, practice, lines }: {
  subjects: HomeSubject[];
  shell: ShellState;
  accessibleBanks: BankSlug[];
  availableBanks: readonly Bank[];
  newBanks: readonly BankSlug[];
  announcements: Omit<DashboardAnnouncementProps, "tones" | "practice">;
  tones: Record<string, CourseTone>;
  practice?: Promise<PracticeStrip | null>;
  /** Streamed "Last: topic · when" lines (and that topic's link) by bank, for practised subjects in the plan. */
  lines?: SubjectLines;
}) {
  const paperLinks = usePaperLinks();
  const upgrade = shellUpgrade(shell, "dashboard");
  // The sidebar on the next page shows the same subjects as this one, without asking again.
  useEffect(() => { seedShellState(shell); }, [shell]);
  const open = (bank: string, target: "topics" | "papers" | "notes") => trackProductEvent("home_subject_click", { bank, target });

  return (
    <section className="dashboard-page home-page shell">
      <header className="dashboard-heading"><h1>Dashboard</h1></header>
      {practice
        ? <Suspense fallback={<div className="dashboard-announcements-skeleton" aria-hidden="true" />}><DashboardAnnouncementWithPractice {...announcements} tones={tones} practice={practice} /></Suspense>
        : <DashboardAnnouncement {...announcements} tones={tones} />}
      {subjects.length > 0 ? (
        <section className="home-subjects" aria-labelledby="home-subjects-title">
          <div className="home-subjects-head">
            <h2 id="home-subjects-title">Your subjects</h2>
            <IntentPrefetchLink className="home-topic-practice" transitionTypes={PAGE_NAVIGATION} href="/practice"><Target weight="bold" aria-hidden="true" />Topic practice</IntentPrefetchLink>
          </div>
          {/* Which link columns any row has, so every row keeps Topics, Past papers and Notes in the same place. */}
          <ul data-papers={subjects.some((subject) => paperLinks[subject.slug]) || undefined} data-notes={subjects.some((subject) => subject.notesHref) || undefined}>
            {subjects.map((subject) => {
              const papers = paperLinks[subject.slug];
              return (
                <li key={subject.slug} className="home-subject" data-subject-tone={subject.tone}>
                  <CourseIcon tone={subject.tone} />
                  <div className="home-subject-copy"><strong>{subject.name}</strong>{lines ? <Suspense fallback={<span>{subject.status}</span>}><SubjectLine status={subject.status} slug={subject.slug} lines={lines} /></Suspense> : <span>{subject.status}</span>}</div>
                  <div className="home-subject-actions">
                    {subject.notesHref ? <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} data-slot="notes" href={subject.notesHref} aria-label={`Notes for ${subject.name}`} onClick={() => open(subject.slug, "notes")}>Notes</IntentPrefetchLink> : null}
                    {papers ? <IntentPrefetchLink transitionTypes={PAGE_NAVIGATION} data-slot="papers" href={papers.href} aria-label={`Past papers for ${subject.name}`} onClick={() => open(subject.slug, "papers")}>Past papers</IntentPrefetchLink> : null}
                    {lines
                      ? <Suspense fallback={<PractiseLink subject={subject} href={subject.topicsHref} onOpen={() => open(subject.slug, "topics")} />}><StreamedPractiseLink subject={subject} lines={lines} onOpen={() => open(subject.slug, "topics")} /></Suspense>
                      : <PractiseLink subject={subject} href={subject.topicsHref} onOpen={() => open(subject.slug, "topics")} />}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <section className="home-pick" aria-labelledby="home-pick-title">
          <h2 id="home-pick-title">Pick a subject</h2>
          <SubjectCatalogue accessibleBanks={accessibleBanks} availableBanks={availableBanks} newBanks={newBanks} />
        </section>
      )}
      {upgrade ? (
        <p className="home-plan-line">
          <span>{upgrade.line}</span>
          <ShellUpgradeLink upgrade={upgrade} onClick={() => trackProductEvent("nav_click", { surface: "dashboard", item: upgrade.item })}>{upgrade.action} <ArrowRight weight="bold" aria-hidden="true" /></ShellUpgradeLink>
        </p>
      ) : null}
    </section>
  );
}
