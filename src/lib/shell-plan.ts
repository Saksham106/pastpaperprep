import { getBillingBanks, getEntitlementBanks } from "@/lib/banks";
import { canChangePlan, resolvePricingAccount, type PricingEntitlementRow } from "@/lib/pricing-account";

/**
 * Server only. Whether /pricing would give this account a plan to change, worked out exactly as the pricing page does
 * (same banks, same rule). The shell shows "Add a subject" only then: grants and exam passes have nothing to add there.
 */
export function shellPlanEditable(rows: readonly PricingEntitlementRow[]): boolean {
  return canChangePlan(resolvePricingAccount(rows, getBillingBanks(), getEntitlementBanks()));
}
