import { describe, expect, it } from "vitest";

import { findSyllabusCode, normalizeSyllabusCode } from "@/lib/helper/syllabus-codes";

const q = (id: string, refs: string[], subtopics: string[] = ["Sub"], primaryTopic = "Topic", officialItems?: string[]) => ({ id, officialCodeRefs: refs, subtopics, primaryTopic, ...(officialItems ? { officialItems } : {}) });

describe("syllabus codes", () => {
  it("reads codes the way students type them", () => {
    expect(normalizeSyllabusCode(" d2.1 ")).toBe("D2.1");
    expect(normalizeSyllabusCode("Structure 2.2")).toBe("STRUCTURE 2.2");
    for (const bad of ["2023", "0580", "photosynthesis", "a<b>1"]) expect(normalizeSyllabusCode(bad), bad).toBeNull();
  });

  it("opens exactly the questions tagged D2.1 (the 2026-12-06 trace), not the nearest subtopic", () => {
    const questions = [q("1", ["D2.1"], ["Cell division and inheritance"], "Information, inheritance and evolution"), q("2", ["D2.1", "D2.2"], ["Cell division and inheritance"]), q("3", ["D2.2"])];
    expect(findSyllabusCode(questions, "ib-biology-sl", "d2.1")).toEqual({
      code: "D2.1", tagged: true,
      matches: [{ ref: "D2.1", questions: 2, open: 2, link: "/banks/ib-biology-sl?officialCode=D2.1", topic: "Information, inheritance and evolution", subtopics: ["Cell division and inheritance"] }],
    });
    // With an access rule, it also counts how many of them this student can open.
    expect(findSyllabusCode(questions, "ib-biology-sl", "d2.1", (question) => question.id === "1")?.matches[0]).toMatchObject({ questions: 2, open: 1 });
  });

  it("keeps the current syllabus's tags, and finds the Core and Extended versions of a bare number", () => {
    const questions = [q("1", ["current_2025:E2.7", "deterministic_v3:E2.7"]), q("2", ["current_2025:E2.7"]), q("3", ["current_2025:C2.7"])];
    const found = findSyllabusCode(questions, "igcse", "2.7");
    expect(found?.matches.map((match) => [match.ref, match.questions, match.link])).toEqual([
      ["current_2025:E2.7", 2, "/banks/igcse?officialCode=current_2025%3AE2.7"],
      ["current_2025:C2.7", 1, "/banks/igcse?officialCode=current_2025%3AC2.7"],
    ]);
  });

  it("opens a section through every point inside it in one link", () => {
    const questions = [q("1", ["2023_2025:4.3.1"]), q("2", ["2023_2025:4.3.2"]), q("3", ["2023_2025:4.30.1"])];
    expect(findSyllabusCode(questions, "igcse-economics-0455", "4.3")?.matches).toEqual([
      expect.objectContaining({ ref: "2023_2025:4.3", questions: 2, link: "/banks/igcse-economics-0455?officialCode=2023_2025%3A4.3.1&officialCode=2023_2025%3A4.3.2" }),
    ]);
  });

  it("uses AA's syllabus items, and says when a bank isn't tagged at all", () => {
    expect(findSyllabusCode([q("1", [], ["Quadratics"], "Functions", ["2.6"])], "ib-hl", "2.6")?.matches[0]).toMatchObject({ link: "/banks/ib-hl?item=2.6", questions: 1 });
    expect(findSyllabusCode([q("1", [])], "ib-physics-hl", "A.3")).toEqual({ code: "A.3", matches: [], tagged: false });
  });
});
