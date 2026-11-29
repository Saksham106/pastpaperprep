import { describe, expect, it } from "vitest";
import { annualSavingPercentFor, cardAnnualSaving, firstYearAnnualCents, perMonthCents } from "@/lib/annual-vs-monthly";

describe("annual vs monthly", () => {
  it("prices the first annual year at list, or at the sale tier while the sale is live", () => {
    expect(firstYearAnnualCents(1, false)).toBe(4800);
    expect(firstYearAnnualCents(1, true)).toBe(3600);
    expect(firstYearAnnualCents(2, true)).toBe(5880);
    expect(firstYearAnnualCents(4, true)).toBe(10140);
    expect(firstYearAnnualCents(6, true)).toBe(12960);
  });

  it("gives the per-month figure for either billing period", () => {
    expect(perMonthCents("monthly", 2, true)).toBe(1000);
    expect(perMonthCents("annual", 2, false)).toBe(700);
    expect(perMonthCents("annual", 2, true)).toBe(490);
    expect(perMonthCents("annual", 6, true)).toBe(1080);
  });

  it("rounds the saving down", () => {
    expect(annualSavingPercentFor(1, false)).toBe(33);
    expect(annualSavingPercentFor(1, true)).toBe(50);
    expect(annualSavingPercentFor(6, false)).toBe(28);
    expect(annualSavingPercentFor(6, true)).toBe(56);
  });

  it("shows each card's best saving, or the exact one once the bank count is known", () => {
    expect(cardAnnualSaving("single", false)).toEqual({ percent: 33, upTo: false });
    expect(cardAnnualSaving("builder", false)).toEqual({ percent: 30, upTo: true });
    expect(cardAnnualSaving("builder", true)).toEqual({ percent: 53, upTo: true });
    expect(cardAnnualSaving("builder", true, 2)).toEqual({ percent: 51, upTo: false });
    expect(cardAnnualSaving("builder", true, 1)).toEqual({ percent: 53, upTo: true });
    expect(cardAnnualSaving("all", true)).toEqual({ percent: 56, upTo: false });
  });
});
