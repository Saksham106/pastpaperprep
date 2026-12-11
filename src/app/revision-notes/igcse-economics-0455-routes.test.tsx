// The IGCSE Economics 0455 course: the shared route wrappers, published (hidden again when the flag is off), one tier,
// items numbered by syllabus section (large sections split into .1/.2/.3), practising by bank subtopic in one bank.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: vi.fn() }));

import { coursePaths, getCourse, lessonPath } from "@/lib/course-notes/course";
import { notesLinksForBank } from "@/lib/course-notes/group-lessons";
import { lessonPractice } from "@/lib/course-notes/practice";
import { courseNotesVisible } from "@/lib/course-notes/visibility";
import { setCourseLessonsForTests, setCoursePublishedForTests } from "@/lib/course-notes/test-visibility";
import { lessonFixture } from "@/lib/course-notes/__fixtures__/lesson";
import { notesPaths } from "@/lib/revision-notes";
import * as homeRoute from "./igcse-economics-0455/page";
import * as lessonRoute from "./igcse-economics-0455/[topic]/[lesson]/page";

const course = getCourse("igcse-economics-0455")!;
const lessonParams = (path: string) => {
  const [, , , topic, lesson] = path.split("/");
  return { topic, lesson };
};

let saved: string | undefined;
beforeEach(() => { saved = process.env.NOTES_PREVIEW; delete process.env.NOTES_PREVIEW; });
afterEach(() => { if (saved === undefined) delete process.env.NOTES_PREVIEW; else process.env.NOTES_PREVIEW = saved; });

describe("IGCSE Economics 0455 course", () => {
  it("is published, single tier, with 55 syllabus lessons and 3 exam-skills lessons", async () => {
    expect(course.published).toBe(true);
    expect(courseNotesVisible(course.slug)).toBe(true);
    expect(course.levels.single).toBe(true);
    expect(Object.keys(course.banks)).toEqual(["0455"]);
    expect(course.items.items).toHaveLength(58);
    expect(course.items.items.map((entry) => entry.item)).toEqual(expect.arrayContaining(["1.1", "2.6.1", "2.10.3", "6.4.2", "7.3"]));
    expect(new Set(course.items.items.map((entry) => entry.level))).toEqual(new Set(["0455"]));
    expect(course.lessons).toHaveLength(58);
    expect(await lessonRoute.generateStaticParams()).toHaveLength(58);
    const paths = coursePaths();
    expect(paths).toContain("/revision-notes/igcse-economics-0455");
    for (const lesson of course.lessons) expect(paths).toContain(lessonPath(course, lesson));
    expect(notesLinksForBank("igcse-economics-0455")).toBeDefined();
  });

  it("when unpublished: no lesson params, nothing in the sitemap, no bank links", async () => {
    const restore = setCoursePublishedForTests(false, "igcse-economics-0455");
    try {
      expect(courseNotesVisible(course.slug)).toBe(false);
      expect(await lessonRoute.generateStaticParams()).toEqual([]);
      await expect(lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, course.lessons[0]))) })).rejects.toThrow();
      expect(notesPaths().some((path) => path.includes(course.slug))).toBe(false);
      expect(notesLinksForBank("igcse-economics-0455")).toBeUndefined();
    } finally {
      restore();
    }
  });

  it("gives a split item a dashed lesson URL that resolves back to it, with no level switch", async () => {
    process.env.NOTES_PREVIEW = "1";
    const restore = setCourseLessonsForTests(course.slug, { ...lessonFixture, sections: [{ id: "s", heading: "Measuring PED", blocks: [{ type: "text", text: "Demand responds to price." }] }], before: [] }, ["2.6.1"]);
    try {
      const lesson = course.lessons.find((entry) => entry.item === "2.6.1")!;
      expect(lessonPath(course, lesson)).toMatch(/^\/revision-notes\/igcse-economics-0455\/the-allocation-of-resources\/2-6-1-/);
      const html = renderToStaticMarkup(<>{await lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, lesson))) })}</>);
      expect(html).toContain("/banks/igcse-economics-0455?free=0&amp;subtopic=");
      expect(html).not.toContain("route=");
      expect(html).not.toMatch(/IB Diploma|katex-error|Extended only/);
      expect((await homeRoute.generateMetadata()).alternates?.canonical).toBe("/revision-notes/igcse-economics-0455");
    } finally {
      restore();
    }
  });

  it("links every content lesson to its bank questions, older-syllabus and free-year ones included", () => {
    for (const entry of course.items.items) {
      const practice = lessonPractice(course, entry.item);
      if (entry.topic === 7) {
        expect(practice, entry.item).toBeUndefined(); // exam skills: no bank label fits
        continue;
      }
      expect(practice, entry.item).toBeDefined();
      expect(practice!.counts.base, entry.item).toBeGreaterThan(0);
      expect(practice!.counts.extension, entry.item).toBe(practice!.counts.base);
    }
    const demand = lessonPractice(course, "2.2")!;
    expect(demand.hrefs.base).toBe("/banks/igcse-economics-0455?free=0&subtopic=Demand");
    expect(demand.free?.base).toBeGreaterThan(0);
  });
});
