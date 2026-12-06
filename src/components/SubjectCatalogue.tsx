"use client";

import { useEffect, useState, type ReactNode } from "react";
import { QualificationTabs, type Qualification } from "@/components/QualificationTabs";
import { CourseCards, groupCourses, PAPERS_COMING_SOON, type CourseRow } from "@/components/CourseCards";
import { PRACTICE_MODES } from "@/components/practice-modes";
import { bankEntryHref, hasFreeTier } from "@/lib/access";
import type { Bank, BankSlug } from "@/lib/banks";
import { SEARCH_SUBJECTS_PATH, validSearchSubjects } from "@/lib/site-search";

/** Practice (signed in) is topic practice only: Past papers has its own place, and a remembered "Full papers" mode
    from the public picker would otherwise open Practice on papers. */
const TOPICS_ONLY = PRACTICE_MODES.slice(0, 1);

export type PaperLinks = Record<string, { href: string; count: number }>;

/** Full-paper links per bank from the static search file, so per-request pages never read the paper archive. */
export function usePaperLinks(): PaperLinks {
  const [links, setLinks] = useState<PaperLinks>({});
  useEffect(() => {
    let live = true;
    fetch(SEARCH_SUBJECTS_PATH).then((response) => response.ok ? response.json() : null).then((value) => {
      if (!live || !validSearchSubjects(value)) return;
      setLinks(Object.fromEntries(value.subjects.filter((subject) => subject.papersHref).map((subject) => [subject.bank, { href: subject.papersHref!, count: subject.paperCount }])));
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  return links;
}

/**
 * The subject picker: qualification tabs, one card per subject, Topics / Full papers modes. Included banks lead.
 * Used by the guest "Start practising" page, Practice, and Home for a student with no subjects yet.
 */
export function SubjectCatalogue({ accessibleBanks, availableBanks, newBanks = [], topicsOnly = false, heading, practisedBanks = [] }: {
  accessibleBanks: readonly BankSlug[]; availableBanks: readonly Bank[]; newBanks?: readonly BankSlug[]; topicsOnly?: boolean;
  /** With a heading, the boards become a compact dropdown beside it (Topic practice) instead of the four tabs. */
  heading?: ReactNode;
  /** Banks the student practised lately: they pick the opening board when no plan does. */
  practisedBanks?: readonly string[];
}) {
  const accessible = new Set(accessibleBanks);
  const fresh = new Set(newBanks);
  const paperLinks = usePaperLinks();
  // Rows show the years a bank covers (students care whether the latest papers are in), not its size.
  // Included courses lead, inside each card and across cards.
  const row = (bank: Bank): CourseRow => {
    const included = accessible.has(bank.slug);
    const free = hasFreeTier(bank.slug);
    return { slug: bank.slug, name: bank.shortName, topics: { href: included || !free ? `/banks/${bank.slug}` : bankEntryHref(bank.slug), count: bank.questionCount, meta: bank.years.replace("-", "–") }, papers: paperLinks[bank.slug] && { ...paperLinks[bank.slug], meta: "" }, tag: included ? "Included" : fresh.has(bank.slug) ? "New" : undefined, freeTier: free, fresh: fresh.has(bank.slug) };
  };
  const byAccess = (banks: readonly Bank[]) => [...banks].sort((a, b) => Number(accessible.has(b.slug)) - Number(accessible.has(a.slug)));
  const groupsFor = (qualification: Bank["qualification"]) => groupCourses(byAccess(availableBanks.filter((bank) => bank.qualification === qualification)), row)
    .sort((a, b) => Number(b.rows.some((r) => r.tag)) - Number(a.rows.some((r) => r.tag)));
  const qualificationPanels = ([
    { id: "cambridge-igcse", label: "Cambridge IGCSE", qualification: "igcse", groups: groupsFor("Cambridge IGCSE") },
    { id: "ib-diploma", label: "IB Diploma", qualification: "ib", groups: groupsFor("International Baccalaureate") },
    { id: "cambridge-a-level", label: "Cambridge A Level", qualification: "a-level", groups: groupsFor("Cambridge A Level") },
    { id: "cbse", label: "CBSE", qualification: "cbse", groups: groupsFor("CBSE") },
  ] as const).filter((panel) => panel.groups.length > 0).map((panel) => ({ id: panel.id, label: panel.label, qualification: panel.qualification, detail: `${panel.groups.length} ${panel.groups.length === 1 ? "subject" : "subjects"}`, panel: <CourseCards groups={panel.groups} pageTransition included={[...accessibleBanks]} papersSoon={panel.qualification === "cbse" ? PAPERS_COMING_SOON.cbse : undefined} /> }));
  // A plan says which qualification a student studies, until they pick one themselves.
  // Without a plan, the banks they practised lately say it instead.
  const practised = new Set(practisedBanks);
  const preferredQualification = boardOf(availableBanks, (slug) => accessible.has(slug as BankSlug)) ?? boardOf(availableBanks, (slug) => practised.has(slug));
  const empty = <p className="dashboard-empty-state">No question banks are available right now.</p>;
  if (heading) {
    return (
      <div className="dashboard-qualification-row">{qualificationPanels.length > 0
        ? <QualificationTabs items={qualificationPanels} className="practice-board-menu" picker="menu" heading={heading} modes={TOPICS_ONLY} preferredQualification={preferredQualification} />
        : <>{heading}{empty}</>}</div>
    );
  }
  return (
    <div className="dashboard-qualification-row">{qualificationPanels.length > 0 ? <QualificationTabs items={qualificationPanels} className="dashboard-qualification-tabs" modes={topicsOnly ? TOPICS_ONLY : PRACTICE_MODES} preferredQualification={preferredQualification} /> : empty}</div>
  );
}

/** The board with the most matching banks (ties: CBSE, A Level, IB, then IGCSE, as before), or none. */
function boardOf(banks: readonly Bank[], matches: (slug: string) => boolean): Qualification | undefined {
  const count = (qualification: Bank["qualification"]) => banks.filter((bank) => matches(bank.slug) && bank.qualification === qualification).length;
  const ib = count("International Baccalaureate");
  const igcse = count("Cambridge IGCSE");
  const aLevel = count("Cambridge A Level");
  const cbse = count("CBSE");
  return cbse > Math.max(aLevel, ib, igcse) ? "cbse" : aLevel > Math.max(ib, igcse) ? "a-level" : ib > igcse ? "ib" : igcse > 0 ? "igcse" : undefined;
}
