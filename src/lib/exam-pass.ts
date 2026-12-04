import { getBillingBanks, type BankSlug } from "@/lib/banks";
import { MAX_CUSTOM_BANKS, validateCustomBankIds } from "@/lib/custom-bundles";

// The exam pass: pay once, access until shortly after the exam session the student picks. Prices and sessions live
// here only; the checkout route, webhook, pricing page and copy all read them. The SQL fulfilment function repeats the
// price table as a second check, so a change here needs a matching migration.

export const EXAM_PASS_CURRENCY = "usd" as const;
export const EXAM_PASS_PURCHASE_TYPE = "exam_pass" as const;
export type ExamPassProductId = "exam_pass_banks" | "exam_pass_all";
export type ExamPassTier = "banks" | "all";

/** One bank $29, each extra bank +$20 (2–5 banks $49–$109), All Access $129. Six or more banks is All Access. */
export const EXAM_PASS_PRICES = { firstBankCents: 2900, extraBankCents: 2000, allAccessCents: 12900 } as const;

export type ExamPassSessionId = "may-jun-2027" | "oct-nov-2027";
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

export const EXAM_PASS_SESSIONS: readonly ExamPassSession[] = [
  {
    id: "may-jun-2027", label: "May/June 2027", covers: "IB May, Cambridge May/June and CBSE 2027 exams",
    accessUntil: "2027-06-30T23:59:59.000Z", onSaleFrom: "2026-12-01T00:00:00.000Z", onSaleUntil: "2027-06-15T00:00:00.000Z",
  },
  {
    id: "oct-nov-2027", label: "Oct/Nov 2027", covers: "Cambridge Oct/Nov and IB November 2027 exams",
    accessUntil: "2027-11-30T23:59:59.000Z", onSaleFrom: "2027-04-01T00:00:00.000Z", onSaleUntil: "2027-11-15T00:00:00.000Z",
  },
];

export type ResolvedExamPass = {
  tier: ExamPassTier;
  productId: ExamPassProductId;
  /** Sorted bank ids for a banks pass; empty for All Access. */
  bankIds: BankSlug[];
  amountCents: number;
  currency: typeof EXAM_PASS_CURRENCY;
  session: ExamPassSession;
};

export class ExamPassInputError extends Error {}

export function examPassPriceCents(bankCount: number | "all"): number {
  if (bankCount === "all") return EXAM_PASS_PRICES.allAccessCents;
  if (!Number.isSafeInteger(bankCount) || bankCount < 1) throw new ExamPassInputError("Bank count must be positive");
  if (bankCount > MAX_CUSTOM_BANKS) return EXAM_PASS_PRICES.allAccessCents;
  return EXAM_PASS_PRICES.firstBankCents + (bankCount - 1) * EXAM_PASS_PRICES.extraBankCents;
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

function build(tier: ExamPassTier, bankIds: BankSlug[], session: ExamPassSession): ResolvedExamPass {
  return tier === "all"
    ? { tier, productId: "exam_pass_all", bankIds: [], amountCents: examPassPriceCents("all"), currency: EXAM_PASS_CURRENCY, session }
    : { tier, productId: "exam_pass_banks", bankIds, amountCents: examPassPriceCents(bankIds.length), currency: EXAM_PASS_CURRENCY, session };
}

/**
 * A new purchase from the browser: `tier` "all", or "banks" with 1+ sellable bank ids (6+ banks becomes All Access),
 * and a session that is on sale now. Throws ExamPassInputError for anything else.
 */
export function resolveExamPass(input: { tier: unknown; session: unknown; bankIds?: unknown }, now = new Date(), environment: Record<string, string | undefined> = process.env): ResolvedExamPass {
  const session = examPassSession(input.session);
  if (!session || !onSale(session, now)) throw new ExamPassInputError("This exam session is not on sale");
  if (input.tier === "all") {
    if (input.bankIds !== undefined && !(Array.isArray(input.bankIds) && input.bankIds.length === 0)) throw new ExamPassInputError("All Access takes no bank selection");
    return build("all", [], session);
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
  if (seen.size > MAX_CUSTOM_BANKS) return build("all", [], session);
  return build("banks", [...seen].sort() as BankSlug[], session);
}

/**
 * The webhook side: re-derive the pass from Checkout metadata, ignoring the on-sale window (a session can be paid a
 * little after it closes) but never the price table or the bank list. Returns null if anything is off.
 */
export function examPassFromMetadata(metadata: unknown, userId: string): ResolvedExamPass | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const value = metadata as Record<string, unknown>;
  if (value.user_id !== userId || value.purchase_type !== EXAM_PASS_PURCHASE_TYPE) return null;
  const session = examPassSession(value.pass_session);
  if (!session) return null;
  if (value.product_id === "exam_pass_all") return value.selected_bank_ids === undefined ? build("all", [], session) : null;
  if (value.product_id !== "exam_pass_banks" || typeof value.selected_bank_ids !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(value.selected_bank_ids);
    const bankIds = validateCustomBankIds(parsed);
    if (JSON.stringify(bankIds) !== value.selected_bank_ids) return null;
    return build("banks", bankIds, session);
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
    ...(pass.tier === "banks" ? { selected_bank_ids: JSON.stringify(pass.bankIds) } : {}),
    billing_intent_id: intentId,
  };
}

/** One line for FAQ, llms.txt and Pepper: "$29 for one bank, +$20 per extra bank, $129 for All Access". */
export function examPassPriceSummary(): string {
  const usd = (cents: number) => `$${cents / 100}`;
  return `${usd(EXAM_PASS_PRICES.firstBankCents)} for one bank, +${usd(EXAM_PASS_PRICES.extraBankCents)} per extra bank, ${usd(EXAM_PASS_PRICES.allAccessCents)} for All Access`;
}
