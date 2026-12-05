import { describe, expect, it } from "vitest";
import { getArticle } from "@/lib/articles";
import { examPassAnnualRateCents, examPassMonths, examPassSession, examPassShortRateCents, examPassTotalCents } from "@/lib/exam-pass";
import { formatPrice, priceForBankCount } from "@/lib/pricing-model";

describe("pricing guide exam pass comparison", () => {
  const article = getArticle("pastpaperprep-pricing-which-plan")!;
  const text = [article.answer, ...article.sections.flatMap(({ paragraphs }) => paragraphs), ...article.faqs.map(({ answer }) => answer)].join(" ");
  const counts = [1, 2, 3, 4, 5, 6] as const;
  const may2027 = examPassSession("may-jun-2027")!;

  it("quotes every pass rate from the price model", () => {
    for (const banks of counts) expect(text).toContain(formatPrice(examPassShortRateCents(banks)));
    expect(text).toContain(`${formatPrice(examPassShortRateCents(3) - examPassShortRateCents(2))} per extra bank`);
    expect(text).toContain(`from ${formatPrice(examPassAnnualRateCents(1))} a month for one bank to ${formatPrice(examPassAnnualRateCents("all"))} for All Access`);
  });

  it("only claims what the arithmetic supports", () => {
    // "Never more than a year of the annual plan", and below paying monthly.
    for (const banks of counts) {
      expect(examPassTotalCents(banks, 12)).toBe(priceForBankCount("annual", banks));
      expect(examPassShortRateCents(banks)).toBeLessThan(priceForBankCount("monthly", banks));
    }
    // The December example: seven months of one bank, against monthly for seven months and a year of annual.
    const december = examPassMonths(may2027, new Date("2026-12-04T12:00:00Z"));
    expect(december).toBe(7);
    expect(text).toContain(`${formatPrice(examPassTotalCents(1, december))} for the pass, against ${formatPrice(december * priceForBankCount("monthly", 1))} paying monthly or ${formatPrice(priceForBankCount("annual", 1))} for a year`);
    const february = examPassMonths(may2027, new Date("2027-02-04T12:00:00Z"));
    expect(text).toContain(`it is ${["", "one", "two", "three", "four", "five", "six"][february]} months, so ${formatPrice(examPassTotalCents(1, february))}`);
    expect(text).not.toMatch(/\$29\b|\$129|\$299/);
  });
});
