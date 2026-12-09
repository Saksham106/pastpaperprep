import { describe, expect, it } from "vitest";
import { lessonFixture } from "./__fixtures__/lesson";
import { COURSES, getCourse, isExtension, type Course } from "./course";
import { SHORT_ROWS_PER_LESSON, sheetTopics, shortRowIndexes, topicBlocks, type SheetRow } from "./cheatsheet";
import type { Lesson } from "./types";

const base = getCourse("ib-math-aa") as Course;

describe("cheat-sheet rows", () => {
  it("shows a formula or fact flagged in the body and again in the takeaways once", () => {
    const lesson: Lesson = {
      ...lessonFixture,
      item: "5.3",
      topic: 5,
      level: "SL",
      sections: [
        { id: "body", heading: "Body", blocks: [{ type: "formula", tex: "f'(x)=nx^{n-1}", tag: "booklet", cheatSheet: true }, { type: "fact", text: "Gradient is $f'(a)$.", tag: "learn", cheatSheet: true }] },
        { id: "takeaways", heading: "Key takeaways", blocks: [{ type: "formula", tex: "f'(x) = n x^{n-1}", tag: "booklet", cheatSheet: true }, { type: "fact", text: "Gradient is $f'(a)$.", tag: "learn", cheatSheet: true }, { type: "formula", tex: "y-y_1=m(x-x_1)", tag: "learn", cheatSheet: true }] },
      ],
    };
    const course: Course = { ...base, lessons: [lesson], cheatSheets: {} };
    const calculus = course.topics.find((topic) => topic.n === 5)!;
    const [block] = topicBlocks(course, calculus);
    expect(block.rows.map((row) => row.value)).toEqual(["f'(x)=nx^{n-1}", "Gradient is $f'(a)$.", "y-y_1=m(x-x_1)"]);
  });

  it("the real course has no duplicate rows inside any lesson block", () => {
    for (const topic of base.topics)
      for (const block of topicBlocks(base, topic)) {
        const keys = block.rows.map((row) => `${row.kind}:${row.value.replace(/\s+/g, "")}`);
        expect(new Set(keys).size, block.key).toBe(keys.length);
      }
  });
});

describe("short cheat sheet", () => {
  const row = (kind: SheetRow["kind"], value: string, tag: SheetRow["tag"] = "learn"): SheetRow => ({ kind, value, tag });

  it("keeps learn formulas first, then condition rows, never booklet rows, capped per lesson and deduped across lessons", () => {
    const rows = [
      row("fact", "A plain statement about tangents."),
      row("formula", "y=mx+c", "booklet"),
      row("fact", "If $f'(a)=0$ the tangent is horizontal."),
      row("formula", "m_n=-1/m"),
    ];
    expect([...shortRowIndexes(rows)].sort()).toEqual([2, 3]);
    expect(SHORT_ROWS_PER_LESSON).toBe(2);
    const seen = new Set<string>();
    shortRowIndexes([row("formula", "a = b")], seen);
    expect(shortRowIndexes([row("formula", "a=b"), row("fact", "Only when $x>0$.")], seen)).toEqual(new Set([1]));
  });

  it("base view picks only from rows that view shows", () => {
    const rows = [row("fact", "A plain base statement."), { ...row("formula", "z^n=r^n\\operatorname{cis}n\\theta"), extension: true as const }];
    expect(shortRowIndexes(rows)).toEqual(new Set([1, 0]));
    expect(shortRowIndexes(rows, new Set(), true)).toEqual(new Set([0]));
  });

  it("every real course, in each level view: each lesson shows a kept row, booklet rows become one pointer per topic and level, and the visible sheet is at least 65% shorter", () => {
    const words = (r: SheetRow) => r.value.split(/\s+/).filter(Boolean).length;
    const visibleLearn = (r: SheetRow) => r.tag === "learn" && r.kind !== "line";
    for (const course of COURSES) {
      // view "ext" shows every block and row; "base" hides extension-level blocks and extension rows.
      for (const view of ["ext", "base"] as const) {
        let full = 0;
        let short = 0;
        const kept = (r: SheetRow) => (view === "ext" ? r.short : r.shortBase);
        for (const topic of sheetTopics(course)) {
          const pointers = topic.blocks.filter((block) => block.only === "short");
          expect(new Set(pointers.map((block) => block.level)).size, `${course.slug} ${topic.n}`).toBe(pointers.length);
          for (const block of topic.blocks) {
            if (view === "base" && isExtension(course, block.level)) continue;
            const rows = view === "ext" ? block.rows : block.rows.filter((r) => !r.extension);
            if (block.item && rows.some(visibleLearn)) expect(rows.some(kept), `${course.slug} ${view} ${block.item}`).toBe(true);
            if (block.only !== "short") full += rows.reduce((sum, r) => sum + words(r), 0);
            if (block.only !== "full") short += rows.filter(kept).reduce((sum, r) => sum + words(r), 0);
            for (const r of block.rows) if ((r.short || r.shortBase) && block.only !== "short") expect(r.tag, `${course.slug} ${block.key}`).toBe("learn");
            for (const r of block.rows) if (r.shortBase) expect(r.extension, `${course.slug} ${block.key}`).toBeFalsy();
          }
        }
        if (full) expect(short / full, `${course.slug} ${view}`).toBeLessThan(0.35);
      }
    }
  });
});
