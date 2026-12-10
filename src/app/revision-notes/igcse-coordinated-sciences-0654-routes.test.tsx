// The IGCSE Co-ordinated Sciences 0654 course: the shared route wrappers, published (hidden again when the flag is off), with items
// numbered by lettered syllabus code (B/C/P, plus PS for practical skills; two sections split into .1/.2 halves), lowercase
// lesson URLs, and practice by bank subtopic in one bank split into Core and Extended routes.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: vi.fn() }));

import { coursePaths, getCourse, lessonPath } from "@/lib/course-notes/course";
import { notesLinksForBank } from "@/lib/course-notes/group-lessons";
import { parseInline } from "@/lib/course-notes/inline";
import { lessonPractice } from "@/lib/course-notes/practice";
import { courseNotesVisible } from "@/lib/course-notes/visibility";
import { setCourseLessonsForTests, setCoursePublishedForTests } from "@/lib/course-notes/test-visibility";
import { lessonFixture } from "@/lib/course-notes/__fixtures__/lesson";
import { notesPaths } from "@/lib/revision-notes";
import * as homeRoute from "./igcse-coordinated-sciences-0654/page";
import * as lessonRoute from "./igcse-coordinated-sciences-0654/[topic]/[lesson]/page";

const SLUG = "igcse-coordinated-sciences-0654";
const course = getCourse(SLUG)!;
const lessonParams = (path: string) => {
  const [, , , topic, lesson] = path.split("/");
  return { topic, lesson };
};

let saved: string | undefined;
beforeEach(() => { saved = process.env.NOTES_PREVIEW; delete process.env.NOTES_PREVIEW; });
afterEach(() => { if (saved === undefined) delete process.env.NOTES_PREVIEW; else process.env.NOTES_PREVIEW = saved; });

describe("IGCSE Co-ordinated Sciences 0654 course", () => {
  it("is published, with 144 syllabus lessons and 5 practical-skills lessons, numbered by lettered syllabus code", async () => {
    expect(course.published).toBe(true);
    expect(courseNotesVisible(course.slug)).toBe(true);
    expect(course.items.items).toHaveLength(149);
    expect(course.items.items.map((entry) => entry.item)).toEqual(expect.arrayContaining(["B1.1", "B10.1.1", "B10.1.2", "C12.5", "P6.2.3", "PS1.5"]));
    expect(course.topics.map((topic) => topic.label)).toEqual(expect.arrayContaining(["B1", "C12", "P6", "Papers 5–6"]));
    expect(course.lessons).toHaveLength(149);
    expect(await lessonRoute.generateStaticParams()).toHaveLength(149);
    const paths = coursePaths(); // every public path; lessons are left out of the sitemap while noindex
    expect(paths).toContain(`/revision-notes/${SLUG}`);
    for (const lesson of course.lessons) expect(paths).toContain(lessonPath(course, lesson));
    expect(notesLinksForBank(SLUG)).toBeDefined();
  });

  it("when unpublished: no lesson params, nothing in the sitemap, no bank links", async () => {
    const restore = setCoursePublishedForTests(false, SLUG);
    try {
      expect(courseNotesVisible(course.slug)).toBe(false);
      expect(await lessonRoute.generateStaticParams()).toEqual([]);
      await expect(lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, course.lessons[0]))) })).rejects.toThrow();
      expect(notesPaths().some((path) => path.includes(course.slug))).toBe(false);
      expect(notesLinksForBank(SLUG)).toBeUndefined();
    } finally {
      restore();
    }
  });

  it("gives a lettered item a lowercase dashed lesson URL that resolves back to it", async () => {
    process.env.NOTES_PREVIEW = "1";
    const restore = setCourseLessonsForTests(course.slug, { ...lessonFixture, sections: [{ id: "s", heading: "Photosynthesis", blocks: [{ type: "text", text: "Plants make glucose." }] }], before: [] }, ["B6.1"]);
    try {
      const lesson = course.lessons[0];
      expect(lessonPath(course, lesson)).toMatch(/^\/revision-notes\/igcse-coordinated-sciences-0654\/plant-nutrition\/b6-1-[a-z0-9-]+$/);
      const html = renderToStaticMarkup(<>{await lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, lesson))) })}</>);
      expect(html).toContain("subtopic=Photosynthesis&amp;route=extended");
      expect(html).not.toMatch(/IB Diploma|katex-error/);
      expect((await homeRoute.generateMetadata()).alternates?.canonical).toBe(`/revision-notes/${SLUG}`);
    } finally {
      restore();
    }
  });

  it("parses lesson links with lettered ids", () => {
    expect(parseInline("See {{lesson:B3.1}} and {{lesson:PS1.2}}.").filter((node) => node.kind === "lesson").map((node) => (node as { item: string }).item)).toEqual(["B3.1", "PS1.2"]);
  });

  it("links every lesson, practical skills included, to its bank questions on each level's route", () => {
    for (const entry of course.items.items) {
      const practice = lessonPractice(course, entry.item);
      expect(practice, entry.item).toBeDefined();
      expect(practice!.counts.base + practice!.counts.extension, entry.item).toBeGreaterThan(0);
    }
    const enzymes = lessonPractice(course, "B5.1")!;
    expect(enzymes.hrefs).toEqual({
      base: `/banks/${SLUG}?free=0&subtopic=Enzymes&route=core`,
      extension: `/banks/${SLUG}?free=0&subtopic=Enzymes&route=extended`,
    });
    expect(enzymes.counts.base).toBeGreaterThan(0);
    const translocation = lessonPractice(course, "B8.4")!;
    expect(translocation.extensionOnly).toBe(true);
    expect(translocation.hrefs.base).toBe(translocation.hrefs.extension);
  });
});
