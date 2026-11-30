import { describe, expect, it } from "vitest";
import { filterCodes, groupByParent, matchesFilterQuery, normalizeFilterText, searchFilterOptions, subtopicParents } from "@/lib/filter-search";

describe("filter search matching", () => {
  it("is case-insensitive and matches word starts, substrings and every word in any order", () => {
    expect(matchesFilterQuery("RATIO", ["Ratio and proportion"])).toBe(true);
    expect(matchesFilterQuery("portion", ["Ratio and proportion"])).toBe(true);
    expect(matchesFilterQuery("prop ratio", ["Ratio and proportion"])).toBe(true);
    expect(matchesFilterQuery("ratio rates", ["Ratio and proportion"])).toBe(false);
    expect(matchesFilterQuery("  ", ["Anything"])).toBe(true);
  });

  it("prefers word-start matches and falls back to substrings only when none start a word", () => {
    expect(matchesFilterQuery("ratio", ["Mensuration"], "word-start")).toBe(false);
    expect(matchesFilterQuery("ratio", ["Ratio and proportion"], "word-start")).toBe(true);
    expect(matchesFilterQuery("e1.11", ["Ratio", "E1.11"], "word-start")).toBe(true);
    const lists = {
      topics: [{ value: "Mensuration", texts: ["Mensuration"] }],
      subtopics: [{ value: "Ratio and proportion", texts: ["Ratio and proportion"] }, { value: "The four operations", texts: ["The four operations"] }],
    };
    expect(searchFilterOptions("ratio", lists)).toEqual({ topics: [], subtopics: ["Ratio and proportion"] });
    expect(searchFilterOptions("portion", lists)).toEqual({ topics: [], subtopics: ["Ratio and proportion"] });
    expect(searchFilterOptions("zzz", lists)).toEqual({ topics: [], subtopics: [] });
  });

  it("ignores accents, underscores and dash styles", () => {
    expect(normalizeFilterText("One–one  Functions_Basics")).toBe("one-one functions basics");
    expect(matchesFilterQuery("one-one", ["Function terminology and one–one functions"])).toBe(true);
    expect(matchesFilterQuery("ecosysteme", ["Écosystème"])).toBe(true);
  });

  it("matches codes carried in the stored value or the bank's syllabus codes", () => {
    expect(matchesFilterQuery("1.2", ["Domain and range", "1.2 Domain and range"])).toBe(true);
    expect(filterCodes("igcse", "1.1 Types of number")).toEqual(["C1.1", "E1.1"]);
    expect(filterCodes("igcse", "Number")).toEqual(["C1", "E1"]);
    expect(matchesFilterQuery("e1.1", ["Types of number", "1.1 Types of number", ...filterCodes("igcse", "1.1 Types of number")])).toBe(true);
    expect(filterCodes("igcse-chemistry-0620", "Diffusion")).toContain("1.2");
    expect(filterCodes("igcse-coordinated-sciences-0654", "Cell structure")).toContain("B2.1");
    expect(filterCodes("a-level-maths-9709", "Anything")).toEqual([]);
    expect(filterCodes(undefined, "Anything")).toEqual([]);
  });
});

describe("subtopic parents", () => {
  it("uses the bank's controlled tree first, then the topic most questions name as primary", () => {
    const parents = subtopicParents(
      "cbse-10-science",
      ["Light", "Electricity"],
      ["Refraction of Light", "Ohm's Law", "Unlisted"],
      [
        { primaryTopic: "Electricity", subtopics: ["Ohm's Law"] },
        { primaryTopic: "Light", subtopics: ["Ohm's Law"] },
        { primaryTopic: "Electricity", subtopics: ["Ohm's Law", "Refraction of Light"] },
        { primaryTopic: "Not listed", subtopics: ["Unlisted"] },
      ],
      (topic) => (topic === "Light" ? ["Refraction of Light"] : []),
    );
    expect(parents.get("Refraction of Light")).toBe("Light");
    expect(parents.get("Ohm's Law")).toBe("Electricity");
    expect(parents.has("Unlisted")).toBe(false);
  });

  it("reads clean maths parents from the section list", () => {
    const parents = subtopicParents("igcse", [], ["1.11 Ratio and proportion"], [], () => []);
    expect(parents.get("1.11 Ratio and proportion")).toBe("Number");
  });

  it("groups matches under parents in topic order, orphans last", () => {
    const groups = groupByParent(["b1", "orphan", "a1", "b2"], new Map([["a1", "A"], ["b1", "B"], ["b2", "B"]]), ["A", "B"]);
    expect(groups).toEqual([
      { topic: "A", values: ["a1"] },
      { topic: "B", values: ["b1", "b2"] },
      { topic: null, values: ["orphan"] },
    ]);
  });
});
