import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import items from "@/data/aa-official-subtopics/items.json";
import taxonomy from "@/data/aa-official-subtopics/taxonomy.json";
import { isPreviewQuestion } from "@/lib/access";
import { PUBLIC_BANK_INDEX_FILES } from "@/lib/bank-index-manifest";
import { parseExplorerState } from "@/lib/explorer-state";
import { filterQuestions } from "@/lib/question-filter";
import { publicMetadataToQuestion, type PublicBankIndex } from "@/lib/question-index";
import { getCourse } from "./course";
import { FEW_QUESTIONS, groupPracticeHref, groupQuestionCounts, itemPracticeHref, itemQuestionCount, lessonPractice, officialCode, topicQuestionTotals } from "./practice";

const groups = taxonomy.groups as { id: string; studentFacingName: string }[];
const BANKS = { SL: "ib-sl", HL: "ib-hl" } as const;

/** The generated public index (what the explorer loads in the browser), converted the way the client does. */
function loadIndex(bank: (typeof BANKS)[keyof typeof BANKS] | "igcse" | "igcse-additional") {
  const file = join(process.cwd(), "public/bank-index", PUBLIC_BANK_INDEX_FILES[bank]);
  const index = JSON.parse(readFileSync(file, "utf8")) as PublicBankIndex;
  return index.questions.map((question) => publicMetadataToQuestion(question, bank));
}

describe("AA lessons with few tagged questions", () => {
  it("also link their whole taxonomy group, only in the views where the item is thin", () => {
    const course = getCourse("ib-math-aa")!;
    let widened = 0;
    for (const lesson of course.lessons) {
      const practice = lessonPractice(course, lesson.item);
      if (!practice) continue;
      const extra = practice.more?.[0];
      for (const view of ["base", "extension"] as const) {
        const level = view === "base" ? "SL" : "HL";
        const group = groupQuestionCounts(practice.group)[level];
        const thin = practice.counts[view] < FEW_QUESTIONS && group > practice.counts[view];
        expect(extra?.counts[view] ?? 0, `${lesson.item} ${view}`).toBe(thin ? group : 0);
        if (thin) {
          widened += 1;
          expect(extra!.hrefs[view]).toBe(groupPracticeHref(practice.group, level));
        }
      }
    }
    expect(widened).toBeGreaterThan(20);
  });
});

describe("practice links match the counts they advertise", () => {
  const indexes = { SL: loadIndex("ib-sl"), HL: loadIndex("ib-hl") };

  for (const level of ["SL", "HL"] as const) {
    it(`every ${level} group link opens exactly the advertised questions, for free visitors too`, () => {
      const mismatches: string[] = [];
      for (const group of groups) {
        const url = new URL(groupPracticeHref(group.id, level), "https://example.test");
        expect(url.pathname).toBe(`/banks/${BANKS[level]}`);
        // Parsed as a visitor without the bank (free-only by default): the link must still open the full list.
        const state = parseExplorerState(Object.fromEntries(url.searchParams), { defaultFreeOnly: true });
        expect(state.freeOnly, group.id).toBe(false);
        const shown = filterQuestions(indexes[level], { ...state.filters, mainTopicOnly: !state.partialTopics, sort: "paper" }).length;
        const advertised = groupQuestionCounts(group.id)[level];
        if (shown !== advertised) mismatches.push(`${group.id} ${level}: link ${shown} vs advertised ${advertised}`);
      }
      expect(mismatches).toEqual([]);
    });
  }

  for (const level of ["SL", "HL"] as const) {
    it(`every ${level} item link opens exactly the advertised questions, for free visitors too`, () => {
      const mismatches: string[] = [];
      let withQuestions = 0;
      for (const { item } of items.items) {
        const url = new URL(itemPracticeHref(item, level), "https://example.test");
        expect(url.pathname).toBe(`/banks/${BANKS[level]}`);
        const state = parseExplorerState(Object.fromEntries(url.searchParams), { bank: BANKS[level], defaultFreeOnly: true });
        expect(state.filters.officialItems, item).toEqual([item]);
        expect(state.freeOnly, item).toBe(false);
        const shown = filterQuestions(indexes[level], { ...state.filters, mainTopicOnly: !state.partialTopics, sort: "paper" }).length;
        const advertised = itemQuestionCount(item, level);
        if (advertised > 0) withQuestions += 1;
        if (shown !== advertised) mismatches.push(`${item} ${level}: link ${shown} vs advertised ${advertised}`);
      }
      expect(mismatches).toEqual([]);
      expect(withQuestions).toBeGreaterThan(0);
    });
  }
});

describe("IGCSE 0580 section links match the counts they advertise", () => {
  const course = getCourse("igcse-maths-0580")!;
  const index = loadIndex("igcse");

  for (const view of ["base", "extension"] as const) {
    it(`every section's ${course.levels.labels[view]} link opens exactly the advertised questions, for free visitors too`, () => {
      const mismatches: string[] = [];
      let withQuestions = 0;
      for (const { item, level } of course.items.items) {
        const practice = lessonPractice(course, item)!;
        const code = officialCode(course, item, view);
        // An Extended-only section has no Core code: its Core view advertises nothing and borrows the Extended link.
        if (!code) {
          expect(level, item).toBe(course.levels.extension);
          expect(practice.counts[view], item).toBe(0);
          expect(practice.hrefs[view], item).toBe(practice.hrefs.extension);
          continue;
        }
        expect(code).toBe(`${view === "base" ? "C" : "E"}${item}`);
        const url = new URL(practice.hrefs[view], "https://example.test");
        expect(url.pathname).toBe("/banks/igcse");
        // Parsed as a visitor without the bank (free-only by default): the link must still open the full list.
        const state = parseExplorerState(Object.fromEntries(url.searchParams), { bank: "igcse", defaultFreeOnly: true });
        expect(state.filters.officialCodeRefs, item).toEqual([`current_2025:${code}`]);
        expect(state.freeOnly, item).toBe(false);
        const shown = filterQuestions(index, { ...state.filters, mainTopicOnly: !state.partialTopics, sort: "paper" });
        if (practice.counts[view] > 0) withQuestions += 1;
        if (shown.length !== practice.counts[view]) mismatches.push(`${item} ${view}: link ${shown.length} vs advertised ${practice.counts[view]}`);
        const free = shown.filter((question) => isPreviewQuestion("igcse", question.id)).length;
        if (free !== practice.free?.[view]) mismatches.push(`${item} ${view}: ${free} free vs advertised ${practice.free?.[view]}`);
      }
      expect(mismatches).toEqual([]);
      expect(withQuestions).toBeGreaterThan(40);
    });
  }

  it("topic totals count each question once, and never exceed the section sum", () => {
    for (const topic of course.topics) {
      const totals = topicQuestionTotals(course, topic);
      for (const view of ["base", "extension"] as const) {
        const sum = course.items.items.filter((entry) => entry.topic === topic.n).reduce((total, entry) => total + (officialCode(course, entry.item, view) ? lessonPractice(course, entry.item)!.counts[view] : 0), 0);
        expect(totals[view], `${topic.slug} ${view}`).toBeLessThanOrEqual(sum);
        expect(totals[view], `${topic.slug} ${view}`).toBeGreaterThan(0);
      }
    }
  });
});

describe("IGCSE Additional Maths 0606 section links match the counts they advertise", () => {
  const course = getCourse("igcse-additional-maths-0606")!;
  const index = loadIndex("igcse-additional");

  it("every section's link opens exactly the advertised questions, for free visitors too, with the free ones counted", () => {
    const mismatches: string[] = [];
    let planOnly = 0;
    for (const { item } of course.items.items) {
      const practice = lessonPractice(course, item)!;
      const url = new URL(practice.hrefs.base, "https://example.test");
      expect(url.pathname).toBe("/banks/igcse-additional");
      const state = parseExplorerState(Object.fromEntries(url.searchParams), { bank: "igcse-additional", defaultFreeOnly: true });
      expect(state.filters.officialCodeRefs, item).toEqual([`current_2025:${item}`]);
      expect(state.freeOnly, item).toBe(false);
      const shown = filterQuestions(index, { ...state.filters, mainTopicOnly: !state.partialTopics, sort: "paper" });
      if (shown.length !== practice.counts.base) mismatches.push(`${item}: link ${shown.length} vs advertised ${practice.counts.base}`);
      const free = shown.filter((question) => isPreviewQuestion("igcse-additional", question.id)).length;
      if (free !== practice.free?.base) mismatches.push(`${item}: ${free} free vs advertised ${practice.free?.base}`);
      if (practice.counts.base > 0 && free === 0) planOnly += 1;
    }
    expect(mismatches).toEqual([]);
    // 4.4, 4.5, 8.1, 12.3, 12.4, 12.5, 14.1, 14.2: sections first examined after the free years (2016–2018).
    expect(planOnly).toBe(8);
  });
});
