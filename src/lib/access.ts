import type { BankSlug, ProductionBankSlug } from "@/lib/banks";
import { BANK_CATALOG } from "@/lib/catalog";

export type ProductId = "bank_igcse" | "bank_igcse_additional" | "bank_ib_hl" | "bank_ib_sl" | "bank_ib_ai_hl" | "bank_ib_ai_sl" | "bank_ib_chemistry_hl" | "bank_ib_chemistry_sl" | "bank_ib_physics_hl" | "bank_ib_physics_sl" | "bank_ib_biology_hl" | "bank_ib_biology_sl" | "bank_ib_economics_hl" | "bank_ib_economics_sl" | "bank_igcse_biology_0610" | "bank_igcse_economics_0455" | "bank_igcse_chemistry_0620" | "bank_igcse_physics_0625" | "bank_igcse_coordinated_sciences_0654" | "bank_igcse_computer_science_0478" | "bank_ib_computer_science_hl" | "bank_ib_computer_science_sl" | "bank_ib_business_management_hl" | "bank_ib_business_management_sl" | "bank_ib_psychology_hl" | "bank_ib_psychology_sl" | "bank_ib_history_hl" | "bank_ib_history_sl" | "bank_ib_ess_hl" | "bank_ib_ess_sl" | "bank_a_level_maths_9709" | "bank_a_level_physics_9702" | "bank_a_level_chemistry_9701" | "bank_a_level_biology_9700" | "bank_a_level_economics_9708" | "bank_a_level_computer_science_9618" | "bank_a_level_further_maths_9231" | "bank_cbse_10_maths" | "bank_cbse_10_science" | "bank_cbse_12_physics" | "bank_cbse_12_chemistry" | "bank_cbse_12_maths" | "bank_cbse_12_biology" | "bank_cbse_12_economics" | "bank_cbse_12_accountancy" | "bundle_igcse" | "bundle_ib_aa" | "bundle_ib_ai" | "bundle_ib_chemistry" | "bundle_ib_physics" | "bundle_ib_biology" | "bundle_ib_economics" | "bundle_all" | "bundle_custom" | "lifetime_all_access" | "exam_pass_banks" | "exam_pass_all";
export type EntitlementStatus = "active" | "trialing" | "expired" | "revoked";

export type AccessEntitlement = {
  productId: ProductId;
  selectedBankIds?: readonly BankSlug[];
  status: EntitlementStatus;
  startsAt: string | null;
  expiresAt: string | null;
};

export const BANK_PRODUCTS: Partial<Record<BankSlug, ProductId>> = Object.fromEntries(
  BANK_CATALOG.filter((bank) => bank.productId).map((bank) => [bank.slug, bank.productId]),
) as Partial<Record<BankSlug, ProductId>>;

const BANK_BUNDLES: Partial<Record<BankSlug, readonly ProductId[]>> = Object.fromEntries(
  BANK_CATALOG.filter((bank) => bank.bundleProductId).map((bank) => [bank.slug, [bank.bundleProductId as ProductId]]),
) as Partial<Record<BankSlug, readonly ProductId[]>>;

export const PREVIEW_QUESTION_IDS: Record<ProductionBankSlug, readonly string[]> = {
  igcse: [
    "0580-2016-march-22-q1",
    "0580-2016-march-22-q2",
    "0580-2016-march-22-q3",
  ],
  "igcse-additional": [
    "0606-2016-march-12-q1",
    "0606-2016-march-12-q2",
    "0606-2016-march-12-q3",
  ],
  "ib-hl": [
    "2017-may-tz1-p1-q1",
    "2017-may-tz1-p1-q2",
    "2017-may-tz1-p1-q3",
  ],
  "ib-sl": [
    "2017-may-p1-tz1-q1",
    "2017-may-p1-tz1-q2",
    "2017-may-p1-tz1-q3",
  ],
  "ib-ai-hl": [
    "2021-may-tz1-p1-q1",
    "2021-may-tz1-p1-q2",
    "2021-may-tz1-p1-q3",
  ],
  "ib-ai-sl": [
    "2021-may-tz1-p1-q1",
    "2021-may-tz1-p1-q2",
    "2021-may-tz1-p1-q3",
  ],
  "ib-chemistry-hl": [
    "2020-november-tz0-hl-p1-q1",
    "2020-november-tz0-hl-p1-q2",
    "2020-november-tz0-hl-p1-q3",
  ],
  "ib-chemistry-sl": [
    "2020-november-tz0-sl-p1-q1",
    "2020-november-tz0-sl-p1-q2",
    "2020-november-tz0-sl-p1-q3",
  ],
  "ib-physics-hl": [
    "2020-november-tz0-hl-p1-q1",
    "2020-november-tz0-hl-p1-q2",
    "2020-november-tz0-hl-p1-q3",
  ],
  "ib-physics-sl": [
    "2020-november-tz0-sl-p1-q1",
    "2020-november-tz0-sl-p1-q2",
    "2020-november-tz0-sl-p1-q3",
  ],
  "ib-biology-hl": [
    "2020-november-tz0-hl-p1-q1",
    "2020-november-tz0-hl-p1-q2",
    "2020-november-tz0-hl-p1-q3",
  ],
  "ib-biology-sl": [
    "2020-november-tz0-sl-p1-q1",
    "2020-november-tz0-sl-p1-q2",
    "2020-november-tz0-sl-p1-q3",
  ],
};

export const FREE_QUESTION_YEARS: Record<ProductionBankSlug, readonly number[]> = {
  igcse: [2016, 2017, 2018],
  "igcse-additional": [2016, 2017, 2018],
  "ib-hl": [2017],
  "ib-sl": [2017],
  "ib-ai-hl": [2021],
  "ib-ai-sl": [2021],
  // IB sciences: every paper set under the 2016 guide up to 2020.
  "ib-chemistry-hl": [2016, 2017, 2018, 2019, 2020],
  "ib-chemistry-sl": [2016, 2017, 2018, 2019, 2020],
  "ib-physics-hl": [2016, 2017, 2018, 2019, 2020],
  "ib-physics-sl": [2016, 2017, 2018, 2019, 2020],
  "ib-biology-hl": [2016, 2017, 2018, 2019, 2020],
  "ib-biology-sl": [2016, 2017, 2018, 2019, 2020],
};

/**
 * The free funnel must be uniform across every bank the dashboard advertises with
 * `?free=1`. Published banks already carry explicit free years; the private release
 * banks (gated IGCSE and the gated IB Economics banks) reuse the SAME semantics with
 * their own explicit, documented, deterministic subset, so an anonymous visitor who
 * clicks an advertised free link always gets a non-empty set of real questions whose
 * assets are signed, while every other question, answer, and PDF stays gated.
 *
 * `PRIVATE_FREE_QUESTION_YEARS` — the documented older exam years per private bank
 * (IGCSE up to 2021, IB Computer Science up to 2020, IB Economics 2021, A Level Maths 2020–2021).
 * `PRIVATE_PREVIEW_QUESTION_IDS` — an explicit ID set, used only where a bank has no
 * usable year semantics. Both are authoritative, never inferred from the corpus.
 */
export const PRIVATE_FREE_QUESTION_YEARS: Partial<Record<BankSlug, readonly number[]>> = {
  "igcse-biology-0610": [2019, 2020, 2021],
  "igcse-economics-0455": [2019, 2020, 2021],
  "igcse-chemistry-0620": [2019, 2020, 2021],
  "igcse-physics-0625": [2019, 2020, 2021],
  "igcse-coordinated-sciences-0654": [2020, 2021],
  "igcse-computer-science-0478": [2019, 2020, 2021],
  "ib-computer-science-hl": [2019, 2020],
  "ib-computer-science-sl": [2019, 2020],
  // IB Business Management: Nov 2020, May 2021 and Nov 2021 (the first three sessions in the bank).
  "ib-business-management-hl": [2020, 2021],
  "ib-business-management-sl": [2020, 2021],
  // IB Psychology: May 2019, Nov 2019 and Nov 2020 (the first three sessions in the bank; there was no May 2020 exam).
  "ib-psychology-hl": [2019, 2020],
  "ib-psychology-sl": [2019, 2020],
  // IB History: May and Nov 2017 and 2018 (the first four sessions in the bank).
  "ib-history-hl": [2017, 2018],
  "ib-history-sl": [2017, 2018],
  // IB ESS: May 2019, Nov 2019 and Nov 2020 (the first three sessions in the bank; there was no May 2020 exam).
  "ib-ess-hl": [2019, 2020],
  "ib-ess-sl": [2019, 2020],
  "ib-economics-hl": [2021],
  "ib-economics-sl": [2021],
  // A Level Maths 9709: the 2020 syllabus's first two years, including the unsat May/June 2020 papers.
  "a-level-maths-9709": [2020, 2021],
  // A Level Physics 9702: the same two years, including the unsat May/June 2020 papers.
  "a-level-physics-9702": [2020, 2021],
  // A Level Chemistry 9701: the same two years, including the unsat May/June 2020 papers.
  "a-level-chemistry-9701": [2020, 2021],
  // A Level Biology 9700: the same two years, including the unsat May/June 2020 papers.
  "a-level-biology-9700": [2020, 2021],
  // A Level Economics 9708: the same two years, including the unsat May/June 2020 papers.
  "a-level-economics-9708": [2020, 2021],
  // A Level Computer Science 9618: the syllabus's first two years (2021-2022; there was no 9618 exam in 2020).
  "a-level-computer-science-9618": [2021, 2022],
  // A Level Further Mathematics 9231: the 2020 syllabus's first two years, including the unsat May/June 2020 papers.
  "a-level-further-maths-9231": [2020, 2021],
  // CBSE: 2023 main and compartment papers (the first year after the two-term 2022 exams), proposed in the CBSE plan.
  "cbse-10-maths": [2023],
  "cbse-10-science": [2023],
  "cbse-12-physics": [2023],
  "cbse-12-chemistry": [2023],
  "cbse-12-maths": [2023],
  "cbse-12-biology": [2023],
  "cbse-12-economics": [2023],
  "cbse-12-accountancy": [2023],
};

export const PRIVATE_PREVIEW_QUESTION_IDS: Partial<Record<BankSlug, readonly string[]>> = {};

/**
 * Syllabus-prefixed id (`0580-2016-…`, `0654-2021-…`, `ib-cs-2019-…`, `ibbm-2020-…`, `ibpsy-2019-…`, `ess-2019-…`; CBSE in the toolkit's form
 * `cbse12p-2025-m-111-q5` or the bank-slug form `cbse-12-physics-2024-…`), then the IB year-first form.
 */
const SYLLABUS_PREFIXED_ID = /^(?:\d{4}|ib-cs|ibbm|ibpsy|ibhist|ess|cbse\d{2}[a-z]+|cbse-\d{2}-[a-z]+)-(\d{4})-/;
const YEAR_FIRST_ID = /^(\d{4})-/;

export function questionYear(questionId: string): number | null {
  const prefixed = SYLLABUS_PREFIXED_ID.exec(questionId);
  if (prefixed) return Number(prefixed[1]);
  const yearFirst = YEAR_FIRST_ID.exec(questionId);
  return yearFirst ? Number(yearFirst[1]) : null;
}

export function freeQuestionYears(bankSlug: BankSlug): readonly number[] | undefined {
  return PRIVATE_FREE_QUESTION_YEARS[bankSlug] ?? FREE_QUESTION_YEARS[bankSlug as ProductionBankSlug];
}

/** True when the bank genuinely has a non-empty free subset to advertise. */
export function hasFreeTier(bankSlug: BankSlug): boolean {
  return Boolean(freeQuestionYears(bankSlug)?.length) || Boolean(PRIVATE_PREVIEW_QUESTION_IDS[bankSlug]?.length);
}

/** The canonical free-bank link, or the plain bank link when a bank has no free tier. */
export function bankEntryHref(bankSlug: BankSlug): string {
  return hasFreeTier(bankSlug) ? `/banks/${bankSlug}?free=1` : `/banks/${bankSlug}`;
}

export function countFreeQuestions(bankSlug: BankSlug, questions: readonly { id: string }[]): number {
  return questions.filter((question) => isPreviewQuestion(bankSlug, question.id)).length;
}

function isCurrent(entitlement: AccessEntitlement, now: Date): boolean {
  if (entitlement.status !== "active" && entitlement.status !== "trialing") return false;
  if (!entitlement.startsAt) return false;
  const startsAt = new Date(entitlement.startsAt).getTime();
  if (!Number.isFinite(startsAt) || startsAt > now.getTime()) return false;
  if (!entitlement.expiresAt) return true;
  const expiresAt = new Date(entitlement.expiresAt).getTime();
  return Number.isFinite(expiresAt) && expiresAt > now.getTime();
}

export function hasBankAccess(
  bankSlug: BankSlug,
  entitlements: readonly AccessEntitlement[],
  now = new Date(),
): boolean {
  const bankProduct = BANK_PRODUCTS[bankSlug];
  return entitlements.some(
    (entitlement) =>
      isCurrent(entitlement, now) &&
      (Boolean(bankProduct) && entitlement.productId === bankProduct || BANK_BUNDLES[bankSlug]?.includes(entitlement.productId) || entitlement.productId === "bundle_all" || entitlement.productId === "lifetime_all_access" || entitlement.productId === "exam_pass_all" ||
        ((entitlement.productId === "bundle_custom" || entitlement.productId === "exam_pass_banks") && entitlement.selectedBankIds?.includes(bankSlug))),
  );
}

export function isPreviewQuestion(bankSlug: BankSlug, questionId: string): boolean {
  const explicit = PRIVATE_PREVIEW_QUESTION_IDS[bankSlug];
  if (explicit) return explicit.includes(questionId);
  const years = freeQuestionYears(bankSlug);
  if (!years?.length) return false;
  const year = questionYear(questionId);
  return year !== null && years.includes(year);
}

export function canViewQuestionAsset(
  bankSlug: BankSlug,
  questionId: string,
  entitlements: readonly AccessEntitlement[],
  now = new Date(),
): boolean {
  return isPreviewQuestion(bankSlug, questionId) || hasBankAccess(bankSlug, entitlements, now);
}

export function canViewAnswer(
  bankSlug: BankSlug,
  questionId: string,
  entitlements: readonly AccessEntitlement[],
  now = new Date(),
): boolean {
  return isPreviewQuestion(bankSlug, questionId) || hasBankAccess(bankSlug, entitlements, now);
}

export function canExportPdf(
  bankSlug: BankSlug,
  entitlements: readonly AccessEntitlement[],
  now = new Date(),
): boolean {
  return hasBankAccess(bankSlug, entitlements, now);
}
