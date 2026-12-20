import { BANK_CATALOG, type BankSlug } from "@/lib/catalog";
import { deriveCourseRoute, routeLabel } from "@/lib/course-route";
import { qualifiedBankTitle } from "@/lib/qualifications";
import { isNotSatSeries } from "@/lib/series-notes";
import { formatQuestionTopic } from "@/lib/presentation";

export type PdfLabelQuestion = {
  id: string; bankSlug: BankSlug; year: number; session: string; paper: number; number: number;
  component?: string; zone?: string; marks: number | null; primaryTopic: string;
};

// Cambridge banks store the month, the full series name or the s/w/m file-name code; IB names are already readable.
const CAMBRIDGE_SESSIONS: Record<string, string> = {
  june: "May/June", s: "May/June", "may/june": "May/June",
  march: "Feb/March", m: "Feb/March", "february/march": "Feb/March",
  november: "Oct/Nov", w: "Oct/Nov", "october/november": "Oct/Nov",
};
const catalogEntry = (bankSlug: BankSlug) => BANK_CATALOG.find((entry) => entry.slug === bankSlug);
// IB History Paper 3 is four regional papers sitting the same session, zone and numbers; the id names the region.
const IB_HISTORY_P3_REGIONS: Record<string, string> = { am: "Americas", ame: "Africa and the Middle East", ao: "Asia and Oceania", eu: "Europe" };

export function pdfSessionLabel(bankSlug: BankSlug, session: string): string {
  const qualification = catalogEntry(bankSlug)?.qualification;
  return qualification === "Cambridge IGCSE" || qualification === "Cambridge A Level" ? CAMBRIDGE_SESSIONS[session.toLowerCase()] ?? session : session;
}

/** Where a question came from, e.g. "2024 May/June · Paper 22 · Q5". */
export function pdfSourceLabel(question: Pick<PdfLabelQuestion, "bankSlug" | "year" | "session" | "paper" | "component" | "zone" | "id" | "number">): string {
  // IB Business Management and IB Psychology and History and IB ESS papers run in several time zones with different questions, so the zone is part of the citation (TZ0 is not shown).
  if (question.bankSlug === "ib-business-management-hl" || question.bankSlug === "ib-business-management-sl" || question.bankSlug === "ib-psychology-hl" || question.bankSlug === "ib-psychology-sl" || question.bankSlug === "ib-history-hl" || question.bankSlug === "ib-history-sl" || question.bankSlug === "ib-ess-hl" || question.bankSlug === "ib-ess-sl") {
    const zone = /^TZ[1-3]$/.exec(question.zone ?? "")?.[0];
    const region = question.bankSlug.startsWith("ib-history-") && question.paper === 3 ? IB_HISTORY_P3_REGIONS[/-p3-([a-z]+)-tz\d/.exec(question.id)?.[1] ?? ""] : undefined;
    return [`${question.year} ${question.session}`, `Paper ${question.paper}${region ? ` (${region})` : ""}`, zone, `Q${question.number}`].filter(Boolean).join(" · ");
  }
  // CBSE prints each paper as sets ("55/1/1"): the set is the citation, as students quote it.
  if (question.bankSlug?.startsWith("cbse-") && question.component) return `${question.year} ${question.session} · Set ${question.component} · Q${question.number}`;
  const component = question.component || question.id.match(/-(\d{2})-q\d+$/)?.[1] || String(question.paper);
  const notSat = isNotSatSeries(question.bankSlug, question.year, question.session) ? " (not sat)" : "";
  return `${question.year} ${pdfSessionLabel(question.bankSlug, question.session)}${notSat} · Paper ${component} · Q${question.number}`;
}

export function rankedTopicLabels(questions: readonly Pick<PdfLabelQuestion, "bankSlug" | "primaryTopic">[]): string[] {
  const counts = new Map<string, number>();
  for (const question of questions) {
    const label = question.primaryTopic ? formatQuestionTopic(question.bankSlug, question.primaryTopic) : "";
    if (label) counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([label]) => label);
}

/** The text of the page-1 title block, apart from the worksheet name itself. */
export function pdfCoverSummary(questions: readonly PdfLabelQuestion[], bankSlug: BankSlug, content: "questions" | "answers" | "both") {
  const entry = catalogEntry(bankSlug);
  // Practicals (Papers 5 and 6) suit both routes, so they never decide it.
  const routes = new Set(questions.map((question) => deriveCourseRoute(bankSlug, question.paper)).filter((route) => route !== "both"));
  const route = routes.size === 1 ? [...routes][0] : "";
  const name = entry ? qualifiedBankTitle(entry) : bankSlug;
  const eyebrow = [name, routeLabel(bankSlug, route), content === "answers" ? "Mark scheme" : ""]
    .filter(Boolean).join(" · ").toUpperCase();
  const totalMarks = questions.length && questions.every((question) => Number.isInteger(question.marks) && question.marks! > 0)
    ? questions.reduce((sum, question) => sum + question.marks!, 0) : null;
  const years = questions.map((question) => question.year);
  const low = Math.min(...years), high = Math.max(...years);
  const meta = [`${questions.length} ${questions.length === 1 ? "question" : "questions"}`,
    totalMarks === null ? "" : `${totalMarks} ${totalMarks === 1 ? "mark" : "marks"}`,
    years.length ? (low === high ? String(low) : `${low}–${high}`) : ""].filter(Boolean).join(" · ");
  const ranked = rankedTopicLabels(questions);
  const chips = ranked.length > 5 ? [...ranked.slice(0, 5), `+${ranked.length - 5} more`] : ranked;
  return { eyebrow, meta, chips, totalMarks, showScore: content !== "answers" };
}

const slugify = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export function pdfFileName(bankSlug: BankSlug, title: string): string {
  const titleSlug = slugify(title);
  if (!titleSlug) return "pastpaperprep-worksheet.pdf";
  const bankPart = slugify(catalogEntry(bankSlug)?.shortName ?? "");
  return `${[bankPart, titleSlug].filter(Boolean).join("-").slice(0, 80).replace(/-+$/, "")}.pdf`;
}
