import { describe, expect, it } from "vitest";
import { depthHeadline, feedCardAt, feedCardOrder, withSignupCards } from "@/lib/feed-cards";

describe("depthHeadline", () => {
  it("rounds a plan's share to a whole multiple from 1.5× up, never below 2×", () => {
    expect(depthHeadline(47, 86)).toBe("3× as many questions"); // 2.83×
    expect(depthHeadline(60, 40)).toBe("2× as many questions"); // 1.67×
    expect(depthHeadline(100, 50)).toBe("2× as many questions"); // 1.5×
    expect(depthHeadline(10, 14)).toBe("2× as many questions"); // 2.4×
    expect(depthHeadline(10, 90)).toBe("10× as many questions");
  });

  it("counts the extra questions below 1.5×, or when nothing is free", () => {
    expect(depthHeadline(100, 40)).toBe("40 more questions"); // 1.4×
    expect(depthHeadline(100, 1)).toBe("1 more question");
    expect(depthHeadline(0, 1200)).toBe("1,200 more questions");
    expect(depthHeadline(30, 0)).toBeNull();
  });
});

describe("feedCardOrder", () => {
  it("leads with the sale, then alternates two upgrade cards with one value card", () => {
    expect(feedCardOrder({ sale: true, depth: true, new_papers: true, teaser: true, pdf: true, timeline: true, notes: true, pepper: true }))
      .toEqual(["sale", "depth", "notes", "new_papers", "teaser", "pepper", "pdf", "timeline"]);
  });

  it("skips what is unavailable and carries on with whichever list remains", () => {
    expect(feedCardOrder({ teaser: true, timeline: true, pdf: true })).toEqual(["teaser", "pdf", "timeline"]);
    expect(feedCardOrder({ timeline: true, notes: true, pepper: true })).toEqual(["timeline", "notes", "pepper"]);
    expect(feedCardOrder({})).toEqual([]);
  });

  it("lets a pinned first card count toward the two-upgrade cadence", () => {
    expect(feedCardOrder({ sale: true, new_papers: true, teaser: true, notes: true, pepper: true }, "teaser"))
      .toEqual(["teaser", "sale", "notes", "new_papers", "pepper"]);
    expect(feedCardOrder({ pdf: true, notes: true }, "teaser")).toEqual(["pdf", "notes"]); // unavailable pin is ignored
  });

  it("never repeats a kind within one pass, and cycles by round for long lists", () => {
    const order = feedCardOrder({ depth: true, pdf: true, notes: true });
    expect(new Set(order).size).toBe(order.length);
    expect(feedCardAt(order, 0)).toEqual({ kind: "depth", round: 0 });
    expect(feedCardAt(order, 4)).toEqual({ kind: "pdf", round: 1 });
    expect(feedCardAt([], 0)).toBeNull();
  });

  it("gives guests the free-account card second, then after every two other cards", () => {
    expect(withSignupCards(["teaser", "sale", "notes", "new_papers", "pepper"]))
      .toEqual(["teaser", "signup", "sale", "notes", "signup", "new_papers", "pepper"]);
    expect(withSignupCards(["pdf"])).toEqual(["pdf", "signup"]);
    expect(withSignupCards([])).toEqual(["signup"]);
    // A guest sees at most four slots before the 20-question gate: the second is always the account card.
    expect(feedCardAt(withSignupCards(["teaser", "pdf", "timeline", "notes"]), 1)).toEqual({ kind: "signup", round: 0 });
  });
});
