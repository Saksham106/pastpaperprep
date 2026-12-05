import { freeQuestionYears, isPreviewQuestion } from "@/lib/access";
import { BANK_CATALOG, type BankSlug } from "@/lib/catalog";
import { formatPrice, PRICING_MODEL } from "@/lib/pricing-model";

export type UpgradePlacement = "top_note" | "feed_teaser" | "feed_timeline" | "feed_depth" | "feed_new_papers" | "feed_pdf" | "feed_sale" | "feed_notes" | "feed_pepper" | "locked_card" | "practice_milestone" | "signup_gate" | "pdf_dialog" | "dashboard" | "announcement" | "empty_results" | "pepper_locked";

export type BankYearFacts = {
  freeLabel: string;
  /** Every paid year, e.g. "2016–2019, 2021–2025" when the free year sits in the middle. */
  paidLabel: string;
  newerPaidLabel: string;
  latestYear: number;
  coverage: number[];
  freeYears: number[];
  newerPaidYears: number[];
};

export const UPGRADE_PRICE_LABEL = `${formatPrice(PRICING_MODEL.oneBank.monthlyCents)}/mo`;
export const UPGRADE_PRICE_MONTH = `${formatPrice(PRICING_MODEL.oneBank.monthlyCents)}/month`;

/** [2016, 2017, 2018] → "2016–2018"; [2016, 2017, 2019] → "2016–2017, 2019". */
export function yearRangeLabel(years: readonly number[]): string {
  const sorted = [...new Set(years)].sort((a, b) => a - b);
  const runs: string[] = [];
  for (let index = 0; index < sorted.length;) {
    let end = index;
    while (end + 1 < sorted.length && sorted[end + 1] === sorted[end] + 1) end += 1;
    runs.push(end === index ? String(sorted[index]) : `${sorted[index]}–${sorted[end]}`);
    index = end + 1;
  }
  return runs.join(", ");
}

const catalogEntry = (bankSlug: string) => BANK_CATALOG.find((entry) => entry.slug === bankSlug);

/**
 * Free exam years and the paid years newer than them. The newest years are always paid,
 * which is the message upgrade prompts lead with. Null when a bank has no free tier or
 * nothing paid after its newest free year.
 */
export function bankYearFacts(bankSlug: string): BankYearFacts | null {
  const entry = catalogEntry(bankSlug);
  const match = entry?.years.match(/^(\d{4})\s*[-–]\s*(\d{4})$/);
  const freeYears = [...(freeQuestionYears(bankSlug as BankSlug) ?? [])];
  if (!entry || !match || !freeYears.length) return null;
  const [start, end] = [Number(match[1]), Number(match[2])];
  const coverage = Array.from({ length: end - start + 1 }, (_, index) => start + index);
  const newestFree = Math.max(...freeYears);
  const newerPaidYears = coverage.filter((year) => year > newestFree && !freeYears.includes(year));
  if (!newerPaidYears.length) return null;
  return { freeLabel: yearRangeLabel(freeYears), paidLabel: yearRangeLabel(coverage.filter((year) => !freeYears.includes(year))), newerPaidLabel: yearRangeLabel(newerPaidYears), latestYear: end, coverage, freeYears, newerPaidYears };
}

/** What a feed teaser card shows about the paid question it teases. */
export type FeedTeaser = { id: string; year: number; session: string; paper: number; number: number; marks: number | null; primaryTopic: string };

/** Feed teasers a bank view can show: no more than one page of results has teaser slots for. */
export const FEED_TEASER_LIMIT = 3;
const SESSION_ORDER = ["feb", "mar", "may", "jun", "oct", "nov"];
const sessionRank = (session: string) => Math.max(0, SESSION_ORDER.findIndex((key) => session.toLowerCase().includes(key)));

/**
 * Paid questions of a result list, newest sitting first. The static first page and the
 * browser both pick teasers here, so the cards in the page HTML are the ones the full index picks.
 */
export function feedTeaserPool<Question extends FeedTeaser & { bankSlug: string }>(questions: readonly Question[]): Question[] {
  return questions
    .filter((question) => !isPreviewQuestion(question.bankSlug as BankSlug, question.id))
    .sort((a, b) => b.year - a.year || sessionRank(b.session) - sessionRank(a.session));
}

const PLACEMENTS: readonly UpgradePlacement[] =["top_note", "feed_teaser", "feed_timeline", "feed_depth", "feed_new_papers", "feed_pdf", "feed_sale", "feed_notes", "feed_pepper", "locked_card", "practice_milestone", "signup_gate", "pdf_dialog", "dashboard", "announcement", "empty_results", "pepper_locked"];

export function isUpgradePlacement(value: unknown): value is UpgradePlacement {
  return typeof value === "string" && (PLACEMENTS as readonly string[]).includes(value);
}

/**
 * Pricing with this bank preselected, tagged with the prompt that sent them (`from`) so
 * the pricing view can be attributed. Pricing is public and asks for sign-in at checkout.
 */
export function upgradeHref(bankSlug: string, placement?: UpgradePlacement): string {
  const params = new URLSearchParams();
  const productId = catalogEntry(bankSlug)?.productId;
  if (productId) params.set("product", productId);
  if (placement) params.set("from", placement);
  const query = params.toString();
  return query ? `/pricing?${query}` : "/pricing";
}
