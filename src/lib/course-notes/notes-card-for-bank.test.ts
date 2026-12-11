import { afterEach, describe, expect, it, vi } from "vitest";
import { notesCardForBank } from "@/lib/course-notes/group-lessons";
import { setCoursePublishedForTests } from "@/lib/course-notes/test-visibility";

afterEach(() => vi.unstubAllEnvs());

describe("notesCardForBank", () => {
  it("maps a shared Chemistry label to both lessons that teach it", () => {
    const card = notesCardForBank("ib-chemistry-hl")!;
    expect(card.courseHref).toBe("/revision-notes/ib-chemistry");
    expect(card.subtopics["The mole and reacting quantities"].map((i) => card.lessons[i].item)).toEqual(["1.6", "5.1"]);
    const mole = card.lessons.find((entry) => entry.item === "1.6")!;
    expect(mole).toMatchObject({ title: "The mole and molar mass", href: "/revision-notes/ib-chemistry/structure-1/1-6-the-mole-and-molar-mass" });
    expect(mole.minutes).toBeGreaterThan(0);
  });

  it("keeps AHL lessons off the AA SL bank and maps taxonomy groups", () => {
    const sl = notesCardForBank("ib-sl")!;
    const hl = notesCardForBank("ib-hl")!;
    expect(hl.lessons.length).toBeGreaterThan(sl.lessons.length);
    expect(Object.keys(sl.subtopics).length).toBeGreaterThan(10);
    expect(Object.keys(sl.topics)).toEqual(expect.arrayContaining(["Functions", "Calculus"]));
    for (const list of Object.values(sl.subtopics)) expect(list.every((i) => i >= 0 && i < sl.lessons.length)).toBe(true);
  });

  it("gives 0580 its lessons but no label map (the explorer ranks the shown questions)", () => {
    const card = notesCardForBank("igcse")!;
    expect(card.lessons.length).toBeGreaterThan(50);
    expect(card.subtopics).toEqual({});
    expect(card.topics.Number.href).toBe("/revision-notes/igcse-maths-0580/number");
    // Extended-only sections are marked, so a Core view can leave them out.
    const extended = card.lessons.filter((entry) => entry.extension);
    expect(extended.length).toBeGreaterThan(0);
    expect(card.lessons.find((entry) => entry.item === "1.1")?.extension).toBeUndefined();
    expect(card.lessons[card.topics.Number.lessons[0]].item).toBe("1.1");
  });

  it("gives a Chemistry bank topic the lessons of its subtopics, without a topic page", () => {
    const card = notesCardForBank("ib-chemistry-hl")!;
    const topic = card.topics["Matter, amounts and stoichiometry"];
    expect(topic.href).toBeUndefined();
    expect(topic.lessons.map((i) => card.lessons[i].item)).toEqual(expect.arrayContaining(["1.6", "5.1"]));
  });

  it("is undefined for a bank without notes, or while the course is hidden", () => {
    expect(notesCardForBank("a-level-economics-9708")).toBeUndefined();
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "ib-chemistry");
    try {
      expect(notesCardForBank("ib-chemistry-hl")).toBeUndefined();
    } finally {
      restore();
    }
  });
});
