import { describe, expect, it } from "vitest";
import { getArticle } from "@/lib/articles";
import { examPassMonthlyCents, examPassMonths, examPassSession } from "@/lib/exam-pass";
import { formatPrice, priceForBankCount } from "@/lib/pricing-model";

describe("pricing guide exam pass comparison", () => {
  const article = getArticle("pastpaperprep-pricing-which-plan")!;
  const text = [article.answer, ...article.sections.flatMap(({ paragraphs }) => paragraphs), ...article.faqs.map(({ answer }) => answer)].join(" ");
  const counts = [1, 2, 3, 4, 5, 6] as const;
  const may2027 = examPassSession("may-jun-2027")!;

  it("quotes every monthly pass rate from the price model", () => {
    for (const banks of counts) expect(text).toContain(formatPrice(examPassMonthlyCents(banks)));
    expect(text).toContain(`${formatPrice(examPassMonthlyCents(2) - examPassMonthlyCents(1))} a month per extra bank`);
  });

  it("only claims what the arithmetic supports", () => {
    // "The annual plan's monthly rate", always below paying monthly.
    for (const banks of counts) {
      expect(examPassMonthlyCents(banks) * 12).toBe(priceForBankCount("annual", banks));
      expect(examPassMonthlyCents(banks)).toBeLessThan(priceForBankCount("monthly", banks));
    }
    // The December example: seven months of one bank, against monthly for seven months and a year of annual.
    const december = examPassMonths(may2027, new Date("2026-12-04T12:00:00Z"));
    expect(december).toBe(7);
    expect(text).toContain(`${formatPrice(december * examPassMonthlyCents(1))} for the pass, against ${formatPrice(december * priceForBankCount("monthly", 1))} paying monthly or ${formatPrice(priceForBankCount("annual", 1))} for a year`);
    const february = examPassMonths(may2027, new Date("2027-02-04T12:00:00Z"));
    expect(text).toContain(`it is ${["", "one", "two", "three", "four", "five", "six"][february]} months, so ${formatPrice(february * examPassMonthlyCents(1))}`);
    expect(text).not.toMatch(/\$29\b|\$129|\$299/);
  });
});
