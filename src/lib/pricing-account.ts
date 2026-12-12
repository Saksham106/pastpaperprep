import { hasBankAccess, type AccessEntitlement, type ProductId } from "@/lib/access";
import { hasComplimentaryAllAccess } from "@/lib/complimentary-access";
import type { Bank, BankSlug } from "@/lib/banks";

/** The signed-in plan state the pricing page shows. Display only: checkout re-checks on the server. */
export type PricingAccount = {
  authenticated: boolean;
  hasPaidAccess: boolean;
  ownedBankIds: BankSlug[];
  currentPlanNames: string[];
  currentPlanProductIds: ProductId[];
  complimentaryAccess: boolean;
  manualAccess: boolean;
  /** End of the current exam pass (ISO), or null. */
  examPassUntil: string | null;
  /** The banks in a current bank-by-bank exam pass (absent for All Access or no pass): what "Add to your pass" adds to. */
  examPassBankIds?: BankSlug[];
  /** "Ask a parent to pay" is switched on (PARENT_PAY_LINK_ENABLED); display only. */
  parentPay?: boolean;
  /** Friend discount checkout would apply (an ambassador referred this buyer, no earlier purchase); display only. */
  friendDiscount?: { monthly: boolean; annual: boolean };
};

export const SIGNED_OUT_PRICING_ACCOUNT: PricingAccount = {
  authenticated: false, hasPaidAccess: false, ownedBankIds: [], currentPlanNames: [], currentPlanProductIds: [], complimentaryAccess: false, manualAccess: false, examPassUntil: null,
};

export type PricingEntitlementRow = AccessEntitlement & { source?: string; products?: { name?: string } | { name?: string }[] | null };

export function resolvePricingAccount(entitlements: readonly PricingEntitlementRow[], billingBanks: readonly Bank[], entitlementBanks: readonly Bank[]): PricingAccount {
  const ownedBankIds = billingBanks.filter(({ slug }) => hasBankAccess(slug, entitlements)).map(({ slug }) => slug);
  const hasPaidAccess = entitlementBanks.some(({ slug }) => hasBankAccess(slug, entitlements));
  const currentEntitlements = entitlements.filter((row) => billingBanks.some(({ slug }) => hasBankAccess(slug, [row])));
  const manualAccess = currentEntitlements.some((row) => row.source === "manual");
  const activeStripeAccess = currentEntitlements.some((row) => row.source === "stripe");
  // A manual All Access grant remains complimentary when stale/expired Stripe rows
  // are present, but a separately active Stripe entitlement remains billable.
  const complimentaryAccess = hasPaidAccess && hasComplimentaryAllAccess(entitlements) && !activeStripeAccess;
  const currentPlanNames = Array.from(new Set(currentEntitlements.flatMap((row) => {
    const product = Array.isArray(row.products) ? row.products[0] : row.products;
    return product?.name ? [product.name] : [];
  })));
  const passEnds = currentEntitlements
    .filter((row) => (row.productId === "exam_pass_banks" || row.productId === "exam_pass_all") && row.expiresAt)
    .map((row) => row.expiresAt as string)
    .sort();
  const passBanks = currentEntitlements.filter((row) => row.productId === "exam_pass_banks" && row.selectedBankIds?.length);
  return {
    authenticated: true,
    hasPaidAccess,
    ownedBankIds,
    currentPlanNames,
    currentPlanProductIds: currentEntitlements.map(({ productId }) => productId),
    complimentaryAccess,
    manualAccess: !activeStripeAccess && manualAccess,
    examPassUntil: passEnds.at(-1) ?? null,
    ...(passBanks.length === 1 ? { examPassBankIds: [...passBanks[0].selectedBankIds!].sort() as BankSlug[] } : {}),
  };
}

const ONE_TIME_PRODUCTS: readonly ProductId[] = ["lifetime_all_access", "exam_pass_banks", "exam_pass_all"];

/**
 * Whether /pricing gives this account its plan editor: a billed subscription, not a grant (manual or complimentary)
 * or a one-time purchase (Lifetime, exam pass). The app shell's "Add a subject" uses the same rule, so it never
 * sends a student to a page with nothing they can change.
 */
export function canChangePlan(account: Pick<PricingAccount, "hasPaidAccess" | "complimentaryAccess" | "manualAccess"> & { currentPlanProductIds: readonly ProductId[] }): boolean {
  return account.hasPaidAccess && !account.complimentaryAccess && !account.manualAccess
    && !account.currentPlanProductIds.some((id) => ONE_TIME_PRODUCTS.includes(id));
}

const PRODUCT_ID = /^[a-z0-9_]{1,64}$/;
const BANK_ID = /^[a-z0-9-]{1,64}$/;

/** Validates the account API's JSON before the page trusts it for display. */
function isFriendDiscount(value: unknown): value is { monthly: boolean; annual: boolean } {
  if (typeof value !== "object" || value === null) return false;
  const { monthly, annual } = value as Record<string, unknown>;
  return typeof monthly === "boolean" && typeof annual === "boolean" && (monthly || annual);
}

export function parsePricingAccount(value: unknown): PricingAccount | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const strings = (input: unknown, pattern?: RegExp) => Array.isArray(input) && input.every((item) => typeof item === "string" && (!pattern || pattern.test(item))) ? input as string[] : null;
  const ownedBankIds = strings(body.ownedBankIds, BANK_ID);
  const currentPlanNames = strings(body.currentPlanNames);
  const currentPlanProductIds = strings(body.currentPlanProductIds, PRODUCT_ID);
  const flags = [body.authenticated, body.hasPaidAccess, body.complimentaryAccess, body.manualAccess];
  const examPassUntil = body.examPassUntil === undefined || body.examPassUntil === null ? null
    : typeof body.examPassUntil === "string" && Number.isFinite(Date.parse(body.examPassUntil)) ? body.examPassUntil : undefined;
  if (examPassUntil === undefined) return null;
  const examPassBankIds = body.examPassBankIds === undefined ? undefined : strings(body.examPassBankIds, BANK_ID);
  if (examPassBankIds === null) return null;
  if (!ownedBankIds || !currentPlanNames || !currentPlanProductIds || flags.some((flag) => typeof flag !== "boolean")) return null;
  return {
    authenticated: body.authenticated as boolean,
    hasPaidAccess: body.hasPaidAccess as boolean,
    ownedBankIds: ownedBankIds as BankSlug[],
    currentPlanNames,
    currentPlanProductIds: currentPlanProductIds as ProductId[],
    complimentaryAccess: body.complimentaryAccess as boolean,
    manualAccess: body.manualAccess as boolean,
    examPassUntil,
    ...(examPassBankIds?.length ? { examPassBankIds: examPassBankIds as BankSlug[] } : {}),
    ...(body.parentPay === true ? { parentPay: true } : {}),
    ...(isFriendDiscount(body.friendDiscount) ? { friendDiscount: { monthly: body.friendDiscount.monthly, annual: body.friendDiscount.annual } } : {}),
  };
}
