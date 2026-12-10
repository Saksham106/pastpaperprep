// The IGCSE Biology 0610 course: the shared route wrappers, published (hidden again when the flag is off), with items numbered by
// syllabus code (four sections split into .1/.2 halves), practising by bank subtopic in one bank split into Core and Extended routes.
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
import * as homeRoute from "./igcse-biology-0610/page";
import * as lessonRoute from "./igcse-biology-0610/[topic]/[lesson]/page";

const course = getCourse("igcse-biology-0610")!;
const lessonParams = (path: string) => {
  const [, , , topic, lesson] = path.split("/");
  return { topic, lesson };
};

let saved: string | undefined;
beforeEach(() => { saved = process.env.NOTES_PREVIEW; delete process.env.NOTES_PREVIEW; });
afterEach(() => { if (saved === undefined) delete process.env.NOTES_PREVIEW; else process.env.NOTES_PREVIEW = saved; });

describe("IGCSE Biology 0610 course", () => {
  it("is published, with 65 syllabus lessons and 5 practical-skills lessons, numbered by syllabus code", async () => {
    expect(course.published).toBe(true);
    expect(courseNotesVisible(course.slug)).toBe(true);
    expect(course.items.items).toHaveLength(70);
    expect(course.items.items.map((entry) => entry.item)).toEqual(expect.arrayContaining(["6.1.1", "6.1.2", "17.4.2", "22.5"]));
    expect(course.items.items.filter((entry) => entry.level === "Extended").map((entry) => entry.item)).toEqual(["8.4", "10.1.2", "17.2", "17.3", "17.4.2"]);
    expect(course.lessons).toHaveLength(70);
    expect(await lessonRoute.generateStaticParams()).toHaveLength(70);
    const paths = coursePaths(); // every public path; lessons are left out of the sitemap while noindex
    expect(paths).toContain("/revision-notes/igcse-biology-0610");
    for (const lesson of course.lessons) expect(paths).toContain(lessonPath(course, lesson));
    expect(notesLinksForBank("igcse-biology-0610")).toBeDefined();
  });

  it("when unpublished: no lesson params, nothing in the sitemap, no bank links", async () => {
    const restore = setCoursePublishedForTests(false, "igcse-biology-0610");
    try {
      expect(courseNotesVisible(course.slug)).toBe(false);
      expect(await lessonRoute.generateStaticParams()).toEqual([]);
      await expect(lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, course.lessons[0]))) })).rejects.toThrow();
      expect(notesPaths().some((path) => path.includes(course.slug))).toBe(false);
      expect(notesLinksForBank("igcse-biology-0610")).toBeUndefined();
    } finally {
      restore();
    }
  });

  it("gives a split item a dashed lesson URL that resolves back to it", async () => {
    process.env.NOTES_PREVIEW = "1";
    const restore = setCourseLessonsForTests(course.slug, { ...lessonFixture, sections: [{ id: "s", heading: "Photosynthesis", blocks: [{ type: "text", text: "Plants make glucose." }] }], before: [] }, ["6.1.1"]);
    try {
      const lesson = course.lessons[0];
      expect(lessonPath(course, lesson)).toBe("/revision-notes/igcse-biology-0610/plant-nutrition/6-1-1-photosynthesis-equation-chlorophyll-and-products");
      const html = renderToStaticMarkup(<>{await lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, lesson))) })}</>);
      expect(html).toContain("subtopic=Photosynthesis&amp;route=extended");
      expect(html).not.toMatch(/IB Diploma|katex-error/);
      expect((await homeRoute.generateMetadata()).alternates?.canonical).toBe("/revision-notes/igcse-biology-0610");
    } finally {
      restore();
    }
  });

  it("marks a calculated answer exactly: only graph and scale readings accept a range (errata 67)", () => {
    const loose: string[] = [];
    let numeric = 0;
    const visit = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node || typeof node !== "object") return;
      const record = node as { id?: string; answer?: { tolerance?: number }; verify?: { reading?: boolean } };
      if (record.answer && typeof record.answer.tolerance === "number") {
        numeric += 1;
        if (record.answer.tolerance > 0 && !record.verify?.reading) loose.push(record.id ?? "?");
      }
      Object.values(record).forEach(visit);
    };
    visit(course.lessons);
    expect(numeric).toBeGreaterThan(40);
    expect(loose).toEqual([]);
  });

  it("links every content lesson to its bank questions, on each level's route", () => {
    for (const entry of course.items.items) {
      const practice = lessonPractice(course, entry.item);
      if (entry.topic === 22) {
        expect(practice, entry.item).toBeUndefined(); // practical skills: the bank tags Paper 5/6 questions by content topic
        continue;
      }
      expect(practice, entry.item).toBeDefined();
      expect(practice!.counts.base + practice!.counts.extension, entry.item).toBeGreaterThan(0);
    }
    const enzymes = lessonPractice(course, "5.1")!;
    expect(enzymes.hrefs).toEqual({
      base: "/banks/igcse-biology-0610?free=0&subtopic=Enzymes&route=core",
      extension: "/banks/igcse-biology-0610?free=0&subtopic=Enzymes&route=extended",
    });
    expect(enzymes.counts.base).toBeGreaterThan(0);
    const translocation = lessonPractice(course, "8.4")!;
    expect(translocation.extensionOnly).toBe(true);
    expect(translocation.hrefs.base).toBe(translocation.hrefs.extension);
    // Older (2020–2022) questions carry the previous syllabus's labels and are linked too.
    expect(lessonPractice(course, "2.1")!.more?.map((band) => band.name)).toEqual(["Cell structure and organisation", "Levels of organisation"]);
  });
});
