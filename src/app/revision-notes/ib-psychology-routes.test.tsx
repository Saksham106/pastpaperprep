// The IB Psychology course: the same thin route wrappers as IB Business Management, published. Lessons follow the 2027
// guide (three approaches, research methodology, four contexts, HL extensions) plus concepts and exam skills; practice is by
// bank subtopic, except content new in 2027 (no bank label) and the exam-skills lessons.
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
import * as homeRoute from "./ib-psychology/page";
import * as lessonRoute from "./ib-psychology/[topic]/[lesson]/page";

const course = getCourse("ib-psychology")!;
const lessonParams = (path: string) => {
  const [, , , topic, lesson] = path.split("/");
  return { topic, lesson };
};

let saved: string | undefined;
beforeEach(() => { saved = process.env.NOTES_PREVIEW; delete process.env.NOTES_PREVIEW; });
afterEach(() => { if (saved === undefined) delete process.env.NOTES_PREVIEW; else process.env.NOTES_PREVIEW = saved; });

describe("IB Psychology course", () => {
  it("is published, with 74 lessons over ten topics, each guide line taught once", () => {
    expect(course.published).toBe(true);
    expect(courseNotesVisible(course.slug)).toBe(true);
    expect(course.items.items).toHaveLength(74);
    expect(course.lessons).toHaveLength(74);
    expect(course.topics.map((topic) => topic.name)).toEqual(["Biological approach", "Cognitive approach", "Sociocultural approach", "Research methodology", "Health and well-being", "Human development", "Human relationships", "Learning and cognition", "HL extensions", "Concepts and exam skills"]);
    const ids = course.items.items.flatMap((entry) => entry.bullets.map((bullet) => bullet.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(coursePaths()).toContain(lessonPath(course, course.lessons[0]!));
    expect(Object.keys(notesLinksForBank("ib-psychology-hl") ?? {}).length).toBeGreaterThan(0);
    expect(notesCardForBank("ib-psychology-sl")).toBeDefined();
  });

  it("when unpublished: nothing in the sitemap and no bank links or cards", () => {
    const restore = setCoursePublishedForTests(false, "ib-psychology");
    try {
      expect(course.published).toBe(false);
      expect(courseNotesVisible(course.slug)).toBe(false);
      expect(notesPaths().some((path) => path.includes(course.slug))).toBe(false);
      expect(notesLinksForBank("ib-psychology-hl")).toBeUndefined();
      expect(notesCardForBank("ib-psychology-sl")).toBeUndefined();
    } finally {
      restore();
    }
  });

  it("marks the HL extensions and Paper 3 AHL", () => {
    const ahl = course.items.items.filter((entry) => entry.level === "AHL").map((entry) => entry.item);
    expect(ahl).toEqual(["9.1", "9.2", "9.3", "9.4", "9.5", "9.6", "10.6"]);
  });

  it("links a lesson to its bank subtopic at each level, and leaves exam skills without practice", () => {
    const sampling = lessonPractice(course, "4.6")!;
    expect(sampling.hrefs).toEqual({
      base: "/banks/ib-psychology-sl?free=0&subtopic=Sampling+techniques",
      extension: "/banks/ib-psychology-hl?free=0&subtopic=Sampling+techniques",
    });
    expect(sampling.counts.extension).toBeGreaterThan(0);
    expect(lessonPractice(course, "10.2")).toBeUndefined();
    const skills = topicStages(course, course.topics.find((topic) => topic.n === 10)!);
    expect(skills.every((stage) => stage.counts === undefined && stage.hrefs === undefined)).toBe(true);
  });

  it("renders a lesson under the preview flag", async () => {
    process.env.NOTES_PREVIEW = "1";
    const restore = setCourseLessonsForTests(course.slug, { ...lessonFixture, sections: [{ id: "s", heading: "Sampling", blocks: [{ type: "text", text: "A stratified sample keeps the population's proportions." }] }], before: [] }, ["4.6"]);
    try {
      const lesson = course.lessons[0];
      expect(lessonPath(course, lesson)).toBe("/revision-notes/ib-psychology/research-methodology/4-6-sampling-techniques");
      const html = renderToStaticMarkup(<>{await lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, lesson))) })}</>);
      expect(html).toContain("A stratified sample keeps the population&#x27;s proportions.");
      expect((await homeRoute.generateMetadata()).alternates?.canonical).toBe("/revision-notes/ib-psychology");
    } finally {
      restore();
    }
  });
});
