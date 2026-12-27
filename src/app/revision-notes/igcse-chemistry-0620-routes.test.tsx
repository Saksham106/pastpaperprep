// The IGCSE Chemistry 0620 course: the shared route wrappers, published (hidden again when the flag is off), keeping the old summary
// URLs (/revision-notes/igcse-chemistry-0620 and its topic pages), with the mole split into an Extended-only lesson (3.3.1) and a
// Core one (3.3.2), practising by bank subtopic in one bank split into Core and Extended routes.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: vi.fn() }));

import { coursePaths, getCourse, lessonPath } from "@/lib/course-notes/course";
import { PractiseBand } from "@/components/course-notes/LessonActions";
import { CourseNotesProvider } from "@/components/course-notes/notes-context";
import { clientCourse } from "@/lib/course-notes/client-course";
import { notesLinksForBank } from "@/lib/course-notes/group-lessons";
import { notesLinkFor, routedNotesKey } from "@/lib/course-notes/notes-link-key";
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
  it("a Core question on the shared mole label opens Core 3.3.2, an Extended one the Extended-only 3.3.1", () => {
    const links = notesLinksForBank(course.slug)!;
    const path = (item: string) => lessonPath(course, course.lessons.find((lesson) => lesson.item === item)!);
    const mole = "The mole and the Avogadro constant";
    expect(links[mole].href).toBe(path("3.3.1"));
    expect(links[routedNotesKey("core", mole)].href).toBe(path("3.3.2"));
    // 0620-2026-s-12-q9 (Paper 1, Core) and an Extended control (Paper 2).
    expect(notesLinkFor(links, { subtopics: [mole], syllabusRoute: "core" })?.href).toBe(path("3.3.2"));
    expect(notesLinkFor(links, { subtopics: [mole], syllabusRoute: "extended" })?.href).toBe(path("3.3.1"));
    // Only labels whose first lesson is Extended-only get a Core key.
    expect(Object.keys(links).filter((key) => key.startsWith("route:"))).toEqual([routedNotesKey("core", mole)]);
  });

  it("says when a practice set opens only with a plan, and offers its bank topic's free questions", () => {
    const moles = lessonPractice(course, "3.3.2")!;
    expect(moles.counts.base).toBeGreaterThan(0);
    expect(moles.free?.base).toBe(0);
    expect(moles.freeTopic?.base).toMatchObject({ name: "Stoichiometry", href: "/banks/igcse-chemistry-0620?topic=Stoichiometry&route=core" });
    // The static render shows the Extended view: 9.6 (50 questions) and 1.2 (one) have no free-year question there.
    const band = (item: string) => renderToStaticMarkup(<CourseNotesProvider course={clientCourse(course)}><PractiseBand practice={lessonPractice(course, item)!} bankPrefix={course.copy.bankPrefix} /></CourseNotesProvider>);
    const metals = lessonPractice(course, "9.6")!.freeTopic!.extension!;
    expect(band("9.6")).toContain(`None are from the free years, so they open with a plan. Free to try: <a href="/banks/igcse-chemistry-0620?topic=Metals&amp;route=extended">Metals<span class="link-pending" aria-hidden="true"></span></a> (${metals.free} free)`);
    expect(band("1.2")).toContain("None is from the free years, so it opens with a plan.");
    // A set with free questions says nothing extra.
    const equilibrium = lessonPractice(course, "6.3")!;
    expect(equilibrium.free?.base).toBeGreaterThan(0);
    expect(renderToStaticMarkup(<CourseNotesProvider course={clientCourse(course)}><PractiseBand practice={equilibrium} bankPrefix={course.copy.bankPrefix} /></CourseNotesProvider>)).not.toContain("with a plan");
  });
});
