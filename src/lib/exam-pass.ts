import { getBillingBanks, type BankSlug } from "@/lib/banks";
import { MAX_CUSTOM_BANKS, validateCustomBankIds } from "@/lib/custom-bundles";
import { PRICING_MODEL, formatPrice, priceForBankCount } from "@/lib/pricing-model";

// The exam pass: pay once for the months left until the exam session the student picks. It never costs less per month
// than the annual plan (owner rule, 2026-12-05):
//   * up to 12 months: the short-pass rate, between monthly and annual ($5 one bank, $9 two banks +$3 a bank, $22 All
//     Access), but never more in total than the annual price for the same banks;
//   * over 12 months: the annual plan's monthly rate.
// Prices and sessions live here only; the checkout route, webhook, pricing page and copy all read them. The SQL
// fulfilment function (exam_pass_total_cents) repeats the rule as a second check, so a change here needs a migration.

export const EXAM_PASS_CURRENCY = "usd" as const;
export const EXAM_PASS_PURCHASE_TYPE = "exam_pass" as const;
export type ExamPassProductId = "exam_pass_banks" | "exam_pass_all";
export type ExamPassTier = "banks" | "all";

/** Longest pass the SQL function accepts; the furthest session is about 31 months away when it goes on sale. */
export const EXAM_PASS_MAX_MONTHS = 36;

export type ExamPassSessionId = "may-jun-2027" | "oct-nov-2027" | "may-jun-2028" | "oct-nov-2028" | "may-jun-2029";
export type ExamPassSession = {
  id: ExamPassSessionId;
  /** Shown on buttons and receipts, e.g. "May/June 2027". */
  label: string;
  /** Which exams it is for, shown once under the price. */
  covers: string;
  /** Access ends at this instant (ISO). About two weeks after the last exam, rounded to month end. */
  accessUntil: string;
  /** Sold from (inclusive) until (exclusive). */
  onSaleFrom: string;
  onSaleUntil: string;
};

const may = (year: number): ExamPassSession => ({
  id: `may-jun-${year}` as ExamPassSessionId, label: `May/June ${year}`, covers: `IB May, Cambridge May/June and CBSE ${year} exams`,
  accessUntil: `${year}-06-30T23:59:59.000Z`, onSaleFrom: "2026-12-01T00:00:00.000Z", onSaleUntil: `${year}-06-15T00:00:00.000Z`,
});
const nov = (year: number): ExamPassSession => ({
  id: `oct-nov-${year}` as ExamPassSessionId, label: `Oct/Nov ${year}`, covers: `Cambridge Oct/Nov and IB November ${year} exams`,
  accessUntil: `${year}-11-30T23:59:59.000Z`, onSaleFrom: "2026-12-01T00:00:00.000Z", onSaleUntil: `${year}-11-15T00:00:00.000Z`,
});

export const EXAM_PASS_SESSIONS: readonly ExamPassSession[] = [may(2027), nov(2027), may(2028), nov(2028), may(2029)];

export type ResolvedExamPass = {
  tier: ExamPassTier;
  productId: ExamPassProductId;
  /** Sorted bank ids for a banks pass; empty for All Access. */
  bankIds: BankSlug[];
  /** Whole months charged, from when the price was set until the session ends (rounded up). */
  months: number;
  /** The one payment: examPassTotalCents for these banks and months. */
  amountCents: number;
  currency: typeof EXAM_PASS_CURRENCY;
  session: ExamPassSession;
};

export class ExamPassInputError extends Error {}

export type ExamPassBanks = number | "all";

function checkedBankCount(bankCount: ExamPassBanks): number | "all" {
  if (bankCount === "all") return "all";
  if (!Number.isSafeInteger(bankCount) || bankCount < 1) throw new ExamPassInputError("Bank count must be positive");
  return bankCount > MAX_CUSTOM_BANKS ? "all" : bankCount;
}

/** The floor: the annual plan's per-month price for these banks ($4 one bank, $7 for two +$3 a bank, $18 All Access). */
export function examPassAnnualRateCents(bankCount: ExamPassBanks): number {
  const count = checkedBankCount(bankCount);
  return count === "all" ? PRICING_MODEL.allAccess.annualCents / 12 : priceForBankCount("annual", count) / 12;
}

/** Short passes (12 months or less): between the monthly and annual rates. */
export const EXAM_PASS_SHORT_RATES = { oneBankCents: 500, builderBaseCents: 900, builderStepCents: 300, allAccessCents: 2200 } as const;

/** The per-month rate for a pass of 12 months or less: $5 one bank, $9 for two (+$3 a bank), $22 All Access. */
export function examPassShortRateCents(bankCount: ExamPassBanks): number {
  const count = checkedBankCount(bankCount);
  if (count === "all") return EXAM_PASS_SHORT_RATES.allAccessCents;
  return count === 1 ? EXAM_PASS_SHORT_RATES.oneBankCents : EXAM_PASS_SHORT_RATES.builderBaseCents + (count - 2) * EXAM_PASS_SHORT_RATES.builderStepCents;
}

/**
 * The one payment for `months`: the short rate per month, capped at the annual price while the pass covers a year or
 * less; beyond a year, the annual rate per month. Never below the annual rate per month.
 */
export function examPassTotalCents(bankCount: ExamPassBanks, months: number): number {
  if (!Number.isSafeInteger(months) || months < 1 || months > EXAM_PASS_MAX_MONTHS) throw new ExamPassInputError("Months out of range");
  return Math.min(examPassShortRateCents(bankCount) * months, examPassAnnualRateCents(bankCount) * Math.max(months, 12));
}

/** "$5", "$4.36": whole dollars without cents, otherwise two decimals. */
export function formatPassCents(cents: number): string {
  return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
}

/** What the pass works out at per month (the big number on the card), to the cent. */
export function examPassPerMonthCents(bankCount: ExamPassBanks, months: number): number {
  return Math.round(examPassTotalCents(bankCount, months) / months);
}

function addUtcMonths(date: Date, months: number): Date {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1, date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(), date.getUTCMilliseconds()));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return target;
}

/** Months from `at` until the session's access ends, counting any part month as a whole one (at least 1). */
export function examPassMonths(session: ExamPassSession, at: Date): number {
  const end = Date.parse(session.accessUntil);
  for (let months = 1; months <= EXAM_PASS_MAX_MONTHS; months += 1) if (addUtcMonths(at, months).getTime() >= end) return months;
  return EXAM_PASS_MAX_MONTHS + 1;
}

export function examPassSession(id: unknown): ExamPassSession | undefined {
  return EXAM_PASS_SESSIONS.find((session) => session.id === id);
}

function onSale(session: ExamPassSession, now: Date): boolean {
  return Date.parse(session.onSaleFrom) <= now.getTime() && now.getTime() < Date.parse(session.onSaleUntil);
}

export function examPassSessionsOnSale(now = new Date()): ExamPassSession[] {
  return EXAM_PASS_SESSIONS.filter((session) => onSale(session, now));
}

/** "30 June 2027" in UTC, for copy. */
export function formatExamPassDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));
}

function build(tier: ExamPassTier, bankIds: BankSlug[], session: ExamPassSession, months: number): ResolvedExamPass {
  const amountCents = examPassTotalCents(tier === "all" ? "all" : bankIds.length, months);
  return { tier, productId: tier === "all" ? "exam_pass_all" : "exam_pass_banks", bankIds: tier === "all" ? [] : bankIds, months, amountCents, currency: EXAM_PASS_CURRENCY, session };
}

/**
 * A new purchase from the browser: `tier` "all", or "banks" with 1+ sellable bank ids (6+ banks becomes All Access),
 * and a session that is on sale now. Priced for the months left from `now`. Throws ExamPassInputError for anything else.
 */
export function resolveExamPass(input: { tier: unknown; session: unknown; bankIds?: unknown }, now = new Date(), environment: Record<string, string | undefined> = process.env): ResolvedExamPass {
  const session = examPassSession(input.session);
  if (!session || !onSale(session, now)) throw new ExamPassInputError("This exam session is not on sale");
  const months = examPassMonths(session, now);
  if (months > EXAM_PASS_MAX_MONTHS) throw new ExamPassInputError("This exam session is not on sale");
  if (input.tier === "all") {
    if (input.bankIds !== undefined && !(Array.isArray(input.bankIds) && input.bankIds.length === 0)) throw new ExamPassInputError("All Access takes no bank selection");
    return build("all", [], session, months);
  }
  if (input.tier !== "banks" || !Array.isArray(input.bankIds)) throw new ExamPassInputError("Choose banks or All Access");
  const sellable = getBillingBanks(environment).map(({ slug }) => slug);
  const seen = new Set<string>();
  for (const id of input.bankIds) {
    if (typeof id !== "string" || !sellable.includes(id as BankSlug)) throw new ExamPassInputError("Bank is not available for checkout");
    if (seen.has(id)) throw new ExamPassInputError("Duplicate bank");
    seen.add(id);
  }
  if (seen.size === 0) throw new ExamPassInputError("Select at least one bank");
  if (seen.size > MAX_CUSTOM_BANKS) return build("all", [], session, months);
  return build("banks", [...seen].sort() as BankSlug[], session, months);
}

/** Clock difference tolerated between the checkout route pricing a pass and Stripe stamping the session's `created`. */
const PRICING_CLOCK_SLACK_MS = 10 * 60 * 1000;

/**
 * The webhook side: re-derive the pass from Checkout metadata, ignoring the on-sale window (a session can be paid a
 * little after it closes) but never the rates or the bank list. `pricedAt` is when Stripe created the Checkout Session;
 * the charged months must match the months left at that moment (a few minutes either way). Returns null if anything
 * is off.
 */
export function examPassFromMetadata(metadata: unknown, userId: string, pricedAt: Date): ResolvedExamPass | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const value = metadata as Record<string, unknown>;
  if (value.user_id !== userId || value.purchase_type !== EXAM_PASS_PURCHASE_TYPE) return null;
  const session = examPassSession(value.pass_session);
  if (!session || typeof value.pass_months !== "string" || !/^[1-9]\d?$/.test(value.pass_months)) return null;
  const months = Number(value.pass_months);
  const at = pricedAt.getTime();
  if (!Number.isFinite(at) || months > EXAM_PASS_MAX_MONTHS) return null;
  const fewest = examPassMonths(session, new Date(at + PRICING_CLOCK_SLACK_MS));
  const most = examPassMonths(session, new Date(at - PRICING_CLOCK_SLACK_MS));
  if (months < fewest || months > most) return null;
  if (value.product_id === "exam_pass_all") return value.selected_bank_ids === undefined ? build("all", [], session, months) : null;
  if (value.product_id !== "exam_pass_banks" || typeof value.selected_bank_ids !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(value.selected_bank_ids);
    const bankIds = validateCustomBankIds(parsed);
    if (JSON.stringify(bankIds) !== value.selected_bank_ids) return null;
    return build("banks", bankIds, session, months);
  } catch {
    return null;
  }
}

/** Metadata written on the Checkout Session and its PaymentIntent; `examPassFromMetadata` reads it back. */
export function examPassMetadata(pass: ResolvedExamPass, userId: string, intentId: string): Record<string, string> {
  return {
    user_id: userId,
    purchase_type: EXAM_PASS_PURCHASE_TYPE,
    product_id: pass.productId,
    pass_session: pass.session.id,
    pass_months: String(pass.months),
    ...(pass.tier === "banks" ? { selected_bank_ids: JSON.stringify(pass.bankIds) } : {}),
    billing_intent_id: intentId,
  };
}

/** One line for FAQ, llms.txt and Pepper. */
export function examPassPriceSummary(): string {
  const short = `${formatPrice(examPassShortRateCents(1))} a month for one bank, ${formatPrice(examPassShortRateCents(2))} for two plus ${formatPrice(EXAM_PASS_SHORT_RATES.builderStepCents)} per extra bank, or ${formatPrice(examPassShortRateCents("all"))} for All Access`;
  return `${short}, paid once for the months until your exams; never more than a year of the annual plan, and passes over a year cost the annual rate, ${formatPrice(examPassAnnualRateCents(1))} to ${formatPrice(examPassAnnualRateCents("all"))} a month`;
}
