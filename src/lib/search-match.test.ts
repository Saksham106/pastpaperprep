import { describe, expect, it } from "vitest";
import { matchesAllWords, matchesPaper, normalizeSearchText, parseSearchQuery } from "@/lib/search-match";

const text = normalizeSearchText("Number · Percentages · Compound interest and simple interest · Break-even analysis · Sets and Venn diagrams · Demand and supply");

describe("bank search matching", () => {
  it("finds every word in any order, with hyphens as spaces and an optional plural s", () => {
    for (const query of ["compound and simple interest", "break even", "breakeven analysis".replace("breakeven", "break even"), "sets questions", "supply and dem", "venn diagram", "INTEREST Compound"]) {
      const parsed = parseSearchQuery(query);
      expect(parsed, query).not.toBeNull();
      expect(matchesAllWords(text, parsed!), query).toBe(true);
    }
    expect(matchesAllWords(text, parseSearchQuery("gibbs energy")!)).toBe(false);
  });

  it("needs every word: two topics in one search find only questions on both", () => {
    expect(parseSearchQuery("number and mensuration")!.words).toEqual(["number", "mensuration"]);
    expect(matchesAllWords(text, parseSearchQuery("number and mensuration")!)).toBe(false);
  });

  it("reads paper numbers as the paper, not as text", () => {
    expect(parseSearchQuery("paper 2")).toEqual({ words: [], paper: { paper: 2 } });
    expect(parseSearchQuery("p1b")).toEqual({ words: [], paper: { component: "p1b" } });
    expect(parseSearchQuery("Paper 1B stoichiometry")).toEqual({ words: ["stoichiometry"], paper: { component: "p1b" } });
    expect(parseSearchQuery("p22 moles")).toEqual({ words: ["moles"], paper: { component: "22" } });
    expect(matchesPaper({ paper: 2, component: "22" }, parseSearchQuery("paper 2")!)).toBe(true);
    expect(matchesPaper({ paper: 4, component: "42" }, parseSearchQuery("paper 2")!)).toBe(false);
    expect(matchesPaper({ paper: 1, component: "P1B" }, parseSearchQuery("p1b")!)).toBe(true);
    expect(matchesPaper({ paper: 1, component: "1B" }, parseSearchQuery("paper 1b")!)).toBe(true);
    expect(matchesPaper({ paper: 1, component: "P1A" }, parseSearchQuery("p1b")!)).toBe(false);
    expect(matchesPaper({ paper: 2, component: "22" }, parseSearchQuery("p22")!)).toBe(true);
  });

  it("keeps a CBSE set code as one exact code, not three numbers", () => {
    expect(parseSearchQuery("55/1/1")).toEqual({ words: [], paper: { setCode: "55/1/1" } });
    expect(parseSearchQuery("55/2 capacitance")).toEqual({ words: ["capacitance"], paper: { setCode: "55/2" } });
    expect(matchesPaper({ paper: 1, component: "55/1/1" }, parseSearchQuery("55/1/1")!)).toBe(true);
    expect(matchesPaper({ paper: 1, component: "55/1/2" }, parseSearchQuery("55/1/1")!)).toBe(false);
    expect(matchesPaper({ paper: 1, component: "55/1/11" }, parseSearchQuery("55/1/1")!)).toBe(false);
    expect(matchesPaper({ paper: 1, component: "55/2/3" }, parseSearchQuery("55/2")!)).toBe(true);
    expect(matchesPaper({ paper: 1, component: "55/21/1" }, parseSearchQuery("55/2")!)).toBe(false);
    // A Cambridge code keeps its component; p22 and p1b still work.
    expect(parseSearchQuery("0620/22")).toEqual({ words: [], paper: { component: "22" } });
    expect(parseSearchQuery("p22")).toEqual({ words: [], paper: { component: "22" } });
    expect(parseSearchQuery("p1b")).toEqual({ words: [], paper: { component: "p1b" } });
  });

  it("ignores queries with nothing to match on", () => {
    expect(parseSearchQuery("questions")).toBeNull();
    expect(parseSearchQuery("  ")).toBeNull();
  });
});
