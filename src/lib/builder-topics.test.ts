import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PUBLIC_BANK_INDEX_FILES } from "@/lib/bank-index-manifest";
import { buildTopicIndex, countNodes, knownKeys, partlyCovered, selectionMatcher, subtopicKey, toggleKey, topicKey, type BuilderQuestion } from "@/lib/builder-topics";
import type { BankSlug } from "@/lib/catalog";
import { CURRENT_SYLLABUS_TAG_FILES } from "@/lib/current-syllabus-tags.mjs";
import { PHYSICS_0625_SECTIONS } from "@/lib/igcse-0625-official.mjs";
import { getMathsPickerTopics } from "@/lib/maths-picker";
import { filterQuestions } from "@/lib/question-filter";
import type { PublicBankIndex } from "@/lib/question-index";
import type { UnifiedQuestion } from "@/lib/questions";

function load(bank: BankSlug): BuilderQuestion[] {
  const index = JSON.parse(readFileSync(join(process.cwd(), "public", "bank-index", PUBLIC_BANK_INDEX_FILES[bank as keyof typeof PUBLIC_BANK_INDEX_FILES]), "utf8")) as PublicBankIndex;
  return index.questions.map((question) => ({ ...question, bankSlug: bank }));
}

describe("builder topic index", () => {
  const biology = load("igcse-biology-0610");
  const biologyIndex = buildTopicIndex(biology, "igcse-biology-0610");

  it("uses the bank page's official headings, not raw section codes", () => {
    expect(biologyIndex.tree.length).toBeGreaterThan(10);
    const labels = biologyIndex.tree.flatMap((node) => node.subtopics.map((subtopic) => subtopic.label));
    expect(labels.length).toBeGreaterThan(20);
    expect(labels.some((label) => /^\d+(\.\d+)*$/.test(label))).toBe(false);
  });

  it("counts each node exactly as the bank page filter would when partial matches are included", () => {
    const all = biology.map((question) => ({ ...question, skills: question.skills ?? [], searchText: "", courseEra: "", secondarySubtopics: [] })) as unknown as UnifiedQuestion[];
    const counts = countNodes(biologyIndex, biology.map((question) => question.id), "any");
    const node = biologyIndex.tree[2];
    expect(counts.get(node.key)).toBe(filterQuestions(all, { topics: [node.key.slice(2)] }).length);
    const sub = node.subtopics[0];
    expect(counts.get(sub.key)).toBe(filterQuestions(all, { subtopics: [sub.key.split("␟")[1]] }).length);
  });

  it("drops nodes that have no questions in the bank", () => {
    const counts = countNodes(biologyIndex, biology.map((question) => question.id), "any");
    expect(biologyIndex.tree.every((node) => (counts.get(node.key) ?? 0) > 0 && node.subtopics.every((subtopic) => (counts.get(subtopic.key) ?? 0) > 0))).toBe(true);
  });

  it("follows the 0580 syllabus picker for clean maths banks", () => {
    const maths = load("igcse");
    const index = buildTopicIndex(maths, "igcse");
    const expected = getMathsPickerTopics(maths as never).filter((topic) => index.tree.some((node) => node.key === topicKey(topic)));
    expect(index.tree.map((node) => node.key)).toEqual(expected.map(topicKey));
    expect(index.tree[0].subtopics.length).toBeGreaterThan(3);
    // Earlier-syllabus aliases live only under "Earlier syllabus", never beside current sections.
    for (const node of index.tree) {
      const labels = node.subtopics.map((subtopic) => subtopic.label);
      expect(new Set(labels).size).toBe(labels.length);
      expect(node.subtopics.every((subtopic) => subtopic.key.includes("earlier-only:") === (node.label === "Earlier syllabus"))).toBe(true);
    }
  });

  it("matches any selected topic or subtopic, and everything when nothing is selected", () => {
    const [first, second] = biologyIndex.tree;
    const inFirst = biology.find((question) => biologyIndex.keysById.get(question.id)?.includes(first.key))!;
    const inSecondOnly = biology.find((question) => {
      const keys = biologyIndex.keysById.get(question.id) ?? [];
      return keys.includes(second.subtopics[0].key) && !keys.includes(first.key);
    })!;
    expect(selectionMatcher(biologyIndex, new Set(), "any")(inFirst.id)).toBe(true);
    const match = selectionMatcher(biologyIndex, new Set([first.key, second.subtopics[0].key]), "any");
    expect(match(inFirst.id) && match(inSecondOnly.id)).toBe(true);
    expect(selectionMatcher(biologyIndex, new Set([first.key]), "any")(inSecondOnly.id)).toBe(false);
  });
});

describe("main-topic scope", () => {
  const biology = load("igcse-biology-0610");
  const biologyIndex = buildTopicIndex(biology, "igcse-biology-0610");
  const chemistry = load("igcse-chemistry-0620");
  const chemistryIndex = buildTopicIndex(chemistry, "igcse-chemistry-0620");
  const classification = topicKey("Characteristics and classification of living organisms");

  // A student report: picking classification gave a 15-mark measles question about immunity,
  // tagged with classification only for its 2-mark "label the virus" part.
  it("by default leaves out questions that only partly cover a picked topic", () => {
    const measles = biology.find((question) => question.id === "0610-2019-m-42-q6")!;
    expect(measles.primaryTopic).toBe("Diseases and immunity");
    expect(selectionMatcher(biologyIndex, new Set([classification]))(measles.id)).toBe(false);
    expect(selectionMatcher(biologyIndex, new Set([classification]), "any")(measles.id)).toBe(true);
    expect(selectionMatcher(biologyIndex, new Set([topicKey("Diseases and immunity")]))(measles.id)).toBe(true);
  });

  it("counts fewer questions by default, but never empties a topic", () => {
    const ids = chemistry.map((question) => question.id);
    const main = countNodes(chemistryIndex, ids);
    const any = countNodes(chemistryIndex, ids, "any");
    let partial = 0;
    for (const node of chemistryIndex.tree) {
      expect(main.get(node.key) ?? 0).toBeLessThanOrEqual(any.get(node.key) ?? 0);
      expect(main.get(node.key) ?? 0).toBeGreaterThan(0);
      partial += (any.get(node.key) ?? 0) - (main.get(node.key) ?? 0);
    }
    expect(partial).toBeGreaterThan(0);
    // Earlier-syllabus and review groups are tags: picking one takes every tagged question.
    for (const topic of ["Earlier syllabus topics", "Questions needing section review"]) {
      expect(main.get(topicKey(topic))).toBe(any.get(topicKey(topic)));
    }
  });

  it("keeps a picked subtopic to questions mainly on its parent topic", () => {
    for (const question of chemistry) {
      for (const key of chemistryIndex.mainKeysById.get(question.id) ?? []) {
        const parent = key.slice(2).split("␟")[0];
        if (!/earlier syllabus|needing section review/i.test(parent)) expect([question.primaryTopic, question.secondaryTopics[0]]).toContain(parent);
      }
    }
  });

  it("keeps older-syllabus questions under their own topic", () => {
    const physics = load("igcse-physics-0625");
    const index = buildTopicIndex(physics, "igcse-physics-0625");
    // Logic-gate questions: dropped from the 2023 syllabus, so they stay in the earlier-syllabus bucket. (Older
    // motion/forces questions all carry reviewed current sections since 2026-12-09, so none are left there.)
    const older = physics.filter((question) => question.primaryTopic === "Earlier syllabus topics" && question.secondaryTopics[0] === "Electricity and magnetism");
    expect(older.length).toBeGreaterThan(20);
    const match = selectionMatcher(index, new Set([topicKey("Electricity and magnetism")]));
    expect(older.every((question) => match(question.id))).toBe(true);
  });

  it("files older questions with reviewed current sections under their most-marked section's topic", () => {
    const physics = load("igcse-physics-0625");
    const index = buildTopicIndex(physics, "igcse-physics-0625");
    const byId = new Map(physics.map((question) => [question.id, question]));
    const tagged = (CURRENT_SYLLABUS_TAG_FILES.physics0625.rows as { id: string; codes?: string[] }[]).filter((row) => row.codes?.length);
    expect(tagged.length).toBeGreaterThan(1000);
    const sources = new Map((JSON.parse(readFileSync(join(process.cwd(), "src", "data", "production", "igcse-physics-0625.json"), "utf8")) as { questions: { id: string; primaryTopic: string }[] }).questions.map((raw) => [raw.id, raw.primaryTopic]));
    const sectionTopic = new Map(PHYSICS_0625_SECTIONS.map((section) => [section.code, section.topic]));
    const matchers = new Map<string, (id: string) => boolean>();
    let moved = 0;
    for (const row of tagged) {
      const topic = sectionTopic.get(row.codes![0])!;
      expect(byId.get(row.id)?.primaryTopic, row.id).toBe(topic);
      if (topic !== sources.get(row.id)) moved += 1;
      const match = matchers.get(topic) ?? selectionMatcher(index, new Set([topicKey(topic)]));
      matchers.set(topic, match);
      expect(match(row.id), row.id).toBe(true);
    }
    // Most keep their old topic; questions whose marks are mostly another topic's (e.g. pressure in a gas question) move.
    expect(moved).toBeLessThan(tagged.length / 10);
  });

  it("names the picked topics a partial match covers", () => {
    const measles = biology.find((question) => question.id === "0610-2019-m-42-q6")!;
    const labels = (selection: string[]) => partlyCovered(biologyIndex, new Set(selection), measles.id);
    expect(labels([classification])).toEqual(["Characteristics and classification of living organisms"]);
    expect(labels([classification, topicKey("Diseases and immunity")])).toEqual([]);
  });
});

describe("toggleKey", () => {
  const tree = [{ key: topicKey("A"), label: "A", subtopics: [{ key: subtopicKey("A", "a1"), label: "a1" }, { key: subtopicKey("A", "a2"), label: "a2" }] }];
  it("picking a whole topic clears its subtopics, and the reverse", () => {
    const withSubs = toggleKey(tree, toggleKey(tree, new Set(), subtopicKey("A", "a1")), subtopicKey("A", "a2"));
    expect([...withSubs]).toEqual([subtopicKey("A", "a1"), subtopicKey("A", "a2")]);
    const whole = toggleKey(tree, withSubs, topicKey("A"));
    expect([...whole]).toEqual([topicKey("A")]);
    expect([...toggleKey(tree, whole, subtopicKey("A", "a1"))]).toEqual([subtopicKey("A", "a1")]);
    expect([...toggleKey(tree, whole, topicKey("A"))]).toEqual([]);
  });
  it("keeps only keys this tree knows", () => {
    expect([...knownKeys(tree, ["t:A", "t:Nope", "s:A␟zz"])]).toEqual(["t:A"]);
  });
});
