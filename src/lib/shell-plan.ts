import { getBillingBanks, getEntitlementBanks } from "@/lib/banks";
import { examPassCanAdd } from "@/lib/exam-pass-upgrade";
import { canChangePlan, resolvePricingAccount, type PricingEntitlementRow } from "@/lib/pricing-account";

/**
 * Server only. What /pricing would let this account add, worked out exactly as the pricing page does (same banks,
 * same rules): true for a subscription it can edit, "pass" for an exam pass that takes more subjects ("Add to your
 * pass"), false otherwise (grants, All Access, a pass whose session is no longer on sale: support adds those).
 */
export function shellPlanEditable(rows: readonly PricingEntitlementRow[]): boolean | "pass" {
  const account = resolvePricingAccount(rows, getBillingBanks(), getEntitlementBanks());
  if (canChangePlan(account)) return true;
  return !account.complimentaryAccess && examPassCanAdd(account.examPassBankIds, account.examPassUntil) ? "pass" : false;
}
