// The IB Economics course: the same thin route wrappers as IB Biology, published. Lessons follow the 2022 guide's four units plus an
// exam-skills topic; practice is by bank subtopic, except 1.4 and the exam-skills lessons (no bank label fits).
// Data-derived; all 65 lessons are written.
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
import * as homeRoute from "./ib-economics/page";
import * as lessonRoute from "./ib-economics/[topic]/[lesson]/page";

const course = getCourse("ib-economics")!;
const lessonParams = (path: string) => {
  const [, , , topic, lesson] = path.split("/");
  return { topic, lesson };
};

let saved: string | undefined;
beforeEach(() => { saved = process.env.NOTES_PREVIEW; delete process.env.NOTES_PREVIEW; });
afterEach(() => { if (saved === undefined) delete process.env.NOTES_PREVIEW; else process.env.NOTES_PREVIEW = saved; });

describe("IB Economics course", () => {
  it("is published, with 61 unit lessons and 4 exam-skills lessons, each guide line taught once", () => {
    expect(course.published).toBe(true);
    expect(courseNotesVisible(course.slug)).toBe(true);
    expect(course.items.items).toHaveLength(65);
    expect(course.lessons).toHaveLength(65);
    expect(course.topics.map((topic) => topic.label ?? topic.name)).toEqual(["Unit 1", "Unit 2", "Unit 3", "Unit 4", "Exam skills"]);
    const ids = course.items.items.flatMap((entry) => entry.bullets.map((bullet) => bullet.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(course.items.items.filter((entry) => entry.topic === 5)).toHaveLength(4);
    expect(coursePaths()).toContain(lessonPath(course, course.lessons[0]!));
    expect(Object.keys(notesLinksForBank("ib-economics-hl") ?? {}).length).toBeGreaterThan(0);
    expect(notesCardForBank("ib-economics-sl")).toBeDefined();
  });

  it("when unpublished: nothing in the sitemap and no bank links or cards", () => {
    const restore = setCoursePublishedForTests(false, "ib-economics");
    try {
      expect(course.published).toBe(false);
      expect(courseNotesVisible(course.slug)).toBe(false);
      expect(notesPaths().some((path) => path.includes(course.slug))).toBe(false);
      expect(notesLinksForBank("ib-economics-hl")).toBeUndefined();
      expect(notesCardForBank("ib-economics-sl")).toBeUndefined();
    } finally {
      restore();
    }
  });

  it("marks HL-only lessons AHL and HL-only lines inside SL lessons", () => {
    const pedLesson = course.items.items.find((entry) => entry.item === "2.6")!;
    expect(pedLesson.level).toBe("SL");
    expect(pedLesson.bullets.filter((bullet) => bullet.level === "AHL").map((bullet) => bullet.id)).toEqual(["2.5.3", "2.5.6", "2.5.D2"]);
    expect(course.items.items.find((entry) => entry.item === "3.17")!.level).toBe("AHL"); // the Keynesian multiplier, HL only
  });

  it("links a lesson to its bank subtopics at each level, and leaves exam-skills lessons without practice", () => {
    const ped = lessonPractice(course, "2.6")!;
    expect(ped.hrefs).toEqual({
      base: "/banks/ib-economics-sl?free=0&subtopic=Price+elasticity+of+demand+%28PED%29",
      extension: "/banks/ib-economics-hl?free=0&subtopic=Price+elasticity+of+demand+%28PED%29",
    });
    expect(ped.counts.extension).toBeGreaterThan(0);
    expect(lessonPractice(course, "2.6")!.more?.map((extra) => extra.name)).toEqual(["PED determinants and curve behaviour"]);
    expect(lessonPractice(course, "5.2")).toBeUndefined();
    const skills = topicStages(course, course.topics.find((topic) => topic.n === 5)!);
    expect(skills.every((stage) => stage.counts === undefined && stage.hrefs === undefined)).toBe(true);
  });

  it("renders a lesson under the preview flag at its unit URL", async () => {
    process.env.NOTES_PREVIEW = "1";
    const restore = setCourseLessonsForTests(course.slug, { ...lessonFixture, sections: [{ id: "s", heading: "Scarcity", blocks: [{ type: "text", text: "Resources are limited." }] }], before: [] }, ["1.1"]);
    try {
      const lesson = course.lessons[0];
      expect(lessonPath(course, lesson)).toBe("/revision-notes/ib-economics/introduction-to-economics/1-1-scarcity-choice-and-opportunity-cost");
      const html = renderToStaticMarkup(<>{await lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, lesson))) })}</>);
      expect(html).toContain("Resources are limited.");
      expect(html).not.toMatch(/katex-error|Biology/);
      expect((await homeRoute.generateMetadata()).alternates?.canonical).toBe("/revision-notes/ib-economics");
    } finally {
      restore();
    }
  });
});
