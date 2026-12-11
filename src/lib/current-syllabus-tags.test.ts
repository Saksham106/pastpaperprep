import { describe, expect, it } from "vitest";
import aaItems from "@/data/aa-official-subtopics/items.json";
import official0625 from "@/data/igcse-physics-0625-official-2026.json";
import type { BankSlug } from "@/lib/banks";
import { COURSES } from "@/lib/course-notes/course";
import { itemPracticeLabels } from "@/lib/course-notes/subtopic-practice";
import { CURRENT_SYLLABUS_TAG_FILES } from "@/lib/current-syllabus-tags.mjs";
import { earlierOnlyLabels } from "@/lib/earlier-syllabus";
import { loadBankQuestions } from "@/lib/question-loader";
import { readCorpusJson } from "@/lib/corpus-json";
import { readFileSync } from "node:fs";
import { join } from "node:path";

type Raw = { id: string; subject?: string; course?: string; courseEra?: string; primaryTopicId?: string };
const rawRows = (path: string) => {
  const data = readCorpusJson(join(process.cwd(), path)) as Raw[] | { questions: Raw[] };
  return new Map((Array.isArray(data) ? data : data.questions).map((row) => [row.id, row]));
};

const { aa, physics0625, labels } = CURRENT_SYLLABUS_TAG_FILES;

const readJson = (path: string) => JSON.parse(readFileSync(join(process.cwd(), path), "utf8"));
type Topics = { label?: string; name?: string; era?: string; sections?: { label: string }[]; subtopics?: { name: string }[] }[];
/** A label's topic in the current guide: the CS 2027 taxonomy, the Physics taxonomy, or the Economics guide unit. Not the bank's majority topic, which can be an earlier-syllabus one. */
const currentTopicOf: Record<string, (label: string) => string | undefined> = (() => {
  const cs = new Map((readJson("src/data/ib-computer-science-taxonomy.json").topics as Topics).filter((topic) => topic.era === "2027").flatMap((topic) => topic.sections!.map((section) => [section.label, topic.label!] as const)));
  const physics = new Map((readJson("src/data/ib-physics-taxonomy.json").normalized_topics as Topics).flatMap((topic) => topic.subtopics!.map((sub) => [sub.name, topic.name!] as const)));
  const units: Record<number, string> = { 2: "Microeconomics", 3: "Macroeconomics", 4: "Global economy" };
  const economics = COURSES.find((entry) => entry.slug === "ib-economics")!;
  const econ = new Map(economics.items.items.flatMap((entry) => itemPracticeLabels(entry).map((label) => [label, units[entry.topic]] as const)));
  // IGCSE Economics 0455: the bank's topic names for the lesson's syllabus topic (the bank writes "decision makers").
  const igcseTopics: Record<number, string> = { 1: "The basic economic problem", 2: "The allocation of resources", 3: "Microeconomic decision makers", 4: "Government and the macroeconomy", 5: "Economic development", 6: "International trade and globalisation" };
  const economics0455 = COURSES.find((entry) => entry.slug === "igcse-economics-0455")!;
  const econ0455 = new Map(economics0455.items.items.flatMap((entry) => itemPracticeLabels(entry).map((label) => [label, igcseTopics[entry.topic]] as const)));
  return { "ib-computer-science": (label) => cs.get(label), "ib-physics": (label) => physics.get(label), "ib-economics": (label) => econ.get(label), "igcse-economics-0455": (label) => econ0455.get(label) };
})();

describe("AA older-syllabus item tags", () => {
  const order = new Map(aaItems.items.map((item, index) => [item.item, index]));
  const levelOf = new Map(aaItems.items.map((item) => [item.item, item.level]));
  const raws = { SL: rawRows("src/data/raw/ib-sl.json"), HL: rawRows("src/data/raw/ib-hl.json") };

  it("tags only older-syllabus rows, with known items in syllabus order (SL rows: SL items only)", () => {
    expect(aa.rows.length).toBeGreaterThan(0);
    const seen = new Set<string>();
    for (const row of aa.rows as { level: "SL" | "HL"; id: string; officialItems: string[] }[]) {
      const key = `${row.level}:${row.id}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
      const raw = raws[row.level].get(row.id);
      expect(raw, key).toBeDefined();
      expect(raw!.subject?.toLowerCase() === "mathematics: analysis and approaches sl" || raw!.courseEra === "aa-hl", key).toBe(false);
      expect(row.officialItems.length, key).toBeGreaterThan(0);
      expect(new Set(row.officialItems).size, key).toBe(row.officialItems.length);
      for (const item of row.officialItems) {
        expect(order.has(item), `${key} ${item}`).toBe(true);
        if (row.level === "SL") expect(levelOf.get(item), `${key} ${item}`).toBe("SL");
      }
      expect(row.officialItems, key).toEqual([...row.officialItems].sort((a, b) => order.get(a)! - order.get(b)!));
    }
  });

  it("the loader serves the tagged items", async () => {
    for (const [level, bank] of [["SL", "ib-sl"], ["HL", "ib-hl"]] as const) {
      const byId = new Map((await loadBankQuestions(bank)).map((question) => [question.id, question]));
      for (const row of (aa.rows as { level: string; id: string; officialItems: string[] }[]).filter((entry) => entry.level === level)) {
        expect(byId.get(row.id)?.officialItems, row.id).toEqual(row.officialItems);
      }
    }
  });
});

describe("IGCSE Physics 0625 older-syllabus section tags", () => {
  const codes = new Set(official0625.sections.map((section) => section.code));
  const raws = rawRows("src/data/production/igcse-physics-0625.json");

  it("gives current codes to 2020–2022 rows and labels only to practical rows", () => {
    expect(physics0625.rows.length).toBeGreaterThan(0);
    for (const row of physics0625.rows as { id: string; codes?: string[]; labels?: string[] }[]) {
      const raw = raws.get(row.id);
      expect(raw, row.id).toBeDefined();
      if (row.codes?.length) {
        expect(raw!.courseEra, row.id).toBe("2020_2022");
        expect(row.labels, row.id).toBeUndefined();
        for (const code of row.codes) expect(codes.has(code), `${row.id} ${code}`).toBe(true);
      } else {
        expect(raw!.primaryTopicId, row.id).toBe("practical-skills");
        expect(row.labels, row.id).toEqual(["Experimental skills and investigations"]);
      }
    }
  });

  it("the loader shows the tagged sections instead of 'Earlier syllabus content'", async () => {
    const byId = new Map((await loadBankQuestions("igcse-physics-0625")).map((question) => [question.id, question]));
    const titles = new Map(official0625.sections.map((section) => [section.code, section.title]));
    for (const row of physics0625.rows as { id: string; codes?: string[]; labels?: string[] }[]) {
      const question = byId.get(row.id)!;
      for (const code of row.codes ?? []) {
        expect(question.officialCodeRefs, row.id).toContain(`current_2026:${code}`);
        expect(question.subtopics, row.id).toContain(titles.get(code));
      }
      for (const label of row.labels ?? []) expect(question.subtopics, row.id).toContain(label);
    }
  });
});

describe("IB Physics, Economics, Computer Science and IGCSE Economics label tags", () => {
  const courseOf: Record<string, string> = {
    "ib-physics-sl": "ib-physics", "ib-physics-hl": "ib-physics",
    "ib-economics-sl": "ib-economics", "ib-economics-hl": "ib-economics",
    "ib-computer-science-sl": "ib-computer-science", "ib-computer-science-hl": "ib-computer-science",
    "igcse-economics-0455": "igcse-economics-0455",
  };

  it("adds lesson practice labels (SL banks: SL lessons' labels only) with their current-guide topics", () => {
    expect(labels.rows.length).toBeGreaterThan(0);
    const seen = new Set<string>();
    for (const row of labels.rows as { bank: string; id: string; labels: string[]; topics: string[] }[]) {
      const key = `${row.bank}:${row.id}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
      const course = COURSES.find((entry) => entry.slug === courseOf[row.bank]);
      expect(course, key).toBeDefined();
      const sl = row.bank.endsWith("-sl");
      const allowed = new Set(course!.items.items.filter((entry) => !sl || entry.level === course!.levels.base).flatMap(itemPracticeLabels));
      expect(row.labels.length, key).toBeGreaterThan(0);
      for (const label of row.labels) expect(allowed.has(label), `${key} ${label}`).toBe(true);
      const topics = row.labels.map(currentTopicOf[course!.slug]);
      for (const [index, topic] of topics.entries()) expect(topic, `${key} ${row.labels[index]}`).toBeTruthy();
      expect(row.topics, key).toEqual([...new Set(topics)]);
    }
  });

  it("never shows an added label as an earlier-syllabus one", () => {
    for (const row of labels.rows as { bank: string; id: string; labels: string[] }[]) {
      const older = [{ year: 1900, subtopics: row.labels, skills: [] }];
      expect([...earlierOnlyLabels(row.bank, older, row.labels)], `${row.bank}:${row.id}`).toEqual([]);
    }
  });

  it("0455: picks the lesson's label for the skill assessed, not its first label (PR #670 review)", () => {
    const of = (id: string) => (labels.rows as { bank: string; id: string; labels: string[] }[]).find((row) => row.bank === "igcse-economics-0455" && row.id === id)?.labels;
    expect(of("0455-2019-m-12-q19")).toEqual(["policies to reduce unemployment"]);
    expect(of("0455-2019-m-12-q24")).toEqual(["consequences of economic growth"]);
    expect(of("0455-2019-w-12-q12")).toEqual(["classification of firms"]);
  });

  it("the loader serves the added labels", async () => {
    const banks = [...new Set((labels.rows as { bank: string }[]).map((row) => row.bank))];
    for (const bank of banks) {
      const byId = new Map((await loadBankQuestions(bank as BankSlug)).map((question) => [question.id, question]));
      for (const row of (labels.rows as { bank: string; id: string; labels: string[] }[]).filter((entry) => entry.bank === bank)) {
        const question = byId.get(row.id);
        expect(question, row.id).toBeDefined();
        for (const label of row.labels) expect(question!.subtopics, row.id).toContain(label);
      }
    }
  });
});
