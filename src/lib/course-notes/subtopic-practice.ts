// Practice by bank subtopic (`bank-subtopics` courses: IB Chemistry, IB Physics, IB Maths AI, IGCSE Physics 0625, IGCSE Chemistry 0620, IGCSE Biology 0610, IGCSE Co-ordinated Sciences 0654, IGCSE Economics 0455, IB Biology, IB Economics, IB Computer Science, IB Business Management, IB History): the generated counts and the links they describe.
// Server-side and small: the counts are made ahead of time by scripts/generate-notes-practice.mts (subtopic-counts.ts),
// so notes and bank pages never load a raw bank for them.
import biologyPracticeJson from "@/data/notes-practice/ib-biology.json";
import businessManagementPracticeJson from "@/data/notes-practice/ib-business-management.json";
import psychologyPracticeJson from "@/data/notes-practice/ib-psychology.json";
import essPracticeJson from "@/data/notes-practice/ib-ess.json";
import chemistryPracticeJson from "@/data/notes-practice/ib-chemistry.json";
import computerSciencePracticeJson from "@/data/notes-practice/ib-computer-science.json";
import economicsPracticeJson from "@/data/notes-practice/ib-economics.json";
import historyPracticeJson from "@/data/notes-practice/ib-history.json";
import mathsAiPracticeJson from "@/data/notes-practice/ib-math-ai.json";
import physicsPracticeJson from "@/data/notes-practice/ib-physics.json";
import chemistry0620PracticeJson from "@/data/notes-practice/igcse-chemistry-0620.json";
import biology0610PracticeJson from "@/data/notes-practice/igcse-biology-0610.json";
import coordinatedSciences0654PracticeJson from "@/data/notes-practice/igcse-coordinated-sciences-0654.json";
import economics0455PracticeJson from "@/data/notes-practice/igcse-economics-0455.json";
import physics0625PracticeJson from "@/data/notes-practice/igcse-physics-0625.json";
import computerScience0478PracticeJson from "@/data/notes-practice/igcse-computer-science-0478.json";

/** src/data/notes-practice/<course>.json. Counts are keyed by the course's level labels (IB Chemistry: SL / HL). */
export type SubtopicPracticeFile = {
  course: string;
  /** Each level's bank, whether it has a free tier (its links then say free=0, see `subtopicHref`), and its Core /
   * Extended route when one bank serves both levels (IGCSE sciences). */
  banks: Record<string, { slug: string; freeTier: boolean; route?: "core" | "extended" }>;
  /** Questions the bank page shows for each label, per level. */
  subtopics: Record<string, Record<string, number>>;
  /** Distinct questions per topic number and level: the base level counts its base items' labels, the extension level every item's. */
  topics: Record<string, Record<string, number>>;
  /** The bank topic most of a label's questions sit under (paper reports name questions by bank topic). */
  parents: Record<string, string>;
  /** Free-year questions (open without a plan) among each label's, per level. 0: the set opens only with a plan. */
  free: Record<string, Record<string, number>>;
  /** Free-year questions under each parent bank topic, per level: the free alternative offered beside a plan-only set. */
  freeTopics: Record<string, Record<string, number>>;
};

/** Every bank subtopic label an item practises: its own, then any it also teaches. */
export const itemPracticeLabels = (entry: { practice?: string; alsoPractises?: string[] }): string[] => (entry.practice ? [entry.practice, ...(entry.alsoPractises ?? [])] : []);

/**
 * The bank page filtered to one subtopic. A bank with free years opens free-only for visitors without a plan, so the
 * link says free=0: locked questions stay locked, but the page lists exactly the questions the count names.
 */
export function subtopicHref(bank: string, label: string, freeTier: boolean, route?: "core" | "extended"): string {
  return `/banks/${bank}?${new URLSearchParams({ ...(freeTier ? { free: "0" } : {}), subtopic: label, ...(route ? { route } : {}) })}`;
}

/**
 * The bank page filtered to one bank topic (main topic only, as `parents` counts it). No free=0: visitors without a plan
 * open on the topic's free questions, which is what this link offers them.
 */
export function bankTopicHref(bank: string, topic: string, route?: "core" | "extended"): string {
  return `/banks/${bank}?${new URLSearchParams({ topic, ...(route ? { route } : {}) })}`;
}

/** Each `bank-subtopics` course's generated counts, by course slug. A new course: generate its file, then add it here. */
const SOURCES: Record<string, SubtopicPracticeFile> = { "ib-chemistry": chemistryPracticeJson, "ib-physics": physicsPracticeJson, "ib-math-ai": mathsAiPracticeJson, "igcse-physics-0625": physics0625PracticeJson as SubtopicPracticeFile, "ib-biology": biologyPracticeJson, "ib-economics": economicsPracticeJson, "ib-computer-science": computerSciencePracticeJson, "igcse-chemistry-0620": chemistry0620PracticeJson as SubtopicPracticeFile, "igcse-biology-0610": biology0610PracticeJson as SubtopicPracticeFile, "ib-business-management": businessManagementPracticeJson, "igcse-coordinated-sciences-0654": coordinatedSciences0654PracticeJson as SubtopicPracticeFile, "igcse-computer-science-0478": computerScience0478PracticeJson, "igcse-economics-0455": economics0455PracticeJson as SubtopicPracticeFile, "ib-psychology": psychologyPracticeJson as SubtopicPracticeFile, "ib-ess": essPracticeJson as SubtopicPracticeFile, "ib-history": historyPracticeJson as SubtopicPracticeFile };

/** The course's practice file; throws for a course without one. */
export function subtopicPracticeFile(course: { slug: string }): SubtopicPracticeFile {
  const file = SOURCES[course.slug];
  if (!file) throw new Error(`No practice counts for ${course.slug}; run npm run generate:notes-practice and add the file to SOURCES`);
  return file;
}

/** A level's bank filtered to the label, opening exactly the questions the file counts for it. */
export function subtopicPracticeHref(file: SubtopicPracticeFile, label: string, level: string): string {
  const bank = file.banks[level];
  return subtopicHref(bank.slug, label, bank.freeTier, bank.route);
}
