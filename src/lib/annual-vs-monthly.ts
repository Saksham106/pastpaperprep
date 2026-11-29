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

/** Whole percent saved over 12 monthly payments by paying annually, rounded down so it's never overstated. */
export function annualSavingPercentFor(bankCount: number, saleLive: boolean): number {
  const twelveMonths = priceForBankCount("monthly", bankCount) * 12;
  return Math.floor(((twelveMonths - firstYearAnnualCents(bankCount, saleLive)) * 100) / twelveMonths);
}

/** The saving shown on a card: its exact bank count when known, else the best across the counts it covers. */
export function cardAnnualSaving(mode: PlanCardMode, saleLive: boolean, bankCount?: number): { percent: number; upTo: boolean } {
  const counts = CARD_COUNTS[mode];
  if (bankCount !== undefined && counts.includes(bankCount)) return { percent: annualSavingPercentFor(bankCount, saleLive), upTo: false };
  const percents = counts.map((count) => annualSavingPercentFor(count, saleLive));
  return { percent: Math.max(...percents), upTo: new Set(percents).size > 1 };
}
