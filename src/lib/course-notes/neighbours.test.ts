import { describe, expect, it } from "vitest";
import { COURSES } from "./course";
import { footerLessons, prevNext } from "./neighbours";

describe("lesson footer neighbours", () => {
  it("picks the same previous/next lessons from the trimmed list as from the whole course, in both views", () => {
    let checked = 0;
    for (const course of COURSES) {
      for (const lesson of course.lessons) {
        const trimmed = footerLessons(course.lessons, lesson.item, course.levels.base);
        expect(trimmed.length).toBeLessThanOrEqual(5);
        for (const extensionView of [false, true]) {
          expect(prevNext(trimmed, lesson.item, course.levels.base, extensionView), `${course.slug} ${lesson.item}`).toEqual(prevNext(course.lessons, lesson.item, course.levels.base, extensionView));
          checked += 1;
        }
      }
    }
    expect(checked).toBeGreaterThan(600);
  });

  it("honours My options in grouped courses: the per-topic trimmed list picks what the whole course would", () => {
    let checked = 0;
    for (const course of COURSES.filter((entry) => entry.groups?.length)) {
      const options = course.topics.filter((topic) => !topic.core).map((topic) => topic.n);
      const base = course.levels.base;
      // No options, each single option, and a few spread-out pairs (P1.4 with only "Rights and protest" chosen is the reviewed case).
      const choices = [[], ...options.map((n) => [n]), ...options.map((n, i) => [n, options[(i * 7 + 3) % options.length]])];
      for (const lesson of course.lessons) {
        const trimmed = footerLessons(course.lessons, lesson.item, base, (entry) => entry.topic);
        for (const picked of choices) {
          const chosen = new Set(picked);
          const shown = (entry: { topic: number }) => !options.includes(entry.topic) || !chosen.size || entry.topic === lesson.topic || chosen.has(entry.topic);
          for (const extensionView of [false, true]) {
            const pick = (list: typeof course.lessons) => prevNext(list, lesson.item, base, extensionView, shown);
            expect(pick(trimmed), `${course.slug} ${lesson.item} [${picked}]`).toEqual(pick(course.lessons));
            checked += 1;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });
});
