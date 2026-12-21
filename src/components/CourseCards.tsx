import { Fragment } from "react";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import type { Bank } from "@/lib/banks";
import { CourseIcon, type CourseTone } from "@/components/CourseIcon";
import { CourseRowLink, LikelyBanksProvider } from "@/components/CourseCardsPrefetch";
import { PAGE_NAVIGATION } from "@/components/PageTransition";
import { PapersComingSoon } from "@/components/PapersComingSoon";
import styles from "./CourseCards.module.css";

/** One course inside a subject card: its topic-practice link and, when the library has it, its full papers. */
export type CourseRow = {
  slug: string;
  name: string;
  /** `meta` replaces the "N questions" / "N papers" count; an empty string shows nothing. */
  topics: { href: string; count: number; meta?: string };
  papers?: { href: string; count: number; meta?: string };
  /** Short status beside the name, e.g. "Included" on the dashboard. */
  tag?: string;
  freeTier?: boolean;
  /** Launched in the last few weeks; read out as "new" (the visible tag says New). */
  fresh?: boolean;
};
const meta = ({ count, meta }: { count: number; meta?: string }, unit: string) =>
  meta === undefined ? <span>{count.toLocaleString("en-US")} {unit}</span> : <span>{meta}</span>;

export type CourseGroup = { name: string; tone: CourseTone; rows: CourseRow[] };

/** Full papers mode on a board whose whole papers aren't in the library yet: this replaces the cards. */
export const PAPERS_COMING_SOON = { cbse: { text: "Full CBSE papers are coming soon.", action: "Practise by chapter" } } as const;
export type PapersSoon = { text: string; action: string };

const SUBJECTS: readonly { name: string; tone: CourseTone; matches: (bank: Bank) => boolean }[] = [
  { name: "Mathematics", tone: "math", matches: (bank) => bank.subject.includes("Mathematics") || bank.subject.includes("Additional") },
  { name: "Chemistry", tone: "chemistry", matches: (bank) => bank.subject.includes("Chemistry") },
  { name: "Physics", tone: "physics", matches: (bank) => bank.subject.includes("Physics") },
  { name: "Biology", tone: "biology", matches: (bank) => bank.subject.includes("Biology") },
  { name: "Economics", tone: "economics", matches: (bank) => bank.subject.includes("Economics") },
  // Business Management shares Economics' pastel tone and icon (the same business and economics family).
  { name: "Business Management", tone: "economics", matches: (bank) => bank.subject.includes("Business Management") },
  // CBSE Class 12 Accountancy, in the same business family.
  { name: "Accountancy", tone: "economics", matches: (bank) => bank.subject.includes("Accountancy") },
  { name: "Co-ordinated Sciences", tone: "coordinated", matches: (bank) => bank.subject.includes("Co-ordinated") },
  // CBSE Class 10 Science (combined physics, chemistry and biology).
  { name: "Science", tone: "coordinated", matches: (bank) => /^Science\b/.test(bank.subject) },
  { name: "Computer Science", tone: "computer-science", matches: (bank) => bank.subject.includes("Computer Science") },
  { name: "Psychology", tone: "psychology", matches: (bank) => bank.subject.includes("Psychology") },
  { name: "History", tone: "history", matches: (bank) => bank.subject.includes("History") },
  { name: "Environmental Systems and Societies", tone: "environment", matches: (bank) => bank.subject.includes("Environmental Systems and Societies") },
];

/** Banks grouped into the subject cards students recognise, in a fixed subject order. */
export function groupCourses(banks: readonly Bank[], row: (bank: Bank) => CourseRow): CourseGroup[] {
  return subjectGroups(banks).map((s) => ({ name: s.name, tone: s.tone, rows: s.banks.map(row) }));
}

/** The banks of each subject card, in the fixed subject order, empty subjects dropped. */
export function subjectGroups(banks: readonly Bank[]): { name: string; tone: CourseTone; banks: Bank[] }[] {
  return SUBJECTS.map((s) => ({ name: s.name, tone: s.tone, banks: banks.filter(s.matches) })).filter((group) => group.banks.length > 0);
}

/**
 * Pastel subject cards, one row per course. A row shows the topic link or the full-paper link
 * depending on the By topic / Full papers switch (data-mode on an ancestor); courses without
 * full papers keep their topic link in both modes.
 */
export function CourseCards({ groups, pageTransition = false, included, popular, papersSoon }: {
  groups: readonly CourseGroup[];
  pageTransition?: boolean;
  /** The student's paid banks: prefetched on sight, after their recently opened ones. */
  included?: readonly string[];
  /** Fallback for visitors with no history (home page): prefetched on sight. */
  popular?: readonly string[];
  /** With no full papers on the board, Full papers mode shows this instead of the topic links again. */
  papersSoon?: PapersSoon;
}) {
  const transition = pageTransition ? PAGE_NAVIGATION : undefined;
  const empty = Boolean(papersSoon) && groups.every((group) => group.rows.every((row) => !row.papers));
  // A grid of ~45 courses: only the likely ones prefetch before a hover (CourseCardsPrefetch.tsx).
  return <LikelyBanksProvider present={groups.flatMap((group) => group.rows.map((row) => row.slug))} included={included} popular={popular}>
    {empty && <PapersComingSoon className={styles.papersSoon} text={papersSoon!.text} action={papersSoon!.action} />}
    <div className={styles.grid} data-papers-empty={empty ? "true" : undefined}>{groups.map((group) => <section className={`${styles.card} course-tone-${group.tone}`} data-subject-tone={group.tone} key={group.name}>
      <header className={styles.head}><h3>{group.name}</h3><span className={styles.mark}><CourseIcon tone={group.tone} /></span></header>
      <div className={styles.rows}>{group.rows.map((row) => <Fragment key={row.slug}>
        <CourseRowLink bankSlug={row.slug} className={styles.row} transitionTypes={transition} href={row.topics.href} data-bank-slug={row.slug} data-mode-item={row.papers ? "topics" : undefined} data-has-free-tier={row.freeTier ? "true" : undefined} aria-label={`${row.name}${row.fresh ? ", new" : ""}, practice by topic`}>
          <strong>{row.name}{row.tag && <em>{row.tag}</em>}</strong>{meta(row.topics, "questions")}<ArrowRight aria-hidden="true" weight="bold" />
        </CourseRowLink>
        {row.papers && <CourseRowLink bankSlug={row.slug} className={styles.row} transitionTypes={transition} href={row.papers.href} data-papers-slug={row.slug} data-mode-item="papers" aria-label={`${row.name}${row.fresh ? ", new" : ""}, full past papers`}>
          <strong>{row.name}{row.tag && <em>{row.tag}</em>}</strong>{meta(row.papers, "papers")}<ArrowRight aria-hidden="true" weight="bold" />
        </CourseRowLink>}
      </Fragment>)}</div>
    </section>)}</div>
  </LikelyBanksProvider>;
}
