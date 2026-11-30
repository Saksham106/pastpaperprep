import { ANNUAL_SALE, annualSaleCents, annualSaleTierForBankCount } from "@/lib/annual-sale";
import { priceForBankCount, type BillingInterval } from "@/lib/pricing-model";

export type PlanCardMode = "single" | "builder" | "all";

/** Bank counts each plan card covers (6+ banks bill as All Access). */
const CARD_COUNTS: Record<PlanCardMode, readonly number[]> = { single: [1], builder: [2, 3, 4, 5], all: [6] };

/** What an annual plan charges for its first year: the sale tier's price while the sale is live, otherwise list. */
export function firstYearAnnualCents(bankCount: number, saleLive: boolean): number {
  const annual = priceForBankCount("annual", bankCount);
  return saleLive ? annualSaleCents(annual, ANNUAL_SALE.tiers[annualSaleTierForBankCount(bankCount)].percentOff) : annual;
}

/** The per-month figure for a bank count: the monthly price, or the first-year annual charge ÷ 12. */
export function perMonthCents(interval: BillingInterval, bankCount: number, saleLive: boolean): number {
  return interval === "monthly" ? priceForBankCount("monthly", bankCount) : Math.round(firstYearAnnualCents(bankCount, saleLive) / 12);
}

/**
 * The annual per-month price a Monthly card offers instead: the exact bank count once it's buyable,
 * otherwise the card's cheapest count ("from").
 */
export function cardAnnualPerMonth(mode: PlanCardMode, saleLive: boolean, bankCount?: number): { cents: number; from: boolean } {
  const counts = CARD_COUNTS[mode];
  const exact = bankCount !== undefined && bankCount >= counts[0] ? bankCount : undefined;
  return { cents: perMonthCents("annual", exact ?? counts[0], saleLive), from: exact === undefined && counts.length > 1 };
}
