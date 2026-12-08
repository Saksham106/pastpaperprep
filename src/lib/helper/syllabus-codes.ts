import { safeHelperPath } from "@/lib/helper/site-paths";
import type { UnifiedQuestion } from "@/lib/questions";

// Official syllabus codes ("D2.1", "A1.1", "E2.7", "14.6") to the bank's own filter. Banks tag questions with their
// official codes in different shapes ("D2.1", "current_2025:E2.7", "9709:2020:6.5", AA's items "2.6"), and the bank
// page filters on the exact tag (`officialCode=` or `item=`), so Pepper opens the code itself, not the nearest subtopic.

type CodeQuestion = Pick<UnifiedQuestion, "id" | "subtopics" | "primaryTopic" | "officialCodeRefs" | "officialItems">;

export type SyllabusCodeMatch = {
  /** The bank's tag, e.g. "current_2025:E2.7". */
  ref: string;
  questions: number;
  /** How many of them this student can open (all of them when no rule was given). */
  open: number;
  /** The bank page filtered to exactly this code. */
  link: string;
  /** Where the code sits in the bank's own topics, most common first. */
  topic: string;
  subtopics: string[];
};

/** Most separate tags returned for one code (Core and Extended versions of a code are separate tags). */
const MAX_MATCHES = 3;
/** Years and syllabus numbers ("2020", "0580") are parts of tags, never codes a student means. */
const NOT_A_CODE = /^\d{4}$/;

/** "d2.1" → "D2.1", "Structure 2.2" → "STRUCTURE 2.2". Null for anything that can't be a code. */
export function normalizeSyllabusCode(input: string): string | null {
  const code = input.trim().replace(/^(?:code|section|topic|syllabus)\s+/i, "").replace(/\s+/g, " ").toUpperCase();
  if (!code || code.length > 24 || NOT_A_CODE.test(code) || !/\d/.test(code)) return null;
  return /^[A-Z0-9 .]+$/.test(code) ? code : null;
}

/** Whether one of a tag's ":"-separated parts is the code (or, with `within`, a point inside it: "4.3" holds "4.3.1"). */
const partIs = (part: string, code: string, within: boolean) => part.toUpperCase() === code || (within && part.toUpperCase().startsWith(`${code}.`));
function tagHas(ref: string, code: string, within = false): boolean {
  return ref.split(":").some((part) => partIs(part, code, within));
}

const ranked = (values: Iterable<string>, limit: number) => {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([value]) => value);
};

/** The tag up to and including the part that is the code: bullet points under one code ("…:S6.4:B09") group together. */
function family(ref: string, code: string, within: boolean): string {
  const parts = ref.split(":");
  const at = parts.findIndex((part) => partIs(part, code, within));
  return [...parts.slice(0, at), code].join(":");
}

/** Most tags in one link (the bank page reads up to 20 values per filter). */
const MAX_REFS = 20;

function linkFor(bank: string, param: "officialCode" | "item", refs: readonly string[]): { link: string; refs: string[] } | null {
  for (let count = Math.min(refs.length, MAX_REFS); count > 0; count -= 1) {
    const link = `/banks/${bank}?${refs.slice(0, count).map((ref) => `${param}=${encodeURIComponent(ref)}`).join("&")}`;
    if (safeHelperPath(link)) return { link, refs: refs.slice(0, count) };
  }
  return null;
}

function matchesFor(questions: readonly CodeQuestion[], bank: string, code: string, within = false, canOpen?: (question: CodeQuestion) => boolean): SyllabusCodeMatch[] {
  type Group = { param: "officialCode" | "item"; refs: Map<string, number> };
  const groups = new Map<string, Group>();
  const add = (key: string, param: Group["param"], ref: string) => {
    const group = groups.get(key) ?? { param, refs: new Map() };
    group.refs.set(ref, (group.refs.get(ref) ?? 0) + 1);
    groups.set(key, group);
  };
  for (const question of questions) {
    for (const ref of question.officialCodeRefs ?? []) if (tagHas(ref, code, within)) add(`code:${family(ref, code, within)}`, "officialCode", ref);
    for (const item of question.officialItems ?? []) if (partIs(item, code, within)) add(`item:${code}`, "item", item);
  }
  // A bank that tags a question twice ("current_2025:E2.7" and "deterministic_v3:E2.7") keeps the current syllabus's tags.
  const current = [...groups.keys()].filter((key) => /^code:current/.test(key) || /^code:[^:]+$/.test(key) || key.startsWith("item:"));
  const keys = current.length ? current : [...groups.keys()];
  return keys.flatMap((key): SyllabusCodeMatch[] => {
    const group = groups.get(key)!;
    const refs = [...group.refs].sort((a, b) => b[1] - a[1]).map(([ref]) => ref);
    const built = linkFor(bank, group.param, refs);
    if (!built) return [];
    const chosen = new Set(built.refs);
    const tagged = questions.filter((question) => (group.param === "item" ? question.officialItems ?? [] : question.officialCodeRefs ?? []).some((ref) => chosen.has(ref)));
    return [{
      ref: key.slice(key.indexOf(":") + 1),
      questions: tagged.length,
      open: canOpen ? tagged.filter(canOpen).length : tagged.length,
      link: built.link,
      topic: ranked(tagged.map((question) => question.primaryTopic).filter(Boolean), 1)[0] ?? "",
      subtopics: ranked(tagged.flatMap((question) => question.subtopics).filter((label) => label && !/earlier syllabus/i.test(label)), 3),
    }];
  }).sort((a, b) => b.questions - a.questions).slice(0, MAX_MATCHES);
}

/**
 * The bank's questions tagged with an official code. A bare number ("2.7") also finds the Core and Extended versions
 * of a Cambridge code ("C2.7", "E2.7"), and a section finds the points inside it. Empty when nothing is tagged with it.
 */
export function findSyllabusCode(questions: readonly CodeQuestion[], bank: string, input: string, canOpen?: (question: CodeQuestion) => boolean): { code: string; matches: SyllabusCodeMatch[]; tagged: boolean } | null {
  const code = normalizeSyllabusCode(input);
  if (!code) return null;
  const tagged = questions.some((question) => question.officialCodeRefs?.length || question.officialItems?.length);
  let matches = matchesFor(questions, bank, code, false, canOpen);
  if (!matches.length && /^\d/.test(code)) matches = [...matchesFor(questions, bank, `E${code}`, false, canOpen), ...matchesFor(questions, bank, `C${code}`, false, canOpen)].slice(0, MAX_MATCHES);
  // A section rather than a point ("4.3" where the bank tags "4.3.1", "4.3.2"): every point inside it.
  if (!matches.length) matches = matchesFor(questions, bank, code, true, canOpen);
  return { code, matches, tagged };
}
