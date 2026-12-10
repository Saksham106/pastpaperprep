// The IB Business Management course: the same thin route wrappers as IB Economics, published. Lessons follow the 2024
// guide's five units, then the business management toolkit and an exam-skills topic; practice is by bank subtopic,
// except Hofstede (no bank label) and the exam-skills lessons. Data-derived: it holds with no lessons written and with all 70.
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
import * as homeRoute from "./ib-business-management/page";
import * as lessonRoute from "./ib-business-management/[topic]/[lesson]/page";

const course = getCourse("ib-business-management")!;
const lessonParams = (path: string) => {
  const [, , , topic, lesson] = path.split("/");
  return { topic, lesson };
};

let saved: string | undefined;
beforeEach(() => { saved = process.env.NOTES_PREVIEW; delete process.env.NOTES_PREVIEW; });
afterEach(() => { if (saved === undefined) delete process.env.NOTES_PREVIEW; else process.env.NOTES_PREVIEW = saved; });

describe("IB Business Management course", () => {
  it("is published, with 52 unit lessons, 14 toolkit lessons and 4 exam-skills lessons, each guide line taught once", () => {
    expect(course.published).toBe(true);
    expect(courseNotesVisible(course.slug)).toBe(true);
    expect(course.items.items).toHaveLength(70);
    expect(course.lessons).toHaveLength(70);
    expect(course.topics.map((topic) => topic.label ?? topic.name)).toEqual(["Unit 1", "Unit 2", "Unit 3", "Unit 4", "Unit 5", "Business management toolkit", "Exam skills"]);
    const ids = course.items.items.flatMap((entry) => entry.bullets.map((bullet) => bullet.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(course.items.items.filter((entry) => entry.topic === 6)).toHaveLength(14);
    expect(course.items.items.filter((entry) => entry.topic === 7)).toHaveLength(4);
    expect(coursePaths()).toContain(lessonPath(course, course.lessons[0]!));
    expect(Object.keys(notesLinksForBank("ib-business-management-hl") ?? {}).length).toBeGreaterThan(0);
    expect(notesCardForBank("ib-business-management-sl")).toBeDefined();
  });

  it("when unpublished: nothing in the sitemap and no bank links or cards", () => {
    const restore = setCoursePublishedForTests(false, "ib-business-management");
    try {
      expect(course.published).toBe(false);
      expect(courseNotesVisible(course.slug)).toBe(false);
      expect(notesPaths().some((path) => path.includes(course.slug))).toBe(false);
      expect(notesLinksForBank("ib-business-management-hl")).toBeUndefined();
      expect(notesCardForBank("ib-business-management-sl")).toBeUndefined();
    } finally {
      restore();
    }
  });

  it("marks HL-only lessons AHL and HL-only lines inside SL lessons", () => {
    const price = course.items.items.find((entry) => entry.item === "4.7")!;
    expect(price.level).toBe("SL");
    expect(price.bullets.filter((bullet) => bullet.level === "AHL").map((bullet) => bullet.id)).toEqual(["4.5.7", "4.5.8"]);
    expect(course.items.items.find((entry) => entry.item === "2.5")!.level).toBe("AHL"); // further motivation theories
    expect(course.items.items.find((entry) => entry.item === "7.4")!.level).toBe("AHL"); // Paper 3
  });

  it("links a lesson to its bank subtopic at each level, and leaves Hofstede and exam skills without practice", () => {
    const breakEven = lessonPractice(course, "5.4")!;
    expect(breakEven.hrefs).toEqual({
      base: "/banks/ib-business-management-sl?free=0&subtopic=5.5+Break-even+analysis",
      extension: "/banks/ib-business-management-hl?free=0&subtopic=5.5+Break-even+analysis",
    });
    expect(breakEven.counts.base).toBeGreaterThan(0);
    expect(lessonPractice(course, "6.11")).toBeUndefined();
    expect(lessonPractice(course, "7.1")).toBeUndefined();
    const skills = topicStages(course, course.topics.find((topic) => topic.n === 7)!);
    expect(skills.every((stage) => stage.counts === undefined && stage.hrefs === undefined)).toBe(true);
  });

  it("renders a lesson with a money table under the preview flag", async () => {
    process.env.NOTES_PREVIEW = "1";
    const table = "$\\begin{array}{l|r} \\text{Item} & \\text{Amount (\\$)} \\\\ \\hline \\text{Fixed costs} & 2{,}200 \\end{array}$";
    const restore = setCourseLessonsForTests(course.slug, { ...lessonFixture, sections: [{ id: "s", heading: "Break-even", blocks: [{ type: "text", text: "Contribution per unit pays the fixed costs." }, { type: "text", text: table }] }], before: [] }, ["5.4"]);
    try {
      const lesson = course.lessons[0];
      expect(lessonPath(course, lesson)).toBe("/revision-notes/ib-business-management/operations-management/5-4-break-even-analysis");
      const html = renderToStaticMarkup(<>{await lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, lesson))) })}</>);
      expect(html).toContain("Contribution per unit pays the fixed costs.");
      expect(html).toContain("katex");
      expect(html).not.toMatch(/katex-error/);
      expect((await homeRoute.generateMetadata()).alternates?.canonical).toBe("/revision-notes/ib-business-management");
    } finally {
      restore();
    }
  });
});
