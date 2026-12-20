// The IB History course: the same thin route wrappers as IB Business Management, published. Units are grouped by
// paper (Paper 1 prescribed subjects, Paper 2 world history topics, Paper 3 HL regional sections); Paper 3 lessons are
// HL only. Practice is by bank subtopic on the two History banks; the exam-skills topics have none. Data-derived: it
// holds for phase 1 and grows with phase 2.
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
import * as homeRoute from "./ib-history/page";
import * as lessonRoute from "./ib-history/[topic]/[lesson]/page";

const course = getCourse("ib-history")!;
const SKILLS = [1, 7, 20];
const lessonParams = (path: string) => {
  const [, , , topic, lesson] = path.split("/");
  return { topic, lesson };
};

let saved: string | undefined;
beforeEach(() => { saved = process.env.NOTES_PREVIEW; delete process.env.NOTES_PREVIEW; });
afterEach(() => { if (saved === undefined) delete process.env.NOTES_PREVIEW; else process.env.NOTES_PREVIEW = saved; });

describe("IB History course", () => {
  it("is published with every planned lesson written, each guide line taught once", () => {
    expect(course.published).toBe(true);
    expect(courseNotesVisible(course.slug)).toBe(true);
    expect(course.lessons).toHaveLength(course.items.items.length);
    const ids = course.items.items.flatMap((entry) => entry.bullets.map((bullet) => bullet.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(coursePaths()).toContain(lessonPath(course, course.lessons[0]!));
    expect(Object.keys(notesLinksForBank("ib-history-hl") ?? {}).length).toBeGreaterThan(0);
    expect(notesCardForBank("ib-history-sl")).toBeDefined();
  });

  it("groups every unit under a paper, with Paper 3 HL only", () => {
    const groups = new Map((course.groups ?? []).map((group) => [group.id, group]));
    const regions = new Set((course.groups ?? []).flatMap((group) => group.regions?.map((region) => region.id) ?? []));
    for (const topic of course.topics) expect(groups.has(topic.group!) || regions.has(topic.group!)).toBe(true);
    for (const entry of course.items.items) {
      const paper3 = entry.topic >= 20;
      expect(entry.level).toBe(paper3 ? "AHL" : "SL");
    }
    expect(groups.get("p3")?.level).toBe("AHL");
  });

  it("when unpublished: nothing in the sitemap and no bank links or cards", () => {
    const restore = setCoursePublishedForTests(false, "ib-history");
    try {
      expect(courseNotesVisible(course.slug)).toBe(false);
      expect(notesPaths().some((path) => path.includes(course.slug))).toBe(false);
      expect(notesLinksForBank("ib-history-hl")).toBeUndefined();
      expect(notesCardForBank("ib-history-sl")).toBeUndefined();
    } finally {
      restore();
    }
  });

  it("links each content lesson to its bank subtopic (SL lessons at both levels, Paper 3 at HL only), and skills to none", () => {
    const sl = lessonPractice(course, "PS3.3")!;
    expect(sl.hrefs.base).toMatch(/^\/banks\/ib-history-sl\?free=0&subtopic=/);
    expect(sl.hrefs.extension).toMatch(/^\/banks\/ib-history-hl\?free=0&subtopic=/);
    const hl = lessonPractice(course, "EU12.5")!;
    expect(hl.hrefs.extension).toMatch(/^\/banks\/ib-history-hl\?free=0&subtopic=/);
    expect(Object.values(hl.hrefs).some((href) => String(href).includes("ib-history-sl"))).toBe(false); // the SL bank has no Paper 3
    for (const entry of course.items.items) {
      if (SKILLS.includes(entry.topic)) expect(lessonPractice(course, entry.item)).toBeUndefined();
      else expect(lessonPractice(course, entry.item), entry.item).toBeDefined();
    }
    for (const n of SKILLS) {
      const stages = topicStages(course, course.topics.find((topic) => topic.n === n)!);
      expect(stages.every((stage) => stage.counts === undefined && stage.hrefs === undefined)).toBe(true);
    }
  });

  it("spreads the correct answers across the option positions, so no position is a safe guess", () => {
    const keyPositions = (node: unknown, out: number[]): number[] => {
      if (Array.isArray(node)) node.forEach((child) => keyPositions(child, out));
      else if (node && typeof node === "object") {
        const block = node as { type?: string; options?: { correct?: boolean }[] };
        if (block.type === "check" && block.options) out.push(block.options.findIndex((option) => option.correct));
        Object.values(node).forEach((child) => keyPositions(child, out));
      }
      return out;
    };
    const all: number[] = [];
    for (const lesson of course.lessons) {
      const keys = keyPositions(lesson, []);
      expect(keys.every((at) => at >= 0), lesson.item).toBe(true);
      // A lesson with four or more checks never keys them all to one position.
      if (keys.length >= 4) expect(new Set(keys).size, lesson.item).toBeGreaterThan(1);
      all.push(...keys);
    }
    expect(all.length).toBeGreaterThan(500);
    for (let at = 0; at < 4; at += 1) {
      const share = all.filter((key) => key === at).length / all.length;
      expect(share, `position ${at + 1}`).toBeGreaterThan(0.15);
      expect(share, `position ${at + 1}`).toBeLessThan(0.4);
    }
  });

  it("prerenders every lesson except the lean and survey ones, which render on first visit", () => {
    expect(lessonRoute.dynamicParams).toBe(true);
    const prebuilt = new Set(lessonRoute.generateStaticParams().map((params) => `${params.topic}/${params.lesson}`));
    const onDemand = new Set(course.items.items.filter((entry) => ["lean", "survey"].includes((entry as { depth?: string }).depth ?? "")).map((entry) => entry.item));
    expect(onDemand.size).toBeGreaterThan(0);
    for (const lesson of course.lessons) {
      const key = lessonPath(course, lesson).split("/").slice(3).join("/");
      expect(prebuilt.has(key), lesson.item).toBe(!onDemand.has(lesson.item));
    }
  });

  it("renders a lesson under the preview flag", async () => {
    process.env.NOTES_PREVIEW = "1";
    const restore = setCourseLessonsForTests(course.slug, { ...lessonFixture, sections: [{ id: "s", heading: "The League's response", blocks: [{ type: "text", text: "The Lytton Commission reported in October 1932." }] }], before: [] }, ["PS3.3"]);
    try {
      const lesson = course.lessons[0];
      expect(lessonPath(course, lesson)).toMatch(/^\/revision-notes\/ib-history\/the-move-to-global-war\/ps3-3-/);
      const html = renderToStaticMarkup(<>{await lessonRoute.default({ params: Promise.resolve(lessonParams(lessonPath(course, lesson))) })}</>);
      expect(html).toContain("The Lytton Commission reported in October 1932.");
      // The History banks have no worked explanations yet, so the practise band promises the mark scheme only.
      expect(html).toContain("bank, each with a mark scheme.");
      expect(html).not.toContain("worked explanation");
      expect((await homeRoute.generateMetadata()).alternates?.canonical).toBe("/revision-notes/ib-history");
    } finally {
      restore();
    }
  });
});
