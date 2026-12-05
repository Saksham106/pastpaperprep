import { describe, expect, it } from "vitest";
import rawHl from "@/data/raw/ib-hl.json";
import rawSl from "@/data/raw/ib-sl.json";
import { normalizeBankQuestions, type UnifiedQuestion } from "@/lib/questions";
import { publicMetadataToQuestion, toPublicQuestionMetadata } from "@/lib/question-index";
import { filterQuestions } from "@/lib/question-filter";
import { getSubtopicGroups } from "@/lib/taxonomy-router";
import { emptySubtopics, orderByAvailability, subtopicYearSpan } from "@/lib/subtopic-availability";

// What the bank page works from: the public bank index, which drops courseEra and classification provenance.
const browserQuestions = (bank: "ib-hl" | "ib-sl", raw: unknown): UnifiedQuestion[] =>
  normalizeBankQuestions(bank, (raw as { questions: unknown[] }).questions as never[])
    .map((question) => publicMetadataToQuestion(toPublicQuestionMetadata(question), bank));

const hl = browserQuestions("ib-hl", rawHl);
const sl = browserQuestions("ib-sl", rawSl);
const CURRENT = ["Second derivatives, optimization and kinematics", "Antidifferentiation, definite integrals and area"];
const EARLIER = ["Applications of differentiation", "Applications of integration"];
const RECENT_YEARS = ["2021", "2022", "2023", "2024", "2025", "2026"];

describe("AA subtopic picker in the browser", () => {
  it("lists AA HL's current Calculus subtopics first and the 2017–2020 labels as the earlier syllabus", () => {
    const groups = getSubtopicGroups(hl, ["Calculus"], []);
    for (const label of CURRENT) expect(groups.relevant).toContain(label);
    for (const label of EARLIER) {
      expect(groups.relevant).not.toContain(label);
      expect(groups.earlier).toContain(label);
      expect(groups.other).not.toContain(label);
    }
  });

  it("keeps AA SL the same way", () => {
    const groups = getSubtopicGroups(sl, ["Calculus"], []);
    for (const label of CURRENT) expect(groups.relevant).toContain(label);
    expect(groups.earlier).toContain("Differentiation");
  });

  it("finds questions for the current labels in 2021–2026 (the reported empty filter)", () => {
    const filters = { topics: ["Calculus"], years: RECENT_YEARS, mainTopicOnly: true };
    expect(filterQuestions(hl, { ...filters, subtopics: EARLIER })).toHaveLength(0);
    expect(filterQuestions(hl, { ...filters, subtopics: CURRENT }).length).toBeGreaterThan(20);
  });
});

describe("emptySubtopics", () => {
  it("greys out earlier-syllabus labels when only 2021+ years are picked", () => {
    const empty = emptySubtopics(hl, { topics: ["Calculus"], years: RECENT_YEARS }, [...CURRENT, ...EARLIER], true);
    for (const label of EARLIER) expect(empty.has(label)).toBe(true);
    for (const label of CURRENT) expect(empty.has(label)).toBe(false);
  });

  it("ignores the subtopics already picked when deciding", () => {
    const empty = emptySubtopics(hl, { topics: ["Calculus"], years: ["2018"], subtopics: CURRENT }, EARLIER, true);
    expect(empty.size).toBe(0);
  });

  it("returns nothing to grey out with no values", () => {
    expect(emptySubtopics(hl, {}, [], false).size).toBe(0);
  });
});

describe("subtopicYearSpan and orderByAvailability", () => {
  it("names the years an earlier-syllabus group covers", () => {
    expect(subtopicYearSpan(hl, EARLIER)).toBe("2017–2020");
    expect(subtopicYearSpan(hl, ["No such label"])).toBeNull();
  });

  it("sinks empty values unless they are picked", () => {
    expect(orderByAvailability(["a", "b", "c"], new Set(["a", "b"]), ["b"])).toEqual(["b", "c", "a"]);
  });
});
