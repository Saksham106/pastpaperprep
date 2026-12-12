import { describe, expect, it } from "vitest";
import { AMBASSADOR_LEVELS, AMBASSADOR_POINTS, ambassadorProgress, parseAmbassadorHub, subjectPicksEarned, vanityCodeProblem } from "./ambassador-hub";

describe("ambassador levels", () => {
  it("climbs Starter → Bronze → Silver → Gold at 0 / 10 / 25 / 60", () => {
    expect(AMBASSADOR_LEVELS.map((level) => [level.id, level.at])).toEqual([["starter", 0], ["bronze", 10], ["silver", 25], ["gold", 60]]);
    expect(ambassadorProgress(0)).toMatchObject({ level: { id: "starter" }, next: { id: "bronze" }, toNext: 10, alongLadder: 0 });
    expect(ambassadorProgress(14)).toMatchObject({ level: { id: "bronze" }, next: { id: "silver" }, toNext: 11 });
    expect(ambassadorProgress(25).level.id).toBe("silver");
    expect(ambassadorProgress(60)).toMatchObject({ level: { id: "gold" }, next: null, toNext: 0, alongLadder: 1 });
    expect(ambassadorProgress(500).alongLadder).toBe(1);
  });

  it("places progress on an evenly spaced ladder", () => {
    // Halfway from Bronze (10) to Silver (25) is 1.5 of 3 gaps.
    expect(ambassadorProgress(17.5 * 1).alongLadder).toBeCloseTo((1 + 7 / 15) / 3);
    expect(ambassadorProgress(10).alongLadder).toBeCloseTo(1 / 3);
  });

  it("treats bad numbers and corrections below zero as zero", () => {
    expect(ambassadorProgress(-4).level.id).toBe("starter");
    expect(ambassadorProgress(Number.NaN).toNext).toBe(10);
  });

  it("a school partnership alone reaches Gold", () => {
    expect(ambassadorProgress(AMBASSADOR_POINTS.schoolPartnership).level.id).toBe("gold");
  });

  it("earns a subject pick at Bronze and another at Silver", () => {
    expect(["starter", "bronze", "silver", "gold"].map((id) => subjectPicksEarned(id as never))).toEqual([0, 1, 2, 0]);
  });
});

describe("parseAmbassadorHub", () => {
  it("is null for anyone who isn't an accepted ambassador", () => {
    expect(parseAmbassadorHub(null)).toBeNull();
    expect(parseAmbassadorHub("nope")).toBeNull();
  });

  it("keeps known items and claims and drops unsafe links", () => {
    const hub = parseAmbassadorHub({
      name: "Maya Example", country: "India", board: "a_level", link_code: "c_x", vanity_code: null,
      signed_up: 9, practising: "4", bought: 1, points_total: 14, points_month: 6,
      recent: [{ kind: "friend_bought", points: 10, at: "2026-12-01T00:00:00Z" }],
      items: [
        { id: "a", section: "reddit", kind: "thread", title: "Thread", url: "https://example.com" },
        { id: "b", section: "reddit", kind: "thread", title: "Unsafe", url: "javascript:alert(1)" },
        { id: "c", section: "nope", kind: "thread", title: "Unknown section" },
      ],
      claims: [{ id: 3, activity: "reddit_reply", item_id: "a", status: "pending" }, { id: 4, activity: "hack", status: "pending" }],
    });
    expect(hub).toMatchObject({ signedUp: 9, practising: 4, bought: 1, pointsTotal: 14, pointsMonth: 6 });
    expect(hub?.items.map((item) => [item.id, item.url])).toEqual([["a", "https://example.com"], ["b", null]]);
    expect(hub?.claims).toEqual([{ id: 3, activity: "reddit_reply", itemId: "a", note: null, status: "pending", createdAt: "" }]);
  });
});

describe("vanity codes", () => {
  it("explains the rules before the database refuses", () => {
    expect(vanityCodeProblem("  Maya ")).toBeNull();
    expect(vanityCodeProblem("maya-in")).toBeNull();
    expect(vanityCodeProblem("ab")).toMatch(/3 to 20/);
    expect(vanityCodeProblem("9lives")).toMatch(/Start with a letter/);
    expect(vanityCodeProblem("ken_dra")).toMatch(/Start with a letter/);
    expect(vanityCodeProblem("ken--dra")).toMatch(/Start with a letter/);
  });
});
