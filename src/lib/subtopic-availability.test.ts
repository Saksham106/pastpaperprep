import { describe, expect, it } from "vitest";
import rawHl from "@/data/raw/ib-hl.json";
import rawSl from "@/data/raw/ib-sl.json";
import { normalizeBankQuestions, type UnifiedQuestion } from "@/lib/questions";
import { publicMetadataToQuestion, toPublicQuestionMetadata } from "@/lib/question-index";
import { filterQuestions } from "@/lib/question-filter";
import { getSubtopicGroups } from "@/lib/taxonomy-router";
import { emptySubtopics, orderByAvailability, subtopicYearSpan } from "@/lib/subtopic-availability";
import { earlierMappingFor, filtersWithCurrentNames, primaryTopicOf } from "@/lib/earlier-syllabus";
import { loadBankQuestions } from "@/lib/question-loader";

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

describe("earlier-syllabus names", () => {
  it("maps AA HL's 2017–2020 Calculus names to the current subtopics", () => {
    expect(earlierMappingFor("ib-hl", "Applications of differentiation")).toEqual(["Second derivatives, optimization and kinematics", "Implicit differentiation, related rates and advanced optimization"]);
    expect(earlierMappingFor("ib-hl", "Graph theory and algorithms")).toBe("removed");
    expect(earlierMappingFor("igcse", "Anything")).toBeUndefined();
  });

  it("moves IB Economics' 2021-only labels into the earlier group, keeping labels used on both syllabuses", async () => {
    const questions = (await loadBankQuestions("ib-economics-hl")).map((question) => publicMetadataToQuestion(toPublicQuestionMetadata(question), "ib-economics-hl"));
    const groups = getSubtopicGroups(questions, ["Microeconomics"], []);
    expect(groups.earlier).toContain("Price ceilings");
    expect(groups.relevant).not.toContain("Price ceilings");
    expect(groups.relevant).toContain("Price controls");
    expect(groups.relevant).toContain("Positive externalities");
  });

  it("leaves years alone when swapping, so a 2018 filter that works isn't offered an empty swap (review on #611)", () => {
    const old = ["Applications of differentiation"];
    const now = ["Second derivatives, optimization and kinematics"];
    const topicOf = (label: string) => primaryTopicOf(hl, label);
    const in2018 = { topics: ["Calculus"], years: ["2018"], subtopics: old, mainTopicOnly: true };
    expect(filterQuestions(hl, in2018).length).toBeGreaterThan(0);
    const swapped2018 = filtersWithCurrentNames(in2018, old, now, topicOf);
    expect(swapped2018).toMatchObject({ years: ["2018"], subtopics: now, topics: ["Calculus"] });
    expect(filterQuestions(hl, swapped2018)).toHaveLength(0);
    const swappedRecent = filtersWithCurrentNames({ ...in2018, years: RECENT_YEARS }, old, now, topicOf);
    expect(filterQuestions(hl, swappedRecent).length).toBeGreaterThan(0);
  });

  it("adds the topic a current name's questions are mainly on, so the swap lists them (IB Economics circular flow)", async () => {
    const questions = (await loadBankQuestions("ib-economics-sl")).map((question) => publicMetadataToQuestion(toPublicQuestionMetadata(question), "ib-economics-sl"));
    const filters = { topics: ["Macroeconomics"], subtopics: ["Circular flow"], mainTopicOnly: true };
    const swapped = filtersWithCurrentNames(filters, ["Circular flow"], ["Circular flow and interdependence"], (label) => primaryTopicOf(questions, label));
    expect(swapped.topics).toHaveLength(2);
    expect(swapped.subtopics).toEqual(["Circular flow and interdependence"]);
    expect(filterQuestions(questions, swapped).length).toBeGreaterThan(0);
  });

  it("finds a topic's subtopics that no question is mainly on (0610 Plant nutrition)", async () => {
    const questions = (await loadBankQuestions("igcse-biology-0610")).map((question) => publicMetadataToQuestion(toPublicQuestionMetadata(question), "igcse-biology-0610"));
    const { relevant } = getSubtopicGroups(questions, ["Plant nutrition"], []);
    const offTopic = emptySubtopics(questions, { topics: ["Plant nutrition"] }, relevant, true);
    expect(offTopic.has("Cell structure")).toBe(true);
    expect(offTopic.has("Photosynthesis")).toBe(false);
    expect(emptySubtopics(questions, { topics: ["Plant nutrition"] }, relevant, false).has("Cell structure")).toBe(false);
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
