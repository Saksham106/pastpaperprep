// The IB Biology course: the same thin route wrappers as IB Chemistry, published. Lessons follow the 2025
// guide's four themes plus a skills topic; practice is by bank subtopic, except the skills lessons (no bank label fits).
// Data-derived: it holds with no lessons written (as at the start) and with all 88.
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
import * as homeRoute from "./ib-biology/page";
import * as lessonRoute from "./ib-biology/[topic]/[lesson]/page";

const course = getCourse("ib-biology")!;
const lessonParams = (path: string) => {
  const [, , , topic, lesson] = path.split("/");
  return { topic, lesson };
};

let saved: string | undefined;
beforeEach(() => { saved = process.env.NOTES_PREVIEW; delete process.env.NOTES_PREVIEW; });
afterEach(() => { if (saved === undefined) delete process.env.NOTES_PREVIEW; else process.env.NOTES_PREVIEW = saved; });

describe("IB Biology course", () => {
  it("is published, with 84 theme lessons and 4 skills lessons covering every guide statement once", () => {
    expect(course.published).toBe(true);
    expect(courseNotesVisible(course.slug)).toBe(true);
    expect(course.items.items).toHaveLength(88);
    expect(course.topics.map((topic) => topic.label ?? topic.name)).toEqual(["Theme A", "Theme B", "Theme C", "Theme D", "Skills"]);
    const codes = course.items.items.flatMap((entry) => entry.bullets.map((bullet) => bullet.id)).filter((id) => /^[A-D]\d/.test(id));
    expect(codes).toHaveLength(553);
    expect(new Set(codes).size).toBe(553);
    const lesson = course.lessons[0]!;
    expect(coursePaths()).toContain(lessonPath(course, lesson));
    expect(Object.keys(notesLinksForBank("ib-biology-hl") ?? {}).length).toBeGreaterThan(0);
  });

  it("when unpublished: nothing in the sitemap and no bank links or cards", () => {
    const restore = setCoursePublishedForTests(false, "ib-biology");
    try {
      expect(course.published).toBe(false);
      expect(courseNotesVisible(course.slug)).toBe(false);
      expect(notesPaths().some((path) => path.includes(course.slug))).toBe(false);
      expect(notesLinksForBank("ib-biology-hl")).toBeUndefined();
      expect(notesCardForBank("ib-biology-sl")).toBeUndefined();
    } finally {
      restore();
    }
  });

  it("marks HL-only lessons AHL and HL-only statements inside SL lessons", () => {
    const water = course.items.items.find((entry) => entry.item === "1.1")!;
    expect(water.level).toBe("SL");
    expect(water.bullets.filter((bullet) => bullet.level === "AHL").map((bullet) => bullet.id)).toEqual(["A1.1.7", "A1.1.8"]);
    expect(course.items.items.find((entry) => entry.item === "1.4")!.level).toBe("AHL"); // Origins of cells, HL only
  });

  it("links a lesson to its bank subtopic at each level, and leaves skills lessons without practice", () => {
    const water = lessonPractice(course, "1.1")!;
    expect(water.hrefs).toEqual({
      base: "/banks/ib-biology-sl?free=0&subtopic=Biological+molecules+and+water",
      extension: "/banks/ib-biology-hl?free=0&subtopic=Biological+molecules+and+water",
    });
    expect(water.counts.base).toBeGreaterThan(0);
    expect(lessonPractice(course, "1.2")!.more?.map((extra) => extra.name)).toEqual(["Nucleic acids and gene expression"]);
    expect(lessonPractice(course, "5.2")).toBeUndefined();
    const skills = topicStages(course, course.topics.find((topic) => topic.n === 5)!);
    expect(skills.every((stage) => stage.counts === undefined && stage.hrefs === undefined)).toBe(true);
  });

  it("renders a lesson under the preview flag at its theme URL", async () => {
    process.env.NOTES_PREVIEW = "1";
    const restore = setCourseLessonsForTests(course.slug, { ...lessonFixture, sections: [{ id: "s", heading: "Water", blocks: [{ type: "text", text: "Water molecules are polar." }] }], before: [] }, ["1.1"]);
    try {
      const lesson = course.lessons[0];
      expect(lessonPath(course, lesson)).toBe("/revision-notes/ib-biology/unity-and-diversity/1-1-water");
      const html = renderToStaticMarkup(<>{await lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, lesson))) })}</>);
      expect(html).toContain("Water molecules are polar.");
      expect(html).not.toMatch(/katex-error|Chemistry/);
      expect((await homeRoute.generateMetadata()).alternates?.canonical).toBe("/revision-notes/ib-biology");
    } finally {
      restore();
    }
  });
});
