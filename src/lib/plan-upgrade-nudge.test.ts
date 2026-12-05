import { describe, expect, it } from "vitest";
import { examPassUpgradeNudge, planUpgradeNudge } from "@/lib/plan-upgrade-nudge";

const step = (interval: "monthly" | "annual", count: number, sale: boolean) => {
  const nudge = planUpgradeNudge(interval, count, sale);
  return nudge && [nudge.nextCount, nudge.extraPerMonthCents, nudge.extraPerYearCents, nudge.unlocksPercentOff, nudge.toAllAccess];
};

describe("plan upgrade nudge", () => {
  it("prices one more bank per month on monthly plans", () => {
    expect([1, 2, 3, 4, 5].map((count) => step("monthly", count, false))).toEqual([
      [2, 400, null, null, false], [3, 400, null, null, false], [4, 400, null, null, false], [5, 400, null, null, false], [6, 300, null, null, true],
    ]);
  });

  it("shows annual steps as the yearly difference ÷ 12, with the yearly charge alongside", () => {
    expect([1, 2, 3, 4, 5].map((count) => step("annual", count, false))).toEqual([
      [2, 300, 3600, null, false], [3, 300, 3600, null, false], [4, 300, 3600, null, false], [5, 300, 3600, null, false], [6, 200, 2400, null, true],
    ]);
  });

  it("uses first-year sale prices and names the bigger discount a step unlocks", () => {
    expect([1, 2, 3, 4, 5].map((count) => step("annual", count, true))).toEqual([
      [2, 190, 2280, 30, false], [3, 210, 2520, null, false], [4, 145, 1740, 35, false], [5, 195, 2340, null, false], [6, 40, 480, 40, true],
    ]);
  });

  it("aims at the next sale discount step, or All Access one bank before it", () => {
    const goal = (interval: "monthly" | "annual", count: number, sale: boolean) => planUpgradeNudge(interval, count, sale)?.goal ?? null;
    expect([1, 2, 3, 4, 5].map((count) => goal("annual", count, true))).toEqual([
      { count: 2, banksAway: 1, allAccess: false, percentOff: 30 },
      { count: 4, banksAway: 2, allAccess: false, percentOff: 35 },
      { count: 4, banksAway: 1, allAccess: false, percentOff: 35 },
      { count: 6, banksAway: 2, allAccess: true, percentOff: 40 },
      { count: 6, banksAway: 1, allAccess: true, percentOff: 40 },
    ]);
    expect([1, 2, 3, 4].map((count) => goal("annual", count, false))).toEqual([null, null, null, null]);
    expect(goal("monthly", 5, true)).toEqual({ count: 6, banksAway: 1, allAccess: true, percentOff: null });
  });

  it("never discounts monthly, even during the sale", () => {
    expect(step("monthly", 3, true)).toEqual(step("monthly", 3, false));
  });

  it("has no step up from All Access or an empty selection", () => {
    expect(planUpgradeNudge("annual", 6, true)).toBeNull();
    expect(planUpgradeNudge("annual", 0, true)).toBeNull();
  });
});

describe("examPassUpgradeNudge", () => {
  it("prices the next bank from what the pass costs per month", () => {
    expect(examPassUpgradeNudge(1, 7)).toMatchObject({ nextCount: 2, toAllAccess: false, extraPerMonthCents: 400, goal: null });
    expect(examPassUpgradeNudge(4, 7)).toMatchObject({ nextCount: 5, extraPerMonthCents: 300, goal: null });
    // Over a year the pass costs the annual rate, so the step is the annual step.
    expect(examPassUpgradeNudge(1, 31)).toMatchObject({ extraPerMonthCents: 300 });
  });

  it("aims at All Access one bank before it", () => {
    expect(examPassUpgradeNudge(5, 7)).toMatchObject({ nextCount: 6, toAllAccess: true, extraPerMonthCents: 400, goal: { count: 6, banksAway: 1, allAccess: true, percentOff: null } });
    expect(examPassUpgradeNudge(5, 31)).toMatchObject({ extraPerMonthCents: 200 });
  });

  it("has no step up from All Access, an empty selection or a bad count", () => {
    expect(examPassUpgradeNudge(6, 7)).toBeNull();
    expect(examPassUpgradeNudge(0, 7)).toBeNull();
    expect(examPassUpgradeNudge(Number.NaN, 7)).toBeNull();
  });
});
