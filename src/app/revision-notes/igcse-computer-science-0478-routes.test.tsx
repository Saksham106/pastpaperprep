// The IGCSE Computer Science 0478 course: the shared route wrappers, published (hidden again when the flag is off), one tier,
// items numbered by syllabus code, practising by bank subtopic, with Cambridge pseudocode code blocks.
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
import * as homeRoute from "./igcse-computer-science-0478/page";
import * as lessonRoute from "./igcse-computer-science-0478/[topic]/[lesson]/page";

const course = getCourse("igcse-computer-science-0478")!;
const lessonParams = (path: string) => {
  const [, , , topic, lesson] = path.split("/");
  return { topic, lesson };
};

let saved: string | undefined;
beforeEach(() => { saved = process.env.NOTES_PREVIEW; delete process.env.NOTES_PREVIEW; });
afterEach(() => { if (saved === undefined) delete process.env.NOTES_PREVIEW; else process.env.NOTES_PREVIEW = saved; });

describe("IGCSE Computer Science 0478 course", () => {
  it("is published, with 62 syllabus lessons and 2 exam-skills lessons on one tier", async () => {
    expect(course.published).toBe(true);
    expect(courseNotesVisible(course.slug)).toBe(true);
    expect(course.levels.single).toBe(true);
    expect(course.items.items).toHaveLength(64);
    expect(course.items.items.map((entry) => entry.item)).toEqual(expect.arrayContaining(["1.1.1", "7.9", "8.2.2", "10.3", "11.2"]));
    expect(new Set(course.items.items.map((entry) => entry.level))).toEqual(new Set(["0478"]));
    expect(course.lessons).toHaveLength(64);
    expect(await lessonRoute.generateStaticParams()).toHaveLength(64);
    const paths = coursePaths();
    expect(paths).toContain("/revision-notes/igcse-computer-science-0478");
    for (const lesson of course.lessons) expect(paths).toContain(lessonPath(course, lesson));
    expect(notesLinksForBank("igcse-computer-science-0478")).toBeDefined();
  });

  it("when unpublished: no lesson params, nothing in the sitemap, no bank links", async () => {
    const restore = setCoursePublishedForTests(false, "igcse-computer-science-0478");
    try {
      expect(courseNotesVisible(course.slug)).toBe(false);
      expect(await lessonRoute.generateStaticParams()).toEqual([]);
      await expect(lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, course.lessons[0]))) })).rejects.toThrow();
      expect(notesPaths().some((path) => path.includes(course.slug))).toBe(false);
      expect(notesLinksForBank("igcse-computer-science-0478")).toBeUndefined();
    } finally {
      restore();
    }
  });

  it("renders a pseudocode block with its tab and line numbers, and links the bank subtopic", async () => {
    process.env.NOTES_PREVIEW = "1";
    const code = { type: "code", id: "code-loop", numbered: true, pseudocode: "FOR Count ← 1 TO 3\n    OUTPUT Count\nNEXT Count", python: "for count in range(1, 4):\n    print(count)" };
    const restore = setCourseLessonsForTests(course.slug, { ...lessonFixture, sections: [{ id: "s", heading: "Trace tables", blocks: [code as never] }], before: [] }, ["7.9"]);
    try {
      const lesson = course.lessons.find((entry) => entry.item === "7.9")!;
      expect(lessonPath(course, lesson)).toMatch(/^\/revision-notes\/igcse-computer-science-0478\/[a-z-]+\/7-9-/);
      const html = renderToStaticMarkup(<>{await lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, lesson))) })}</>);
      expect(html).toContain("Pseudocode");
      expect(html).toContain("NEXT Count");
      expect(html).toMatch(/subtopic=Trace(\+|%20)tables/);
      expect(html).not.toMatch(/IB Diploma|katex-error/);
      expect((await homeRoute.generateMetadata()).alternates?.canonical).toBe("/revision-notes/igcse-computer-science-0478");
    } finally {
      restore();
    }
  });

  it("links every content lesson to its bank questions; exam-skills lessons have none", () => {
    for (const entry of course.items.items) {
      const practice = lessonPractice(course, entry.item);
      if (entry.topic === 11) {
        expect(practice, entry.item).toBeUndefined();
        continue;
      }
      expect(practice, entry.item).toBeDefined();
      expect(practice!.counts.base, entry.item).toBeGreaterThan(0);
    }
    const trace = lessonPractice(course, "7.9")!;
    expect(trace.hrefs.base).toMatch(/^\/banks\/igcse-computer-science-0478\?free=0&subtopic=Trace/);
  });
});
