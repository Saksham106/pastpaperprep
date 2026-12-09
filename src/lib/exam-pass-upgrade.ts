import { hasBankAccess, type AccessEntitlement } from "@/lib/access";
import { getBillingBanks, getEntitlementBanks, type BankSlug } from "@/lib/banks";
import { MAX_CUSTOM_BANKS, validateCustomBankIds } from "@/lib/custom-bundles";
import {
  EXAM_PASS_CURRENCY, EXAM_PASS_MAX_MONTHS, EXAM_PASS_SESSIONS, ExamPassInputError, examPassMonths, examPassTotalCents,
  type ExamPassProductId, type ExamPassSession, type ExamPassTier,
} from "@/lib/exam-pass";

// Adding subjects to a current exam pass (owner, 2026-12-08): pay the difference for the months left. The student pays
// what the bigger pass costs for the months left, minus what their pass is worth for those same months, at the same
// pass rates. The end date never changes, and nothing is refunded for removing a subject (there is no removing).
// Upgrades are sold while the pass's session is still on sale. The SQL function upgrade_exam_pass repeats the price
// check.

export const EXAM_PASS_UPGRADE_PURCHASE_TYPE = "exam_pass_upgrade" as const;

/**
 * The pass an account holds now: its product, its banks (none for All Access) and its exam session. The checkout
 * route adds the Stripe payment behind it (`paymentIntentId`), which every upgrade is bound to.
 */
export type ExamPassHolding = { productId: ExamPassProductId; bankIds: BankSlug[]; session: ExamPassSession; paymentIntentId?: string };

export type ResolvedExamPassUpgrade = {
  from: { productId: ExamPassProductId; bankIds: BankSlug[] };
  to: { tier: ExamPassTier; productId: ExamPassProductId; bankIds: BankSlug[] };
  session: ExamPassSession;
  /** The pass payment this upgrade was priced against; the webhook refuses to apply it to any other pass. */
  basePaymentIntentId: string;
  months: number;
  /** The current pass for the months left. */
  fromCents: number;
  /** The bigger pass for the months left. */
  toCents: number;
  /** What the student pays: toCents - fromCents (always positive). */
  amountCents: number;
  currency: typeof EXAM_PASS_CURRENCY;
};

const passCount = (productId: ExamPassProductId, bankIds: readonly BankSlug[]) => productId === "exam_pass_all" ? "all" as const : bankIds.length;

/** The session whose access ends at `expiresAt` (a pass entitlement ends exactly when its session does). */
export function examPassSessionEndingAt(expiresAt: string | null | undefined): ExamPassSession | undefined {
  const end = expiresAt ? Date.parse(expiresAt) : NaN;
  return Number.isFinite(end) ? EXAM_PASS_SESSIONS.find((session) => Date.parse(session.accessUntil) === end) : undefined;
}

/** The account's current exam pass, from its plain entitlement rows. Null without exactly one current pass. */
export function examPassHolding(rows: readonly AccessEntitlement[], now = new Date()): ExamPassHolding | null {
  const banks = getEntitlementBanks();
  const current = rows.filter((row) => (row.productId === "exam_pass_banks" || row.productId === "exam_pass_all")
    && banks.some(({ slug }) => hasBankAccess(slug, [row], now)));
  if (current.length !== 1) return null;
  const row = current[0];
  const session = examPassSessionEndingAt(row.expiresAt);
  if (!session) return null;
  const productId = row.productId as ExamPassProductId;
  return { productId, bankIds: productId === "exam_pass_all" ? [] : [...(row.selectedBankIds ?? [])].sort(), session };
}

/** Whether this pass can still take more subjects now (not All Access, and its session still on sale). */
export function examPassUpgradable(holding: ExamPassHolding | null, now = new Date()): boolean {
  return Boolean(holding && holding.productId === "exam_pass_banks"
    && Date.parse(holding.session.onSaleFrom) <= now.getTime() && now.getTime() < Date.parse(holding.session.onSaleUntil)
    && examPassMonths(holding.session, now) <= EXAM_PASS_MAX_MONTHS);
}

/** Whether a bank-by-bank pass ending at `until` can take more subjects now (pricing page and app shell). */
export function examPassCanAdd(passBankIds: readonly BankSlug[] | undefined, until: string | null, now = new Date()): boolean {
  const session = examPassSessionEndingAt(until);
  return Boolean(session && passBankIds?.length && examPassUpgradable({ productId: "exam_pass_banks", bankIds: [...passBankIds], session }, now));
}

/** The price of going from `from` to `to` for `months` left. */
export function examPassUpgradeQuote(from: { productId: ExamPassProductId; bankIds: readonly BankSlug[] }, to: { productId: ExamPassProductId; bankIds: readonly BankSlug[] }, months: number) {
  const fromCents = examPassTotalCents(passCount(from.productId, from.bankIds), months);
  const toCents = examPassTotalCents(passCount(to.productId, to.bankIds), months);
  return { fromCents, toCents, amountCents: toCents - fromCents };
}

function upgradeTo(holding: ExamPassHolding, tier: ExamPassTier, bankIds: BankSlug[], months: number): ResolvedExamPassUpgrade {
  const to = tier === "all" || bankIds.length > MAX_CUSTOM_BANKS
    ? { tier: "all" as const, productId: "exam_pass_all" as const, bankIds: [] }
    : { tier: "banks" as const, productId: "exam_pass_banks" as const, bankIds: [...bankIds].sort() as BankSlug[] };
  const from = { productId: holding.productId, bankIds: holding.bankIds };
  const quote = examPassUpgradeQuote(from, to, months);
  if (quote.amountCents <= 0) throw new ExamPassInputError("That is already in your pass");
  return { from, to, session: holding.session, basePaymentIntentId: holding.paymentIntentId ?? "", months, ...quote, currency: EXAM_PASS_CURRENCY };
}

/**
 * An upgrade from the browser: `tier` "all", or "banks" with the bank ids to add (sellable, not already in the pass).
 * Six or more banks in total becomes All Access. Throws ExamPassInputError for anything else.
 */
export function resolveExamPassUpgrade(holding: ExamPassHolding | null, input: { tier: unknown; addBankIds?: unknown }, now = new Date(), environment: Record<string, string | undefined> = process.env): ResolvedExamPassUpgrade {
  if (!holding) throw new ExamPassInputError("No exam pass to add to");
  if (holding.productId === "exam_pass_all") throw new ExamPassInputError("Your pass already has every subject");
  if (!examPassUpgradable(holding, now)) throw new ExamPassInputError("This pass can no longer be changed");
  const months = examPassMonths(holding.session, now);
  if (input.tier === "all") {
    if (input.addBankIds !== undefined && !(Array.isArray(input.addBankIds) && input.addBankIds.length === 0)) throw new ExamPassInputError("All Access takes no bank selection");
    return upgradeTo(holding, "all", [], months);
  }
  if (input.tier !== "banks" || !Array.isArray(input.addBankIds) || input.addBankIds.length === 0) throw new ExamPassInputError("Choose a subject to add");
  const sellable = getBillingBanks(environment).map(({ slug }) => slug);
  const added = new Set<string>();
  for (const id of input.addBankIds) {
    if (typeof id !== "string" || !sellable.includes(id as BankSlug)) throw new ExamPassInputError("Bank is not available for checkout");
    if (holding.bankIds.includes(id as BankSlug)) throw new ExamPassInputError("That is already in your pass");
    if (added.has(id)) throw new ExamPassInputError("Duplicate bank");
    added.add(id);
  }
  return upgradeTo(holding, "banks", [...holding.bankIds, ...added] as BankSlug[], months);
}

/** Metadata on the upgrade's Checkout Session and PaymentIntent; `examPassUpgradeFromMetadata` reads it back. */
export function examPassUpgradeMetadata(upgrade: ResolvedExamPassUpgrade, userId: string, intentId: string): Record<string, string> {
  return {
    user_id: userId,
    purchase_type: EXAM_PASS_UPGRADE_PURCHASE_TYPE,
    ...examPassUpgradeProductMetadata(upgrade),
    billing_intent_id: intentId,
  };
}

/** The parts of the metadata that describe what was bought (also on the line item's product). */
export function examPassUpgradeProductMetadata(upgrade: ResolvedExamPassUpgrade): Record<string, string> {
  return {
    purchase_type: EXAM_PASS_UPGRADE_PURCHASE_TYPE,
    product_id: upgrade.to.productId,
    ...(upgrade.to.tier === "banks" ? { selected_bank_ids: JSON.stringify(upgrade.to.bankIds) } : {}),
    from_product_id: upgrade.from.productId,
    from_bank_ids: JSON.stringify(upgrade.from.bankIds),
    base_payment_intent_id: upgrade.basePaymentIntentId,
    pass_session: upgrade.session.id,
    pass_months: String(upgrade.months),
  };
}

const PAYMENT_INTENT_ID = /^pi_[A-Za-z0-9_]+$/;

/** Clock difference tolerated between the checkout route pricing the upgrade and Stripe stamping the session's `created`. */
const PRICING_CLOCK_SLACK_MS = 10 * 60 * 1000;

/**
 * The webhook side: re-derive the upgrade from Checkout metadata, never trusting its amount. The months charged must
 * match the months left when Stripe created the session (a few minutes either way). Null if anything is off.
 */
export function examPassUpgradeFromMetadata(metadata: unknown, userId: string, pricedAt: Date): ResolvedExamPassUpgrade | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const value = metadata as Record<string, unknown>;
  if (value.user_id !== userId || value.purchase_type !== EXAM_PASS_UPGRADE_PURCHASE_TYPE) return null;
  const session = EXAM_PASS_SESSIONS.find((option) => option.id === value.pass_session);
  if (!session || typeof value.pass_months !== "string" || !/^[1-9]\d?$/.test(value.pass_months)) return null;
  const months = Number(value.pass_months);
  const at = pricedAt.getTime();
  if (!Number.isFinite(at) || months > EXAM_PASS_MAX_MONTHS) return null;
  if (months < examPassMonths(session, new Date(at + PRICING_CLOCK_SLACK_MS)) || months > examPassMonths(session, new Date(at - PRICING_CLOCK_SLACK_MS))) return null;
  if (value.from_product_id !== "exam_pass_banks" || typeof value.from_bank_ids !== "string") return null;
  if (typeof value.base_payment_intent_id !== "string" || !PAYMENT_INTENT_ID.test(value.base_payment_intent_id)) return null;
  try {
    const fromBanks = validateCustomBankIds(JSON.parse(value.from_bank_ids));
    if (JSON.stringify(fromBanks) !== value.from_bank_ids) return null;
    const holding: ExamPassHolding = { productId: "exam_pass_banks", bankIds: fromBanks, session, paymentIntentId: value.base_payment_intent_id };
    if (value.product_id === "exam_pass_all") {
      return value.selected_bank_ids === undefined ? upgradeTo(holding, "all", [], months) : null;
    }
    if (value.product_id !== "exam_pass_banks" || typeof value.selected_bank_ids !== "string") return null;
    const toBanks = validateCustomBankIds(JSON.parse(value.selected_bank_ids));
    if (JSON.stringify(toBanks) !== value.selected_bank_ids || toBanks.length <= fromBanks.length || !fromBanks.every((id) => toBanks.includes(id))) return null;
    return upgradeTo(holding, "banks", toBanks, months);
  } catch {
    return null;
  }
}
