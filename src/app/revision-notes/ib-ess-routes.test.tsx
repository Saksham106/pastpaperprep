// The IB ESS course: the same thin route wrappers as IB Business Management. Lessons follow the 2026 guide's eight
// topics (each subtopic's "HL only" understandings form their own AHL lesson), then the three HL lenses and an
// exam-skills topic; practice is by bank subtopic, except the exam-skills lessons. Published with all 66 lessons.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: vi.fn() }));

import { coursePaths, getCourse, lessonPath } from "@/lib/course-notes/course";
import { notesCardForBank, notesLinksForBank } from "@/lib/course-notes/group-lessons";
import { lessonPractice, topicStages } from "@/lib/course-notes/practice";
import { courseNotesVisible } from "@/lib/course-notes/visibility";
import { setCourseLessonsForTests, setCoursePublishedForTests } from "@/lib/course-notes/test-visibility";
import { lessonFixture } from "@/lib/course-notes/__fixtures__/lesson";
import { notesPaths } from "@/lib/revision-notes";
import * as homeRoute from "./ib-ess/page";
import * as lessonRoute from "./ib-ess/[topic]/[lesson]/page";

const course = getCourse("ib-ess")!;
const lessonParams = (path: string) => {
  const [, , , topic, lesson] = path.split("/");
  return { topic, lesson };
};

let saved: string | undefined;
beforeEach(() => { saved = process.env.NOTES_PREVIEW; delete process.env.NOTES_PREVIEW; });
afterEach(() => { if (saved === undefined) delete process.env.NOTES_PREVIEW; else process.env.NOTES_PREVIEW = saved; });

describe("IB ESS course", () => {
  it("is published, with 63 content lessons and 3 exam-skills lessons, each guide understanding taught once", () => {
    expect(course.published).toBe(true);
    expect(courseNotesVisible(course.slug)).toBe(true);
    expect(course.items.items).toHaveLength(66);
    expect(course.lessons).toHaveLength(66);
    expect(coursePaths()).toContain(lessonPath(course, course.lessons[0]!));
    expect(Object.keys(notesLinksForBank("ib-ess-hl") ?? {}).length).toBeGreaterThan(0);
    expect(notesCardForBank("ib-ess-sl")).toBeDefined();
    expect(course.topics.map((topic) => topic.label ?? topic.name)).toEqual(["Topic 1", "Topic 2", "Topic 3", "Topic 4", "Topic 5", "Topic 6", "Topic 7", "Topic 8", "HL lenses", "Exam skills"]);
    const ids = course.items.items.flatMap((entry) => entry.bullets.map((bullet) => bullet.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(481);
    expect(course.items.items.filter((entry) => entry.topic === 9).map((entry) => entry.item)).toEqual(["9.1", "9.2", "9.3"]);
    expect(course.items.items.filter((entry) => entry.topic === 10)).toHaveLength(3);
  });

  it("when unpublished: nothing in the sitemap and no bank links or cards", () => {
    const restore = setCoursePublishedForTests(false, "ib-ess");
    try {
      expect(course.published).toBe(false);
      expect(courseNotesVisible(course.slug)).toBe(false);
      expect(notesPaths().some((path) => path.includes(course.slug))).toBe(false);
      expect(notesLinksForBank("ib-ess-hl")).toBeUndefined();
      expect(notesCardForBank("ib-ess-sl")).toBeUndefined();
    } finally {
      restore();
    }
  });

  it("puts every HL-only understanding and every HL lens in an AHL lesson", () => {
    const level = (item: string) => course.items.items.find((entry) => entry.item === item)!.level;
    expect(level("2.2.2")).toBe("SL");
    expect(level("2.2.3")).toBe("AHL"); // productivity, MSY and ecological efficiency
    expect(level("2.3.3")).toBe("AHL"); // the nitrogen cycle
    expect(level("8.3.2")).toBe("AHL"); // photochemical smog moved to HL in the 2026 guide
    expect(["9.1", "9.2", "9.3"].map(level)).toEqual(["AHL", "AHL", "AHL"]);
    expect(level("10.1")).toBe("SL");
  });

  it("links a lesson to its bank subtopic at each level, and leaves exam skills without practice", () => {
    const pyramids = lessonPractice(course, "2.2.2")!;
    expect(pyramids.hrefs).toEqual({
      base: "/banks/ib-ess-sl?free=0&subtopic=2.2+Energy+and+biomass+in+ecosystems",
      extension: "/banks/ib-ess-hl?free=0&subtopic=2.2+Energy+and+biomass+in+ecosystems",
    });
    expect(pyramids.counts.base).toBeGreaterThan(0);
    expect(lessonPractice(course, "10.1")).toBeUndefined();
    const skills = topicStages(course, course.topics.find((topic) => topic.n === 10)!);
    expect(skills.every((stage) => stage.counts === undefined && stage.hrefs === undefined)).toBe(true);
  });

  it("renders a lesson with a data table under the preview flag", async () => {
    process.env.NOTES_PREVIEW = "1";
    const table = "$\\begin{array}{l|r} \\text{Trophic level} & \\text{Energy (kJ m}^{-2}\\text{ year}^{-1}) \\\\ \\hline \\text{Producers} & 21{,}400 \\end{array}$";
    const restore = setCourseLessonsForTests(course.slug, { ...lessonFixture, sections: [{ id: "s", heading: "Pyramids", blocks: [{ type: "text", text: "Energy flows; matter cycles." }, { type: "text", text: table }] }], before: [] }, ["2.2.2"]);
    try {
      const lesson = course.lessons[0];
      expect(lessonPath(course, lesson)).toBe("/revision-notes/ib-ess/ecology/2-2-2-productivity-food-webs-ecological-pyramids-and-bioaccumulation");
      const html = renderToStaticMarkup(<>{await lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, lesson))) })}</>);
      expect(html).toContain("Energy flows; matter cycles.");
      expect(html).toContain("katex");
      expect(html).not.toMatch(/katex-error/);
      expect((await homeRoute.generateMetadata()).alternates?.canonical).toBe("/revision-notes/ib-ess");
      expect(coursePaths()).toContain(lessonPath(course, lesson));
    } finally {
      restore();
    }
  });
});
