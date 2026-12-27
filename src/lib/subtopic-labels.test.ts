import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PUBLIC_BANK_INDEX_FILES } from "@/lib/bank-index-manifest";
import { buildTopicIndex, subtopicKey, topicKey, type BuilderQuestion, type TopicIndex } from "@/lib/builder-topics";
import type { BankSlug } from "@/lib/catalog";
import { CHEMISTRY_0620_SECTIONS } from "@/lib/igcse-0620-official.mjs";
import { EARLIER_MATHS_TOPIC, getMathsPickerGroups, getMathsPickerTopics, isCleanMathsBank, isMathsEarlierToken, mathsEarlierToken, mathsPickerLabel } from "@/lib/maths-picker";
import { formatPublicLabel } from "@/lib/presentation";
import { filterQuestions, isMainTopic } from "@/lib/question-filter";
import { publicMetadataToQuestion, type PublicBankIndex } from "@/lib/question-index";
import type { QuestionFilters, UnifiedQuestion } from "@/lib/questions";
import { emptySubtopics } from "@/lib/subtopic-availability";
import { getControlledSubtopics, getSubtopicGroups, getTopicOptions } from "@/lib/taxonomy-router";

// The real filter, counted: one run over the bank is the budget, however many labels are asked about.
vi.mock("@/lib/question-filter", async (importActual) => {
  const actual = await importActual<typeof import("@/lib/question-filter")>();
  return { ...actual, filterQuestions: vi.fn(actual.filterQuestions) };
});

const BANKS = Object.keys(PUBLIC_BANK_INDEX_FILES) as (keyof typeof PUBLIC_BANK_INDEX_FILES)[];
const metadata = (bank: keyof typeof PUBLIC_BANK_INDEX_FILES) =>
  (JSON.parse(readFileSync(join(process.cwd(), "public", "bank-index", PUBLIC_BANK_INDEX_FILES[bank]), "utf8")) as PublicBankIndex).questions;

/** What "greyed out" means: with the other filters applied, picking this one label lists nothing. */
function emptyByFilter(questions: UnifiedQuestion[], filters: QuestionFilters, values: readonly string[], mainTopicOnly: boolean): string[] {
  const base = filterQuestions(questions, { ...filters, subtopics: [], search: undefined, sort: undefined, mainTopicOnly });
  return values.filter((value) => !filterQuestions(base, { subtopics: [value] }).length);
}

/** What the builder's tree means: each node holds exactly what the bank page lists for that topic or subtopic. */
function treeByFilter(questions: readonly BuilderQuestion[], bank: BankSlug): TopicIndex {
  const rows = questions.map((question) => ({ ...question, skills: question.skills ?? [], secondarySubtopics: [], courseEra: "", searchText: "" })) as unknown as UnifiedQuestion[];
  const maths = isCleanMathsBank(bank);
  const keysById = new Map<string, string[]>();
  const mainKeysById = new Map<string, string[]>();
  const put = (map: Map<string, string[]>, id: string, key: string) => { map.set(id, [...(map.get(id) ?? []), key]); };
  const add = (key: string, topic: string, matching: UnifiedQuestion[]) => {
    for (const question of matching) {
      put(keysById, question.id, key);
      if (isMainTopic(question, topic)) put(mainKeysById, question.id, key);
    }
    return matching.length > 0;
  };
  const tree: TopicIndex["tree"] = [];
  for (const topic of maths ? getMathsPickerTopics(rows) : getTopicOptions(rows)) {
    if (!add(topicKey(topic), topic, filterQuestions(rows, { topics: [topic] }))) continue;
    const values = maths
      ? getMathsPickerGroups(rows, [topic], []).relevant.filter((value) => isMathsEarlierToken(value) === (topic === EARLIER_MATHS_TOPIC))
      : getControlledSubtopics(bank, topic);
    const subtopics = [...new Set(values)]
      .filter((value) => add(subtopicKey(topic, value), topic, filterQuestions(rows, { subtopics: [value] })))
      .map((value) => ({ key: subtopicKey(topic, value), label: maths ? mathsPickerLabel(bank, value) : value }));
    tree.push({ key: topicKey(topic), label: formatPublicLabel(topic), subtopics });
  }
  return { tree, keysById, mainKeysById };
}

/** Filters a student can combine, spread over the bank's own values. */
function filterCombinations(questions: UnifiedQuestion[], topics: string[], labels: string[]): QuestionFilters[] {
  const distinct = (pick: (question: UnifiedQuestion) => string) => [...new Set(questions.map(pick))].sort();
  const years = distinct((question) => String(question.year));
  const papers = distinct((question) => String(question.paper));
  const last = years.at(-1)!;
  return [
    {},
    ...topics.map((topic) => ({ topics: [topic] })),
    ...[years[0], last].map((year) => ({ years: [year] })),
    ...topics.slice(0, 6).map((topic, index) => ({ topics: [topic], years: [years[index % years.length]] })),
    ...papers.map((paper) => ({ papers: [paper], years: [last] })),
    ...distinct((question) => question.session).map((session) => ({ sessions: [session], years: [last] })),
    { topics: topics.slice(0, 3), subtopics: labels.slice(0, 40), years: years.slice(-2), search: "energy", sort: "topic" },
    { calculator: ["calculator"], years: [last] },
    { years: ["1900"] },
  ];
}

describe("subtopic labels agree with the bank filter", () => {
  it.each(BANKS)("greys out the same subtopics, in the same order: %s", (bank) => {
    const questions = metadata(bank).map((question) => publicMetadataToQuestion(question, bank));
    const maths = isCleanMathsBank(bank);
    const topics = maths ? getMathsPickerTopics(questions) : getTopicOptions(questions);
    const labels = [...(maths ? getMathsPickerGroups(questions, [], []) : getSubtopicGroups(questions, [], [])).all, "No such label"];
    for (const filters of filterCombinations(questions, topics, labels)) {
      for (const mainTopicOnly of filters.topics ? [true, false] : [true]) {
        expect([...emptySubtopics(questions, filters, labels, mainTopicOnly)], JSON.stringify({ filters, mainTopicOnly }))
          .toEqual(emptyByFilter(questions, filters, labels, mainTopicOnly));
      }
    }
  });

  it.each(BANKS)("builds the same topic tree and question keys: %s", (bank) => {
    const questions = metadata(bank).map((question) => ({ ...question, bankSlug: bank }));
    const actual = buildTopicIndex(questions, bank);
    const expected = treeByFilter(questions, bank);
    expect(actual.tree).toEqual(expected.tree);
    expect([...actual.keysById]).toEqual([...expected.keysById]);
    expect([...actual.mainKeysById]).toEqual([...expected.mainKeysById]);
  });

  it("handles a bank with no questions", () => {
    expect([...emptySubtopics([], {}, ["b", "a"], true)]).toEqual(["b", "a"]);
    expect(buildTopicIndex([], "igcse-biology-0610")).toEqual({ tree: [], keysById: new Map(), mainKeysById: new Map() });
  });
});

describe("each bank's own label rules", () => {
  const row = (bankSlug: string, fields: Partial<UnifiedQuestion>) => ({
    id: "q", bankSlug, year: 2024, paper: 2, number: 1, primaryTopic: "T", secondaryTopics: [], subtopics: [], skills: [], officialCodeRefs: [], ...fields,
  }) as unknown as UnifiedQuestion;
  const listed = (question: UnifiedQuestion, label: string) => {
    const found = filterQuestions([question], { subtopics: [label] }).length === 1;
    expect(emptySubtopics([question], {}, [label], false).has(label)).toBe(!found);
    return found;
  };

  it("lists 0620 questions under official headings by section code, including a second section's alias", () => {
    const [first, second, third] = CHEMISTRY_0620_SECTIONS;
    const question = row("igcse-chemistry-0620", { subtopics: [third.title, "Own label"], officialCodeRefs: [`current_2026:${first.code}`, `alias_current:${second.code}`] });
    expect([first.title, second.title, third.title, "Own label"].map((label) => listed(question, label))).toEqual([true, true, false, true]);
  });

  it("matches Economics on subtopics only, other banks on skills too", () => {
    expect(listed(row("ib-economics-hl", { skills: ["Skill"] }), "Skill")).toBe(false);
    expect(listed(row("ib-hl", { skills: ["Skill"] }), "Skill")).toBe(true);
  });

  it("reads a maths earlier-syllabus token however it was encoded, for its own bank only", () => {
    const question = row("igcse", { subtopics: ["Matrix operations and algebra"] });
    expect(listed(question, mathsEarlierToken("igcse", "Matrix operations and algebra"))).toBe(true);
    expect(listed(question, "earlier-only:igcse:Matrix operations and algebra")).toBe(true);
    expect(listed(question, mathsEarlierToken("igcse-additional", "Matrix operations and algebra"))).toBe(false);
    expect(listed(question, "earlier-only:igcse:%")).toBe(false);
  });
});

describe("work done per click", () => {
  const questions = metadata("igcse-coordinated-sciences-0654");
  beforeEach(() => { vi.mocked(filterQuestions).mockClear(); });

  it("filters the bank once to grey out subtopics, not once per subtopic", () => {
    const rows = questions.map((question) => publicMetadataToQuestion(question, "igcse-coordinated-sciences-0654"));
    emptySubtopics(rows, {}, getSubtopicGroups(rows, [], []).all, true);
    expect(filterQuestions).toHaveBeenCalledTimes(1);
  });

  it("filters the bank once to build the builder's topic tree", () => {
    buildTopicIndex(questions.map((question) => ({ ...question, bankSlug: "igcse-coordinated-sciences-0654" as const })), "igcse-coordinated-sciences-0654");
    expect(filterQuestions).toHaveBeenCalledTimes(1);
  });
});
