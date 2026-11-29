/**
 * "Search filters" on bank pages: narrows the Filters panel's topics, subtopics and years to what a
 * student types. It only decides which options to show; ticking one still goes through the explorer's
 * normal toggle, so topic matching itself is unchanged.
 */
import syllabus0580 from "@/data/igcse-0580-official-2025.json";
import { getMathsPickerSections, isCleanMathsBank } from "@/lib/maths-picker";
import { CHEMISTRY_0620_SECTIONS } from "@/lib/igcse-0620-official.mjs";
import { PHYSICS_0625_SECTIONS } from "@/lib/igcse-0625-official.mjs";
import { BIOLOGY_0610_SECTIONS } from "@/lib/igcse-0610-official.mjs";
import { COORDINATED_0654_SECTIONS } from "@/lib/igcse-0654-official.mjs";
import { ECONOMICS_0455_SECTIONS, ECONOMICS_0455_TOPICS } from "@/lib/igcse-0455-official.mjs";

/** Lower-case, accent-free, single-spaced; underscores and dashes read as spaces/hyphens. */
export function normalizeFilterText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type FilterMatchMode = "word-start" | "substring";

function startsAWord(haystack: string, word: string): boolean {
  for (let at = haystack.indexOf(word); at >= 0; at = haystack.indexOf(word, at + 1)) {
    if (at === 0 || !/[\p{L}\p{N}]/u.test(haystack[at - 1])) return true;
  }
  return false;
}

/**
 * True when every word of the query appears in the option's texts (its label, its stored value and
 * any syllabus codes), so "ratio prop", "Ratio" and "E1.11" all find "Ratio and proportion". In
 * "word-start" mode each word must begin a word there; "substring" mode accepts it anywhere ("portion").
 */
export function matchesFilterQuery(query: string, texts: readonly string[], mode: FilterMatchMode = "substring"): boolean {
  const words = normalizeFilterText(query).split(" ").filter(Boolean);
  if (!words.length) return true;
  const haystack = normalizeFilterText(texts.join(" "));
  return words.every((word) => mode === "word-start" ? startsAWord(haystack, word) : haystack.includes(word));
}

/**
 * The options matching a query: word-start matches when there are any (so "ratio" doesn't also list
 * "Mensuration"), otherwise substring matches. `lists` are searched together so the fallback is all-or-nothing.
 */
export function searchFilterOptions<K extends string>(query: string, lists: Record<K, readonly { value: string; texts: readonly string[] }[]>): Record<K, string[]> {
  const run = (mode: FilterMatchMode) => Object.fromEntries(Object.entries(lists).map(([key, items]) => [key, (items as { value: string; texts: readonly string[] }[]).filter((item) => matchesFilterQuery(query, item.texts, mode)).map((item) => item.value)])) as Record<K, string[]>;
  const starts = run("word-start");
  return Object.values<string[]>(starts).some((values) => values.length) ? starts : run("substring");
}

type CodeMap = ReadonlyMap<string, readonly string[]>;
const codeMaps = new Map<string, CodeMap>();

function addCode(map: Map<string, string[]>, value: string | undefined, ...codes: (string | null | undefined)[]) {
  if (!value) return;
  const list = map.get(value) ?? [];
  for (const code of codes) if (code && !list.includes(code)) list.push(code);
  map.set(value, list);
}

function buildCodeMap(bank: string): CodeMap {
  const map = new Map<string, string[]>();
  if (bank === "igcse") {
    // Picker values are "1.1 Types of number"; students also know the tier codes C1.1 / E1.1 and C1 / E1.
    for (const topic of syllabus0580.topics) {
      addCode(map, topic.title, `C${topic.code}`, `E${topic.code}`);
      for (const section of topic.sections) addCode(map, `${section.code} ${section.title}`, section.coreCode, section.extendedCode);
    }
  } else if (bank === "igcse-chemistry-0620" || bank === "igcse-physics-0625") {
    const sections = bank === "igcse-chemistry-0620" ? CHEMISTRY_0620_SECTIONS : PHYSICS_0625_SECTIONS;
    for (const section of sections) {
      addCode(map, section.title, section.code);
      addCode(map, section.topic, section.topicCode);
    }
  } else if (bank === "igcse-biology-0610") {
    for (const section of BIOLOGY_0610_SECTIONS) {
      addCode(map, section.title, section.code);
      addCode(map, section.topic, section.code.split(".")[0]);
    }
  } else if (bank === "igcse-coordinated-sciences-0654") {
    for (const section of COORDINATED_0654_SECTIONS) {
      addCode(map, section.studentTitle, section.code);
      addCode(map, section.topic, section.code.split(".")[0]);
    }
  } else if (bank === "igcse-economics-0455") {
    for (const section of ECONOMICS_0455_SECTIONS) {
      addCode(map, section.title, section.code);
      addCode(map, ECONOMICS_0455_TOPICS[section.topic], String(section.topic + 1));
    }
  }
  return map;
}

/** Official syllabus codes for a bank's topic and subtopic filter values, where the bank has them. */
export function filterCodes(bank: string | undefined, value: string): readonly string[] {
  if (!bank) return [];
  let map = codeMaps.get(bank);
  if (!map) {
    map = buildCodeMap(bank);
    codeMaps.set(bank, map);
  }
  return map.get(value) ?? [];
}

type ParentSourceQuestion = { primaryTopic?: string; subtopics: readonly string[] };

/**
 * Subtopic value -> the topic it sits under, for showing search matches beneath their parent. The
 * bank's controlled tree decides first (clean maths banks use their section list); otherwise the
 * subtopic goes under the listed topic most of its questions name as primary.
 */
export function subtopicParents(
  bank: string | undefined,
  topics: readonly string[],
  subtopics: readonly string[],
  questions: readonly ParentSourceQuestion[],
  controlledFor: (topic: string) => readonly string[],
): Map<string, string> {
  const parents = new Map<string, string>();
  const wanted = new Set(subtopics);
  if (isCleanMathsBank(bank)) {
    for (const section of getMathsPickerSections(bank ?? "")) if (wanted.has(section.value)) parents.set(section.value, section.topic);
    return parents;
  }
  for (const topic of topics) {
    for (const value of controlledFor(topic)) if (wanted.has(value) && !parents.has(value)) parents.set(value, topic);
  }
  const listed = new Set(topics);
  const counts = new Map<string, Map<string, number>>();
  for (const question of questions) {
    const topic = question.primaryTopic;
    if (!topic || !listed.has(topic)) continue;
    for (const value of question.subtopics) {
      if (!wanted.has(value) || parents.has(value)) continue;
      const byTopic = counts.get(value) ?? new Map<string, number>();
      byTopic.set(topic, (byTopic.get(topic) ?? 0) + 1);
      counts.set(value, byTopic);
    }
  }
  const order = new Map(topics.map((topic, index) => [topic, index]));
  for (const [value, byTopic] of counts) {
    const [best] = [...byTopic].sort((a, b) => b[1] - a[1] || (order.get(a[0]) ?? 0) - (order.get(b[0]) ?? 0));
    if (best) parents.set(value, best[0]);
  }
  return parents;
}

/** Matched subtopics grouped under their parent topics in topic order; any without a parent come last. */
export function groupByParent(
  values: readonly string[],
  parents: ReadonlyMap<string, string>,
  topicOrder: readonly string[],
): { topic: string | null; values: string[] }[] {
  const groups = new Map<string | null, string[]>();
  for (const value of values) {
    const topic = parents.get(value) ?? null;
    groups.set(topic, [...(groups.get(topic) ?? []), value]);
  }
  const ordered: { topic: string | null; values: string[] }[] = [];
  for (const topic of topicOrder) {
    const group = groups.get(topic);
    if (group) ordered.push({ topic, values: group });
  }
  for (const [topic, group] of groups) if (topic !== null && !topicOrder.includes(topic)) ordered.push({ topic, values: group });
  const orphans = groups.get(null);
  if (orphans) ordered.push({ topic: null, values: orphans });
  return ordered;
}
