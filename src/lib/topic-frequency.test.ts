import { describe, expect, it } from "vitest";
import { frequencyBand, frequencyLabel, frequencySentence, measureFrequency, papersInView, type PaperFrequency } from "@/lib/topic-frequency";
import type { UnifiedQuestion } from "@/lib/questions";

const row = (paper: string, appeared: number, marks: number | null, total = 12): PaperFrequency => ({ paper, appeared, total, marks, from: "November 2024", to: "June 2026" });

describe("frequencyBand", () => {
  it("names the last 12 papers in words", () => {
    expect([12, 11, 10, 9, 6, 5, 3, 2, 0].map((n) => frequencyBand(n, 12))).toEqual(["every", "almost", "almost", "most", "most", "some", "some", "rarely", "rarely"]);
  });
  it("uses shares for shorter windows", () => {
    expect(frequencyBand(5, 5)).toBe("every");
    expect(frequencyBand(4, 5)).toBe("almost");
    expect(frequencyBand(1, 5)).toBe("rarely");
  });
});

describe("frequencySentence", () => {
  it("says one band for the route's papers when they agree, with each paper's marks", () => {
    expect(frequencySentence([row("2", 11, 6), row("4", 12, 16)])).toMatchObject({ lead: "On almost every paper.", marks: "About 6 marks on Paper 2 and 16 on Paper 4." });
    expect(frequencySentence([row("2", 12, 6), row("4", 12, 16)])).toMatchObject({ lead: "On every paper." });
    expect(frequencySentence([row("2", 6, 6), row("4", 7, 16)])).toMatchObject({ lead: "On most papers." });
    expect(frequencySentence([row("2", 12, 6), row("4", 7, 16)])).toMatchObject({ lead: "On every Paper 2 and most Paper 4s." });
  });
  it("names the paper when one is in view", () => {
    expect(frequencySentence([row("4", 12, 16)])).toMatchObject({ lead: "On every Paper 4.", marks: "Usually about 16 marks." });
    expect(frequencySentence([row("4", 7, 1)])).toMatchObject({ lead: "On most Paper 4s.", marks: "Usually about 1 mark." });
  });
  it("mixes bands and says equal marks once", () => {
    expect(frequencySentence([row("2", 11, 6), row("4", 8, 6)])).toMatchObject({ lead: "On almost every Paper 2 and most Paper 4s.", marks: "About 6 marks each time." });
  });
  it("says rarely without marks", () => {
    expect(frequencySentence([row("4", 1, 3)])).toMatchObject({ lead: "Rarely on Paper 4.", marks: null });
    expect(frequencySentence([row("2", 2, 3), row("4", 12, 16)])).toMatchObject({ lead: "On every Paper 4, rarely on Paper 2.", marks: "Usually about 16 marks." });
  });
  it("leaves marks out for more than two papers", () => {
    expect(frequencySentence([row("2", 12, 6), row("4", 12, 16), row("6", 12, 3)])).toMatchObject({ lead: "On every paper.", marks: null });
  });
  it("keeps the exact counts for hover", () => {
    expect(frequencySentence([row("4", 11, 16)])?.detail).toBe("Paper 4: 11 of the last 12 (November 2024 to June 2026)");
  });
  it("says nothing with too few complete papers", () => {
    expect(frequencySentence([row("4", 3, 5, 3)])).toBeNull();
    expect(frequencySentence([])).toBeNull();
  });
});

describe("frequencyLabel", () => {
  it("is one topic or one subtopic, never a status label or several", () => {
    expect(frequencyLabel({ topics: ["Trigonometry"] })).toEqual({ topic: "Trigonometry" });
    expect(frequencyLabel({ topics: ["Trigonometry"], subtopics: ["Bounds"] })).toEqual({ subtopic: "Bounds" });
    expect(frequencyLabel({ topics: ["A", "B"] })).toBeNull();
    expect(frequencyLabel({ subtopics: ["A", "B"] })).toBeNull();
    expect(frequencyLabel({ topics: ["Earlier syllabus topics"] })).toBeNull();
    expect(frequencyLabel({})).toBeNull();
  });
});

describe("papersInView", () => {
  const data = { papers: ["1", "2", "3", "4"].map((paper) => ({ paper, from: "", to: "", sittings: [] })) };
  it("prefers ticked papers, then the route's papers", () => {
    expect(papersInView(data, ["4"], [2, 4])).toEqual(["4"]);
    expect(papersInView(data, [], [2, 4])).toEqual(["2", "4"]);
    expect(papersInView(data, undefined, undefined)).toEqual(["1", "2", "3", "4"]);
  });
});

describe("papersInView for IB Papers 1A and 1B", () => {
  const data = { papers: ["1a", "1b", "2"].map((paper) => ({ paper, from: "", to: "", sittings: [] })) };
  it("reads a ticked Paper 1 as both parts, and a ticked component as one", () => {
    expect(papersInView(data, ["1"], undefined)).toEqual(["1a", "1b"]);
    expect(papersInView(data, ["1"], undefined, ["P1B"])).toEqual(["1b"]);
    expect(papersInView(data, undefined, undefined, ["P2"])).toEqual(["2"]);
  });
});

describe("measureFrequency", () => {
  const question = (id: string, topic: string) => ({ id, primaryTopic: topic, topics: [topic], secondaryTopics: [], subtopics: [], skills: [], granularLabels: [], marks: 4, bankSlug: "igcse" }) as unknown as UnifiedQuestion;
  const data = { papers: [{ paper: "4", from: "June 2025", to: "June 2026", sittings: [["a1", "a2"], ["b1", "b2"], ["c1", "c2"], ["d1", "d2"]] }] };
  const full = ["a1", "b1", "c1", "d1"].map((id) => question(id, "Trigonometry")).concat(["a2", "b2", "c2", "d2"].map((id) => question(id, "Algebra")));
  it("counts nothing until every question of the papers is loaded", () => {
    expect(measureFrequency(data, full.slice(0, 5), { topic: "Trigonometry" })).toEqual([]);
    expect(measureFrequency(data, full, { topic: "Trigonometry" })).toMatchObject([{ paper: "4", appeared: 4, total: 4, marks: 4 }]);
  });
});
