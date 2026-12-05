import { describe, expect, it } from "vitest";
import { MAX_PDF_QUESTIONS, pdfWeeklyLimitMessage, validPdfQuestionCount } from "@/lib/export-limits";

describe("PDF export limits", () => {
  it("accepts only bounded whole question counts", () => {
    expect(validPdfQuestionCount(1)).toBe(true);
    expect(validPdfQuestionCount(MAX_PDF_QUESTIONS)).toBe(true);
    expect(validPdfQuestionCount(0)).toBe(false);
    expect(validPdfQuestionCount(MAX_PDF_QUESTIONS + 1)).toBe(false);
    expect(validPdfQuestionCount(1.5)).toBe(false);
  });

  it("names the UTC day a denied worksheet fits again, or falls back without one", () => {
    expect(pdfWeeklyLimitMessage("2026-12-08")).toBe("You've reached the limit of 1,000 worksheet questions in 7 days. You can export this worksheet on Tuesday 8 December.");
    expect(pdfWeeklyLimitMessage(null)).toBe("You've reached the limit of 1,000 worksheet questions in 7 days. Try again in a few days.");
    expect(pdfWeeklyLimitMessage("not-a-date")).toContain("Try again in a few days.");
  });
});
