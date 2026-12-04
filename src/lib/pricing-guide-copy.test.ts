import { describe, expect, it } from "vitest";
import { getArticle } from "@/lib/articles";
import { examPassPriceCents } from "@/lib/exam-pass";
import { formatPrice, priceForBankCount } from "@/lib/pricing-model";

describe("pricing guide exam pass comparison", () => {
  const article = getArticle("pastpaperprep-pricing-which-plan")!;
  const text = [article.answer, ...article.sections.flatMap(({ paragraphs }) => paragraphs), ...article.faqs.map(({ answer }) => answer)].join(" ");
  const counts = [1, 2, 3, 4, 5, 6] as const;
  const pass = (banks: number) => examPassPriceCents(banks >= 6 ? "all" : banks);

  it("quotes every pass price from the price model", () => {
    for (const banks of counts) expect(text).toContain(formatPrice(pass(banks)));
  });

  it("only claims what the arithmetic supports", () => {
    // "Costs less than a year of annual billing at every bank count."
    for (const banks of counts) expect(pass(banks)).toBeLessThan(priceForBankCount("annual", banks));
    // "Cheaper than monthly billing once you would pay for about five months."
    for (const banks of counts) {
      const monthly = priceForBankCount("monthly", banks);
      expect(4 * monthly).toBeLessThan(pass(banks));
      expect(6 * monthly).toBeGreaterThan(pass(banks));
    }
    // The December example: seven months of one bank monthly, a year of one bank annual.
    expect(text).toContain(`${formatPrice(7 * priceForBankCount("monthly", 1))} monthly or ${formatPrice(priceForBankCount("annual", 1))} for a year`);
    expect(text).not.toContain("$299");
  });
});
