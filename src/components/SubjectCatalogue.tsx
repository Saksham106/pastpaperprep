"use client";

import { useEffect, useState } from "react";
import { QualificationTabs } from "@/components/QualificationTabs";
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
export function SubjectCatalogue({ accessibleBanks, availableBanks, newBanks = [], topicsOnly = false }: { accessibleBanks: readonly BankSlug[]; availableBanks: readonly Bank[]; newBanks?: readonly BankSlug[]; topicsOnly?: boolean }) {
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
  ] as const).filter((panel) => panel.groups.length > 0).map((panel) => ({ id: panel.id, label: panel.label, qualification: panel.qualification, panel: <CourseCards groups={panel.groups} pageTransition included={[...accessibleBanks]} papersSoon={panel.qualification === "cbse" ? PAPERS_COMING_SOON.cbse : undefined} /> }));
  // A plan says which qualification a student studies, until they pick one themselves.
  const count = (qualification: Bank["qualification"]) => availableBanks.filter((bank) => accessible.has(bank.slug) && bank.qualification === qualification).length;
  const includedIb = count("International Baccalaureate");
  const includedIgcse = count("Cambridge IGCSE");
  const includedALevel = count("Cambridge A Level");
  const includedCbse = count("CBSE");
  const preferredQualification = includedCbse > Math.max(includedALevel, includedIb, includedIgcse) ? "cbse" : includedALevel > Math.max(includedIb, includedIgcse) ? "a-level" : includedIb > includedIgcse ? "ib" : includedIgcse > 0 ? "igcse" : undefined;
  return (
    <div className="dashboard-qualification-row">{qualificationPanels.length > 0 ? <QualificationTabs items={qualificationPanels} className="dashboard-qualification-tabs" modes={topicsOnly ? TOPICS_ONLY : PRACTICE_MODES} preferredQualification={preferredQualification} /> : <p className="dashboard-empty-state">No question banks are available right now.</p>}</div>
  );
}
