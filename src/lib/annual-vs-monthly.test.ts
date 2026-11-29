import { describe, expect, it } from "vitest";
import { cardAnnualPerMonth, firstYearAnnualCents, perMonthCents } from "@/lib/annual-vs-monthly";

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

  it("offers each Monthly card its own annual per-month price", () => {
    expect(cardAnnualPerMonth("single", true)).toEqual({ cents: 300, from: false });
    expect(cardAnnualPerMonth("single", false)).toEqual({ cents: 400, from: false });
    expect(cardAnnualPerMonth("builder", true)).toEqual({ cents: 490, from: true });
    expect(cardAnnualPerMonth("builder", true, 1)).toEqual({ cents: 490, from: true });
    expect(cardAnnualPerMonth("builder", true, 3)).toEqual({ cents: 700, from: false });
    expect(cardAnnualPerMonth("builder", true, 4)).toEqual({ cents: 845, from: false });
    expect(cardAnnualPerMonth("builder", true, 7)).toEqual({ cents: 1080, from: false });
    expect(cardAnnualPerMonth("all", true)).toEqual({ cents: 1080, from: false });
    expect(cardAnnualPerMonth("all", false)).toEqual({ cents: 1800, from: false });
  });
});
