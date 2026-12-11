// The IGCSE Additional Maths 0606 course: the shared route wrappers, published (hidden again when the flag is off), one lesson
// per syllabus section on a single tier (no level switch), practising by official section code in the igcse-additional bank.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: vi.fn() }));

import { coursePaths, getCourse, lessonPath } from "@/lib/course-notes/course";
import { notesCardForBank, notesLinksForBank } from "@/lib/course-notes/group-lessons";
import { lessonPractice } from "@/lib/course-notes/practice";
import { courseNotesVisible } from "@/lib/course-notes/visibility";
import { setCoursePublishedForTests } from "@/lib/course-notes/test-visibility";
import { notesPaths } from "@/lib/revision-notes";
import * as homeRoute from "./igcse-additional-maths-0606/page";
import * as lessonRoute from "./igcse-additional-maths-0606/[topic]/[lesson]/page";

const course = getCourse("igcse-additional-maths-0606")!;
const lessonParams = (path: string) => {
  const [, , , topic, lesson] = path.split("/");
  return { topic, lesson };
};

let saved: string | undefined;
beforeEach(() => { saved = process.env.NOTES_PREVIEW; delete process.env.NOTES_PREVIEW; });
afterEach(() => { if (saved === undefined) delete process.env.NOTES_PREVIEW; else process.env.NOTES_PREVIEW = saved; });

describe("IGCSE Additional Maths 0606 course", () => {
  it("is published, single-tier, with one lesson per syllabus section", async () => {
    expect(course.published).toBe(true);
    expect(courseNotesVisible(course.slug)).toBe(true);
    expect(course.levels.single).toBe(true);
    expect(course.items.items).toHaveLength(67);
    expect(course.items.items.every((entry) => entry.level === course.levels.base)).toBe(true);
    expect(course.lessons).toHaveLength(67);
    expect(await lessonRoute.generateStaticParams()).toHaveLength(67);
    const paths = coursePaths();
    expect(paths).toContain("/revision-notes/igcse-additional-maths-0606");
    for (const lesson of course.lessons) expect(paths).toContain(lessonPath(course, lesson));
    expect(notesLinksForBank("igcse-additional")).toBeDefined();
  });

  it("when unpublished: no lesson params, nothing in the sitemap, no bank links", async () => {
    const restore = setCoursePublishedForTests(false, "igcse-additional-maths-0606");
    try {
      expect(courseNotesVisible(course.slug)).toBe(false);
      expect(await lessonRoute.generateStaticParams()).toEqual([]);
      await expect(lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, course.lessons[0]))) })).rejects.toThrow();
      expect(notesPaths().some((path) => path.includes(course.slug))).toBe(false);
      expect(notesLinksForBank("igcse-additional")).toBeUndefined();
      expect(notesCardForBank("igcse-additional")).toBeUndefined();
    } finally {
      restore();
    }
  });

  it("renders a lesson with its official-code practice link and no level switch", async () => {
    const lesson = course.lessons.find((entry) => entry.item === "5.1")!;
    const html = renderToStaticMarkup(<>{await lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, lesson))) })}</>);
    expect(html).toContain("/banks/igcse-additional?officialCode=current_2025%3A5.1&amp;free=0");
    expect(html).not.toMatch(/IB Diploma|katex-error|Extended only|Core only/);
    expect((await homeRoute.generateMetadata()).alternates?.canonical).toBe("/revision-notes/igcse-additional-maths-0606");
  });

  it("says when a lesson's questions all open with a plan (12.3: one question, none from the free years)", async () => {
    const lesson = course.lessons.find((entry) => entry.item === "12.3")!;
    expect(lessonPractice(course, "12.3")).toMatchObject({ counts: { base: 1 }, free: { base: 0 } });
    const html = renderToStaticMarkup(<>{await lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, lesson))) })}</>);
    expect(html).toMatch(/None is from the free years, so it opens with a plan\./);
    expect(html).toContain("/banks/igcse-additional?officialCode=current_2025%3A12.3&amp;free=0");
    // A lesson with free questions says nothing about plans.
    const free = renderToStaticMarkup(<>{await lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, course.lessons.find((entry) => entry.item === "5.1")!))) })}</>);
    expect(free).not.toMatch(/open(s)? with a plan/);
  });

  it("links every lesson to its bank questions by official code", () => {
    for (const entry of course.items.items) {
      const practice = lessonPractice(course, entry.item);
      expect(practice, entry.item).toBeDefined();
      expect(practice!.counts.base, entry.item).toBeGreaterThan(0);
      expect(practice!.hrefs.base, entry.item).toBe(`/banks/igcse-additional?officialCode=current_2025%3A${entry.item}&free=0`);
      expect(practice!.hrefs.extension, entry.item).toBe(practice!.hrefs.base);
    }
  });

  it("gives the bank's Revise card every lesson, grouped under the bank's own topic names", () => {
    const card = notesCardForBank("igcse-additional")!;
    expect(card.courseHref).toBe("/revision-notes/igcse-additional-maths-0606");
    expect(card.lessons).toHaveLength(67);
    expect(card.lessons.some((lesson) => lesson.extension)).toBe(false);
    expect(card.topics.Calculus.href).toBe("/revision-notes/igcse-additional-maths-0606/calculus");
    expect(card.lessons[card.topics["Coordinate geometry of the circle"].lessons[0]].item).toBe("8.1");
  });
});
