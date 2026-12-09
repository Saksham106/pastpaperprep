// The IB Computer Science course: the same thin route wrappers as IB Economics, published. Lessons follow the 2027 guide's eight
// topics (A1–A4, B1–B4) plus an exam-skills topic; practice is by bank subtopic, except file processing (no bank
// questions yet) and the exam-skills lessons. Data-derived: it holds with no lessons written and with all 100.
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
import * as homeRoute from "./ib-computer-science/page";
import * as lessonRoute from "./ib-computer-science/[topic]/[lesson]/page";

const course = getCourse("ib-computer-science")!;
const lessonParams = (path: string) => {
  const [, , , topic, lesson] = path.split("/");
  return { topic, lesson };
};

let saved: string | undefined;
beforeEach(() => { saved = process.env.NOTES_PREVIEW; delete process.env.NOTES_PREVIEW; });
afterEach(() => { if (saved === undefined) delete process.env.NOTES_PREVIEW; else process.env.NOTES_PREVIEW = saved; });

describe("IB Computer Science course", () => {
  it("is published, with 98 topic lessons and 2 exam-skills lessons, each guide understanding taught once", () => {
    expect(course.published).toBe(true);
    expect(courseNotesVisible(course.slug)).toBe(true);
    expect(course.items.items).toHaveLength(100);
    expect(course.lessons).toHaveLength(100);
    expect(coursePaths()).toContain(lessonPath(course, course.lessons[0]!));
    expect(Object.keys(notesLinksForBank("ib-computer-science-hl") ?? {}).length).toBeGreaterThan(0);
    expect(notesCardForBank("ib-computer-science-sl")).toBeDefined();
    expect(course.topics.map((topic) => topic.label ?? topic.name)).toEqual(["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4", "Exam skills"]);
    const ids = course.items.items.flatMap((entry) => entry.bullets.map((bullet) => bullet.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(course.items.items.filter((entry) => entry.topic === 9)).toHaveLength(2);
    expect(course.items.items.filter((entry) => entry.topic === 8).every((entry) => entry.level === "AHL")).toBe(true);
  });

  it("when unpublished: nothing in the sitemap and no bank links or cards", () => {
    const restore = setCoursePublishedForTests(false, "ib-computer-science");
    try {
      expect(course.published).toBe(false);
      expect(courseNotesVisible(course.slug)).toBe(false);
      expect(notesPaths().some((path) => path.includes(course.slug))).toBe(false);
      expect(notesLinksForBank("ib-computer-science-hl")).toBeUndefined();
      expect(notesCardForBank("ib-computer-science-sl")).toBeUndefined();
    } finally {
      restore();
    }
  });

  it("marks HL-only lessons AHL and HL-only understandings inside SL lessons", () => {
    const gpu = course.items.items.find((entry) => entry.item === "1.2")!;
    expect(gpu.level).toBe("SL");
    expect(gpu.bullets.filter((bullet) => bullet.level === "AHL").map((bullet) => bullet.id)).toEqual(["A1.1.3"]);
    expect(course.items.items.find((entry) => entry.item === "8.4")!.level).toBe("AHL"); // binary search trees, HL only
  });

  it("links a lesson to its bank subtopic at each level, and leaves file processing and exam skills without practice", () => {
    const search = lessonPractice(course, "6.14")!;
    expect(search.hrefs).toEqual({
      base: "/banks/ib-computer-science-sl?free=0&subtopic=B2.4+Programming+algorithms",
      extension: "/banks/ib-computer-science-hl?free=0&subtopic=B2.4+Programming+algorithms",
    });
    expect(search.counts.extension).toBeGreaterThan(0);
    expect(lessonPractice(course, "6.18")).toBeUndefined();
    expect(lessonPractice(course, "9.2")).toBeUndefined();
    const skills = topicStages(course, course.topics.find((topic) => topic.n === 9)!);
    expect(skills.every((stage) => stage.counts === undefined && stage.hrefs === undefined)).toBe(true);
  });

  it("renders a lesson with Python and Java code and inline code under the preview flag", async () => {
    process.env.NOTES_PREVIEW = "1";
    const code = { type: "code" as const, id: "code-sum", python: "total = 0\nfor n in [3, 4]:\n    total = total + n\nprint(total)", java: "int total = 0;\nfor (int n : new int[]{3, 4}) {\n    total = total + n;\n}\nSystem.out.println(total);" };
    const restore = setCourseLessonsForTests(course.slug, { ...lessonFixture, sections: [{ id: "s", heading: "Loops", blocks: [{ type: "text", text: "The loop adds each item to `total`." }, code] }], before: [] }, ["6.11"]);
    try {
      const lesson = course.lessons[0];
      expect(lessonPath(course, lesson)).toBe("/revision-notes/ib-computer-science/programming/6-11-loops");
      const html = renderToStaticMarkup(<>{await lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, lesson))) })}</>);
      expect(html).toContain("adds each item to <code");
      expect(html).toContain("total = total + n");
      expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*>Python<\/button>/);
      expect(html).toContain(">Java</button>");
      expect(html).not.toMatch(/katex-error|Economics/);
      expect((await homeRoute.generateMetadata()).alternates?.canonical).toBe("/revision-notes/ib-computer-science");
    } finally {
      restore();
    }
  });
});
