// The IGCSE Chemistry 0620 course: the shared route wrappers, published (hidden again when the flag is off), keeping the old summary
// URLs (/revision-notes/igcse-chemistry-0620 and its topic pages), with the mole split into an Extended-only lesson (3.3.1) and a
// Core one (3.3.2), practising by bank subtopic in one bank split into Core and Extended routes.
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
import * as homeRoute from "./igcse-chemistry-0620/page";
import * as topicRoute from "./igcse-chemistry-0620/[topic]/page";
import * as lessonRoute from "./igcse-chemistry-0620/[topic]/[lesson]/page";

const course = getCourse("igcse-chemistry-0620")!;
const lessonParams = (path: string) => {
  const [, , , topic, lesson] = path.split("/");
  return { topic, lesson };
};
// The topic URLs of the retired 0620 topic summaries; each is now a course topic page.
const OLD_TOPIC_SLUGS = [
  "states-of-matter", "atoms-elements-and-compounds", "stoichiometry", "electrochemistry", "chemical-energetics", "chemical-reactions",
  "acids-bases-and-salts", "the-periodic-table", "metals", "chemistry-of-the-environment", "organic-chemistry", "experimental-techniques-and-chemical-analysis",
];

let saved: string | undefined;
beforeEach(() => { saved = process.env.NOTES_PREVIEW; delete process.env.NOTES_PREVIEW; });
afterEach(() => { if (saved === undefined) delete process.env.NOTES_PREVIEW; else process.env.NOTES_PREVIEW = saved; });

describe("IGCSE Chemistry 0620 course", () => {
  it("is published, with 50 syllabus lessons and 4 practical ones, Extended-only items marked", async () => {
    expect(course.published).toBe(true);
    expect(courseNotesVisible(course.slug)).toBe(true);
    expect(course.items.items).toHaveLength(54);
    expect(course.items.items.filter((entry) => entry.level === "Extended").map((entry) => entry.item)).toEqual(["2.7", "3.3.1"]);
    expect(course.items.items.filter((entry) => entry.topic === 13)).toHaveLength(4);
    expect(course.lessons).toHaveLength(54);
    expect(await lessonRoute.generateStaticParams()).toHaveLength(54);
    const paths = coursePaths();
    expect(paths).toContain("/revision-notes/igcse-chemistry-0620");
    for (const lesson of course.lessons) expect(paths).toContain(lessonPath(course, lesson));
    expect(notesLinksForBank("igcse-chemistry-0620")).toBeDefined();
  });

  it("keeps every old summary topic URL as a course topic page", async () => {
    const topics = (await topicRoute.generateStaticParams()).map((params) => params.topic);
    for (const slug of OLD_TOPIC_SLUGS) expect(topics, slug).toContain(slug);
    const paths = notesPaths().filter((path) => path.startsWith("/revision-notes/igcse-chemistry-0620/"));
    for (const slug of OLD_TOPIC_SLUGS) expect(paths, slug).toContain(`/revision-notes/igcse-chemistry-0620/${slug}`);
  });

  it("when unpublished: no lesson params, nothing in the sitemap, no bank links", async () => {
    const restore = setCoursePublishedForTests(false, "igcse-chemistry-0620");
    try {
      expect(courseNotesVisible(course.slug)).toBe(false);
      expect(await lessonRoute.generateStaticParams()).toEqual([]);
      await expect(lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, course.lessons[0]))) })).rejects.toThrow();
      expect(notesPaths().some((path) => path.includes(course.slug))).toBe(false);
      expect(notesLinksForBank("igcse-chemistry-0620")).toBeUndefined();
    } finally {
      restore();
    }
  });

  it("gives a three-level item a dashed lesson URL that resolves back to it", async () => {
    process.env.NOTES_PREVIEW = "1";
    const restore = setCourseLessonsForTests(course.slug, { ...lessonFixture, sections: [{ id: "s", heading: "Titrations", blocks: [{ type: "text", text: "A titre is a volume." }] }], before: [] }, ["3.3.2"]);
    try {
      const lesson = course.lessons[0];
      expect(lessonPath(course, lesson)).toBe("/revision-notes/igcse-chemistry-0620/stoichiometry/3-3-2-solutions-titrations-formulae-and-yield");
      const html = renderToStaticMarkup(<>{await lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, lesson))) })}</>);
      expect(html).toContain("Solutions, titrations, formulae and yield");
      expect(html).toContain("route=extended");
      expect(html).not.toMatch(/IB Diploma|katex-error/);
      expect((await homeRoute.generateMetadata()).alternates?.canonical).toBe("/revision-notes/igcse-chemistry-0620");
    } finally {
      restore();
    }
  });

  it("links each level to its own bank route, and the Extended-only mole lesson's Core view to the Extended route", () => {
    const equilibrium = lessonPractice(course, "6.3")!;
    expect(equilibrium.hrefs).toEqual({
      base: "/banks/igcse-chemistry-0620?free=0&subtopic=Reversible+reactions+and+equilibrium&route=core",
      extension: "/banks/igcse-chemistry-0620?free=0&subtopic=Reversible+reactions+and+equilibrium&route=extended",
    });
    expect(equilibrium.counts.base).toBeGreaterThan(0);
    expect(equilibrium.counts.extension).toBeGreaterThan(0);
    const moles = lessonPractice(course, "3.3.1")!;
    expect(moles.extensionOnly).toBe(true);
    expect(moles.hrefs.base).toBe(moles.hrefs.extension);
    // Practical questions (papers 5 and 6) are on both routes, so both views count them.
    const practical = lessonPractice(course, "13.1")!;
    expect(practical.counts.base).toBe(practical.counts.extension);
  });
});
