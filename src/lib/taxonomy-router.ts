import { canonicalBiology0610Topic } from "@/lib/biology-0610-topic-aliases";
import { earlierOnlyLabels, earlierSyllabusFor } from "@/lib/earlier-syllabus";
import { BIOLOGY_0610_EARLIER, BIOLOGY_0610_EARLIER_TOPIC, BIOLOGY_0610_SECTIONS, BIOLOGY_0610_TOPICS, display0610Sections } from "@/lib/igcse-0610-official.mjs";
import economicsTaxonomy from "@/data/client/economics-0455-topics.json";
import computerScienceTaxonomy from "@/data/client/computer-science-0478-topics.json";
import ibComputerScienceTaxonomy from "@/data/client/ib-computer-science-topics.json";
import ibBusinessManagementTaxonomy from "@/data/client/ib-business-management-topics.json";
import ibPsychologyTaxonomy from "@/data/client/ib-psychology-topics.json";
import ibHistoryTaxonomy from "@/data/client/ib-history-topics.json";
import ibEssTaxonomy from "@/data/client/ib-ess-topics.json";
import { ECONOMICS_0455_TOPICS, ECONOMICS_0455_SECTIONS, ECONOMICS_0455_EARLIER } from "@/lib/igcse-0455-official.mjs";
import { OFFICIAL_0606_TOPICS, EARLIER_0606_TOPIC, EARLIER_0606_SUBTOPICS } from "@/lib/igcse-0606-official.mjs";
import numbered0606 from "@/data/igcse-0606-numbered-subtopics.json";
import { COORDINATED_0654_EARLIER, COORDINATED_0654_EARLIER_TOPIC, COORDINATED_0654_PRACTICAL_TOPIC, COORDINATED_0654_SECTIONS, COORDINATED_0654_TOPICS, display0654Sections } from "@/lib/igcse-0654-official.mjs";
import aaTaxonomy from "@/data/aa-official-subtopics/taxonomy.json";
import biologyOfficialTaxonomy from "@/data/client/ib-biology-groups.json";
import {
  getControlledSubtopics as getLegacyControlledSubtopics,
  getSubtopicGroups as getLegacySubtopicGroups,
  getTopicOptions as getLegacyTopicOptions,
} from "@/lib/taxonomy";
import type { UnifiedQuestion } from "@/lib/questions";
import { A_LEVEL_MATHS_9709, MATHS_9709_PAPERS, MATHS_9709_SECTION_ORDER } from "@/lib/a-level-9709";
import { A_LEVEL_PHYSICS_9702, PHYSICS_9702_SUBTOPICS, PHYSICS_9702_TOPIC_ORDER } from "@/lib/a-level-9702";
import { A_LEVEL_CHEMISTRY_9701, CHEMISTRY_9701_SUBTOPICS, CHEMISTRY_9701_TOPIC_ORDER } from "@/lib/a-level-9701";
import { A_LEVEL_BIOLOGY_9700, BIOLOGY_9700_SUBTOPICS, BIOLOGY_9700_TOPIC_ORDER } from "@/lib/a-level-9700";
import { A_LEVEL_ECONOMICS_9708, ECONOMICS_9708_SUBTOPICS, ECONOMICS_9708_TOPIC_ORDER } from "@/lib/a-level-9708";
import { A_LEVEL_COMPUTER_SCIENCE_9618, COMPUTER_SCIENCE_9618_SUBTOPICS, COMPUTER_SCIENCE_9618_TOPIC_ORDER } from "@/lib/a-level-9618";
import { A_LEVEL_FURTHER_MATHS_9231, FURTHER_MATHS_9231_PAPERS, FURTHER_MATHS_9231_SECTION_ORDER, FURTHER_MATHS_9231_SUBTOPICS } from "@/lib/a-level-9231";
import { CBSE_SUBTOPICS, cbseChapterOrder, isCbseTopicBank } from "@/lib/cbse";
import { IGCSE_0580_TOPICS, IGCSE_0580_SECTIONS } from "@/lib/igcse-0580-syllabus.mjs";
import { PHYSICS_0625_EARLIER, PHYSICS_0625_EARLIER_TOPIC, PHYSICS_0625_PRACTICAL_TOPIC, PHYSICS_0625_REVIEW, PHYSICS_0625_REVIEW_TOPIC, PHYSICS_0625_SECTIONS, PHYSICS_0625_TOPICS, display0625Sections } from "@/lib/igcse-0625-official.mjs";
import { CHEMISTRY_0620_EARLIER, CHEMISTRY_0620_EARLIER_TOPIC, CHEMISTRY_0620_PRACTICAL_TOPIC, CHEMISTRY_0620_REVIEW, CHEMISTRY_0620_REVIEW_TOPIC, CHEMISTRY_0620_SECTIONS, CHEMISTRY_0620_TOPICS, display0620Sections } from "@/lib/igcse-0620-official.mjs";

const BIOLOGY_0610_TOPIC_ORDER = BIOLOGY_0610_TOPICS;
const BIOLOGY_OFFICIAL_TOPIC_ORDER = [...new Set(biologyOfficialTaxonomy.curatedGroups.map((group) => group.parentTopic))];
const BIOLOGY_OFFICIAL_GROUPS: Record<string, readonly string[]> = Object.fromEntries(
  BIOLOGY_OFFICIAL_TOPIC_ORDER.map((topic) => [topic, biologyOfficialTaxonomy.curatedGroups.filter((group) => group.parentTopic === topic).map((group) => group.studentFacingName)]),
);

function isOfficialBiologyBank(bank: string | undefined): boolean {
  return bank === "ib-biology-hl" || bank === "ib-biology-sl";
}

const ECONOMICS_TOPIC_ORDER = economicsTaxonomy.student_topics.map((topic) => topic.label);
const OFFICIAL_0455_GROUPS: Record<string, readonly string[]> = Object.fromEntries(
  ECONOMICS_0455_TOPICS.map((topic, index) => [topic, ECONOMICS_0455_SECTIONS.filter((section) => section.topic === index).map((section) => section.title)]),
);


const AA_TOPIC_ORDER = [...new Set(aaTaxonomy.groups
  .sort((left, right) => left.teachingOrder - right.teachingOrder)
  .map((group) => group.parentTopic))];
const AA_GROUPS: Record<string, readonly string[]> = Object.fromEntries(
  ["SL", "HL"].flatMap((level) => aaTaxonomy.groups
    .filter((group) => group.applicability.includes(level as "SL" | "HL"))
    .map((group) => [group.parentTopic, aaTaxonomy.groups
      .filter((candidate) => candidate.parentTopic === group.parentTopic && candidate.applicability.includes(level as "SL" | "HL"))
      .sort((left, right) => left.teachingOrder - right.teachingOrder)
      .map((candidate) => candidate.studentFacingName)])),
);

function isOfficial0610Bank(bank: string | undefined): bank is "igcse-biology-0610" {
  return bank === "igcse-biology-0610";
}

function isAaBank(bank: string | undefined): boolean {
  return bank === "ib-sl" || bank === "ib-hl";
}

function isCurrentAaQuestion(question: UnifiedQuestion): boolean {
  return isAaBank(question.bankSlug)
    && (Boolean(question.classificationProvenance)
      || (question.bankSlug === "ib-sl" && question.subject.toLocaleLowerCase() === "mathematics: analysis and approaches sl")
      || (question.bankSlug === "ib-hl" && (question.courseEra === "aa-hl"
        // The browser's bank index drops courseEra, so the course name is what survives there.
        || question.subject.toLocaleLowerCase() === "mathematics: analysis and approaches hl")));
}

function hasCurrentAa(questions: UnifiedQuestion[]): boolean {
  return questions.some(isCurrentAaQuestion);
}

function splitAaQuestions(questions: UnifiedQuestion[]): { current: UnifiedQuestion[]; legacy: UnifiedQuestion[] } {
  return {
    current: questions.filter(isCurrentAaQuestion),
    legacy: questions.filter((question) => !isCurrentAaQuestion(question)),
  };
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

/**
 * The 0654 student picker uses the pinned 2025–27 B/C/P heading tree.
 * Original era labels and practical skills stay on the question records for
 * search and legacy links; only verified current sections appear here.
 */
const COORDINATED_TOPIC_ORDER = COORDINATED_0654_TOPICS;
const COORDINATED_GROUPS: Record<string, readonly string[]> = Object.fromEntries(
  COORDINATED_TOPIC_ORDER.map((topic) => [topic, COORDINATED_0654_SECTIONS.filter((section) => section.topic === topic).map((section) => section.studentTitle)]),
);

/**
 * 0478 uses the official 2023–28 topic tree in teaching order. Topic 7 has no official
 * subtopics, so it shows the owner-approved filters built from its learning points;
 * Databases and Boolean logic are single sections named like their topic.
 */
const COMPUTER_SCIENCE_TOPIC_ORDER = computerScienceTaxonomy.topics.map((topic) => topic.label);
const COMPUTER_SCIENCE_GROUPS: Record<string, readonly string[]> = Object.fromEntries(
  computerScienceTaxonomy.topics.map((topic) => [topic.label, topic.sections.map((section) => section.label)]),
);
const COMPUTER_SCIENCE_SECTIONS = computerScienceTaxonomy.topics.flatMap((topic) => topic.sections.map((section) => section.label));

function isComputerScienceBank(bank: string | undefined): boolean {
  return bank === "igcse-computer-science-0478";
}

/**
 * IB Computer Science HL and SL share one tree: the new-guide topics A1 to B4 first, then the earlier-syllabus
 * topics 1 to 7 and options A to D (the guide every 2019-2026 paper was set under). A bank's picker shows only
 * the topics and sections that carry at least one of its questions; each section lists its banks in the data.
 */
function isIbComputerScienceBank(bank: string | undefined): boolean {
  return bank === "ib-computer-science-hl" || bank === "ib-computer-science-sl";
}

function ibComputerScienceTopics(bank: string): { label: string; sections: string[] }[] {
  return ibComputerScienceTaxonomy.topics
    .map((topic) => ({ label: topic.label, sections: topic.sections.filter((section) => section.banks.includes(bank)).map((section) => section.label) }))
    .filter((topic) => topic.sections.length > 0);
}

/**
 * IB Business Management HL and SL share one tree: Units 1 to 5 (2024-guide subtopics), then "Business management toolkit"
 * (one section per tool, a filter only), then "Earlier syllabus". A bank's picker shows only the topics and sections that
 * carry at least one of its questions, so SL hides the HL-only subtopics and tools.
 */
function isIbBusinessManagementBank(bank: string | undefined): boolean {
  return bank === "ib-business-management-hl" || bank === "ib-business-management-sl";
}

function ibBusinessManagementTopics(bank: string): { label: string; sections: string[] }[] {
  return ibBusinessManagementTaxonomy.topics
    .map((topic) => ({ label: topic.label, sections: topic.sections.filter((section) => section.banks.includes(bank)).map((section) => section.label) }))
    .filter((topic) => topic.sections.length > 0);
}

/**
 * IB Psychology HL and SL share one tree: the 2027 guide's topics (approaches, research methodology, contexts, HL extensions),
 * then the five earlier-syllabus topics for 2019-2026 questions with no clean 2027 home. A bank's picker shows only the
 * topics and sections that carry at least one of its questions, so SL hides the HL extensions.
 */
function isIbPsychologyBank(bank: string | undefined): boolean {
  return bank === "ib-psychology-hl" || bank === "ib-psychology-sl";
}

function ibPsychologyTopics(bank: string): { label: string; sections: string[] }[] {
  return ibPsychologyTaxonomy.topics
    .map((topic) => ({ label: topic.label, sections: topic.sections.filter((section) => section.banks.includes(bank)).map((section) => section.label) }))
    .filter((topic) => topic.sections.length > 0);
}

/**
 * IB History HL and SL share one tree in the guide's order: Paper 1 prescribed subjects (case study: bullet group), Paper 2
 * world history topics (prescribed-content group), Paper 3 regions (HL only), then "Earlier syllabus". A bank's picker shows only
 * the topics and sections that carry at least one of its questions, so SL hides Paper 3.
 */
function isIbHistoryBank(bank: string | undefined): boolean {
  return bank === "ib-history-hl" || bank === "ib-history-sl";
}

function ibHistoryTopics(bank: string): { label: string; sections: string[] }[] {
  return ibHistoryTaxonomy.topics
    .map((topic) => ({ label: topic.label, sections: topic.sections.filter((section) => section.banks.includes(bank)).map((section) => section.label) }))
    .filter((topic) => topic.sections.length > 0);
}

/**
 * IB ESS HL and SL share one tree: the current guide's topics (first assessment 2026, with the HL lenses), then the 2017
 * guide's topics for 2019-2025 questions with no clean current home. A bank's picker shows only the topics and sections
 * that carry at least one of its questions, so SL hides the HL lenses.
 */
function isIbEssBank(bank: string | undefined): boolean {
  return bank === "ib-ess-hl" || bank === "ib-ess-sl";
}

function ibEssTopics(bank: string): { label: string; sections: string[] }[] {
  return ibEssTaxonomy.topics
    .map((topic) => ({ label: topic.label, sections: topic.sections.filter((section) => section.banks.includes(bank)).map((section) => section.label) }))
    .filter((topic) => topic.sections.length > 0);
}

function isReleaseBank(bank: string | undefined): bank is "igcse-biology-0610" | "igcse-economics-0455" | "igcse-coordinated-sciences-0654" {
  return bank === "igcse-biology-0610" || bank === "igcse-economics-0455" || bank === "igcse-coordinated-sciences-0654";
}

function isCoordinatedBank(bank: string | undefined): boolean {
  return bank === "igcse-coordinated-sciences-0654";
}

export function getControlledSubtopics(bankSlug: string, topic: string): readonly string[] {
  // CBSE never reaches the legacy fallback (whose default vocabulary is another board's).
  if (isCbseTopicBank(bankSlug)) return CBSE_SUBTOPICS[bankSlug]?.[topic] ?? [];
  if (bankSlug === "igcse") return [...IGCSE_0580_SECTIONS.filter((section) => section.topic === topic).map((section) => section.displayTitle), ...getLegacyControlledSubtopics(bankSlug, topic)];
  if (bankSlug === "igcse-additional") return topic === EARLIER_0606_TOPIC ? EARLIER_0606_SUBTOPICS : [...numbered0606.sections.filter(section => section.topic === topic).map(section => section.displayTitle), ...(OFFICIAL_0606_TOPICS.includes(topic) ? [topic] : [])];
  if (bankSlug === "igcse-physics-0625") return topic === PHYSICS_0625_EARLIER_TOPIC ? [PHYSICS_0625_EARLIER] : topic === PHYSICS_0625_REVIEW_TOPIC ? [PHYSICS_0625_REVIEW] : topic === PHYSICS_0625_PRACTICAL_TOPIC ? [PHYSICS_0625_PRACTICAL_TOPIC] : PHYSICS_0625_SECTIONS.filter((section) => section.topic === topic).map((section) => section.title);
  if (bankSlug === "igcse-chemistry-0620") return topic === CHEMISTRY_0620_EARLIER_TOPIC ? [CHEMISTRY_0620_EARLIER] : topic === CHEMISTRY_0620_REVIEW_TOPIC ? [CHEMISTRY_0620_REVIEW] : topic === CHEMISTRY_0620_PRACTICAL_TOPIC ? [CHEMISTRY_0620_PRACTICAL_TOPIC] : CHEMISTRY_0620_SECTIONS.filter((section) => section.topic === topic).map((section) => section.title);
  if (isAaBank(bankSlug)) return AA_GROUPS[topic] ?? [];
  if (isOfficialBiologyBank(bankSlug)) return BIOLOGY_OFFICIAL_GROUPS[topic] ?? [];
  if (bankSlug === "igcse-biology-0610") {
    return topic === BIOLOGY_0610_EARLIER_TOPIC ? [BIOLOGY_0610_EARLIER] : BIOLOGY_0610_SECTIONS.filter((section) => section.topic === topic).map((section) => section.title);
  }
  if (bankSlug === "igcse-economics-0455") return OFFICIAL_0455_GROUPS[topic] ?? [];
  if (isComputerScienceBank(bankSlug)) return COMPUTER_SCIENCE_GROUPS[topic] ?? [];
  if (isIbComputerScienceBank(bankSlug)) return ibComputerScienceTopics(bankSlug).find((entry) => entry.label === topic)?.sections ?? [];
  if (isIbBusinessManagementBank(bankSlug)) return ibBusinessManagementTopics(bankSlug).find((entry) => entry.label === topic)?.sections ?? [];
  if (isIbPsychologyBank(bankSlug)) return ibPsychologyTopics(bankSlug).find((entry) => entry.label === topic)?.sections ?? [];
  if (isIbHistoryBank(bankSlug)) return ibHistoryTopics(bankSlug).find((entry) => entry.label === topic)?.sections ?? [];
  if (isIbEssBank(bankSlug)) return ibEssTopics(bankSlug).find((entry) => entry.label === topic)?.sections ?? [];
  if (isCoordinatedBank(bankSlug)) return topic === COORDINATED_0654_EARLIER_TOPIC ? [COORDINATED_0654_EARLIER] : COORDINATED_GROUPS[topic] ?? (COORDINATED_TOPIC_ORDER.includes(topic) ? [topic] : []);
  return getLegacyControlledSubtopics(bankSlug, topic);
}

export function getTopicOptions(questions: UnifiedQuestion[]): string[] {
  const bank = questions[0]?.bankSlug;
  if (bank === "igcse") return [...IGCSE_0580_TOPICS];
  if (bank === "igcse-additional") {
    const available = new Set(questions.flatMap((question) => [question.primaryTopic, ...question.secondaryTopics]));
    return [...OFFICIAL_0606_TOPICS, ...(available.has(EARLIER_0606_TOPIC) ? [EARLIER_0606_TOPIC] : [])];
  }
  if (bank === "igcse-physics-0625") return [...PHYSICS_0625_TOPICS, ...(questions.some((question) => [question.primaryTopic, ...question.secondaryTopics].includes(PHYSICS_0625_EARLIER_TOPIC)) ? [PHYSICS_0625_EARLIER_TOPIC] : []), ...(questions.some((question) => question.primaryTopic === PHYSICS_0625_PRACTICAL_TOPIC) ? [PHYSICS_0625_PRACTICAL_TOPIC] : []), ...(questions.some((question) => [question.primaryTopic, ...question.secondaryTopics].includes(PHYSICS_0625_REVIEW_TOPIC)) ? [PHYSICS_0625_REVIEW_TOPIC] : [])];
  if (bank === "igcse-chemistry-0620") return [...CHEMISTRY_0620_TOPICS, ...(questions.some((question) => [question.primaryTopic, ...question.secondaryTopics].includes(CHEMISTRY_0620_EARLIER_TOPIC)) ? [CHEMISTRY_0620_EARLIER_TOPIC] : []), ...(questions.some((question) => question.primaryTopic === CHEMISTRY_0620_PRACTICAL_TOPIC) ? [CHEMISTRY_0620_PRACTICAL_TOPIC] : []), ...(questions.some((question) => [question.primaryTopic, ...question.secondaryTopics].includes(CHEMISTRY_0620_REVIEW_TOPIC)) ? [CHEMISTRY_0620_REVIEW_TOPIC] : [])];
  if (isAaBank(bank) && hasCurrentAa(questions)) {
    const available = new Set(questions.flatMap((question) => [question.primaryTopic, ...question.secondaryTopics]).filter(Boolean));
    return [...AA_TOPIC_ORDER.filter((topic) => available.has(topic)), ...[...available].filter((topic) => !AA_TOPIC_ORDER.includes(topic)).sort()];
  }
  if (isOfficialBiologyBank(bank)) {
    const available = new Set(questions.flatMap((question) => [question.primaryTopic, ...question.secondaryTopics]).filter(Boolean));
    return [...BIOLOGY_OFFICIAL_TOPIC_ORDER.filter((topic) => available.has(topic)), ...[...available].filter((topic) => !BIOLOGY_OFFICIAL_TOPIC_ORDER.includes(topic)).sort()];
  }
  if (isCoordinatedBank(bank)) {
    return [...COORDINATED_TOPIC_ORDER, ...(questions.some((question) => [question.primaryTopic, ...question.secondaryTopics].includes(COORDINATED_0654_EARLIER_TOPIC)) ? [COORDINATED_0654_EARLIER_TOPIC] : []), ...(questions.some((question) => question.primaryTopic === COORDINATED_0654_PRACTICAL_TOPIC) ? [COORDINATED_0654_PRACTICAL_TOPIC] : [])];
  }
  // CBSE: chapters in curriculum order, then any named earlier-syllabus topics (sorted) after them.
  if (isCbseTopicBank(bank)) {
    const order = cbseChapterOrder(bank);
    const available = new Set(questions.flatMap((question) => [question.primaryTopic, ...question.secondaryTopics]).filter(Boolean));
    return [...order.filter((topic) => available.has(topic)), ...[...available].filter((topic) => !order.includes(topic)).sort()];
  }
  if (isComputerScienceBank(bank)) return [...COMPUTER_SCIENCE_TOPIC_ORDER];
  if (isIbComputerScienceBank(bank)) return ibComputerScienceTopics(bank!).map((topic) => topic.label);
  if (isIbBusinessManagementBank(bank)) return ibBusinessManagementTopics(bank!).map((topic) => topic.label);
  if (isIbPsychologyBank(bank)) return ibPsychologyTopics(bank!).map((topic) => topic.label);
  if (isIbHistoryBank(bank)) return ibHistoryTopics(bank!).map((topic) => topic.label);
  if (isIbEssBank(bank)) return ibEssTopics(bank!).map((topic) => topic.label);
  // 9709: syllabus order. The explorer passes only the selected paper's questions, so a paper tab lists that paper's sections.
  // 9702: topics 1-25 in syllabus order, then the named earlier-syllabus topics (2020-2021 papers) at the end.
  if (bank === A_LEVEL_PHYSICS_9702) {
    const available = new Set(questions.flatMap((question) => [question.primaryTopic, ...question.secondaryTopics]).filter(Boolean));
    return [...PHYSICS_9702_TOPIC_ORDER.filter((topic) => available.has(topic)), ...[...available].filter((topic) => !PHYSICS_9702_TOPIC_ORDER.includes(topic)).sort()];
  }
  // 9701: topics 1-37 in syllabus order (AS 1-22, A Level 23-37), then the named earlier-syllabus topics.
  if (bank === A_LEVEL_CHEMISTRY_9701) {
    const available = new Set(questions.flatMap((question) => [question.primaryTopic, ...question.secondaryTopics]).filter(Boolean));
    return [...CHEMISTRY_9701_TOPIC_ORDER.filter((topic) => available.has(topic)), ...[...available].filter((topic) => !CHEMISTRY_9701_TOPIC_ORDER.includes(topic)).sort()];
  }
  // 9700: topics 1-19 in syllabus order (AS 1-11, A Level 12-19), then the named earlier-syllabus topics.
  if (bank === A_LEVEL_BIOLOGY_9700) {
    const available = new Set(questions.flatMap((question) => [question.primaryTopic, ...question.secondaryTopics]).filter(Boolean));
    return [...BIOLOGY_9700_TOPIC_ORDER.filter((topic) => available.has(topic)), ...[...available].filter((topic) => !BIOLOGY_9700_TOPIC_ORDER.includes(topic)).sort()];
  }
  // 9708: topics 1-11 in syllabus order (AS 1-6, A Level 7-11), then the named earlier-syllabus topics.
  if (bank === A_LEVEL_ECONOMICS_9708) {
    const available = new Set(questions.flatMap((question) => [question.primaryTopic, ...question.secondaryTopics]).filter(Boolean));
    return [...ECONOMICS_9708_TOPIC_ORDER.filter((topic) => available.has(topic)), ...[...available].filter((topic) => !ECONOMICS_9708_TOPIC_ORDER.includes(topic)).sort()];
  }
  // 9618: syllabus sections 1-20 in order (AS 1-12, A Level 13-20).
  if (bank === A_LEVEL_COMPUTER_SCIENCE_9618) {
    const available = new Set(questions.flatMap((question) => [question.primaryTopic, ...question.secondaryTopics]).filter(Boolean));
    return [...COMPUTER_SCIENCE_9618_TOPIC_ORDER.filter((topic) => available.has(topic)), ...[...available].filter((topic) => !COMPUTER_SCIENCE_9618_TOPIC_ORDER.includes(topic)).sort()];
  }
  if (bank === A_LEVEL_MATHS_9709) {
    const available = new Set(questions.flatMap((question) => [question.primaryTopic, ...question.secondaryTopics]).filter(Boolean));
    // One paper (a paper tab): that paper's own section order. Several papers: first appearance across Papers 1-6.
    const papers = new Set(questions.map((question) => question.paper));
    const order = papers.size === 1 ? MATHS_9709_PAPERS.find((paper) => papers.has(paper.paper))?.sections ?? MATHS_9709_SECTION_ORDER : MATHS_9709_SECTION_ORDER;
    return [...order.filter((topic) => available.has(topic)), ...[...available].filter((topic) => !order.includes(topic)).sort()];
  }
  // 9231: as 9709. One paper (a paper tab): that paper's own section order. Several papers: first appearance across Papers 1-4.
  if (bank === A_LEVEL_FURTHER_MATHS_9231) {
    const available = new Set(questions.flatMap((question) => [question.primaryTopic, ...question.secondaryTopics]).filter(Boolean));
    const papers = new Set(questions.map((question) => question.paper));
    const order = papers.size === 1 ? FURTHER_MATHS_9231_PAPERS.find((paper) => papers.has(paper.paper))?.sections ?? FURTHER_MATHS_9231_SECTION_ORDER : FURTHER_MATHS_9231_SECTION_ORDER;
    return [...order.filter((topic) => available.has(topic)), ...[...available].filter((topic) => !order.includes(topic)).sort()];
  }
  if (isOfficial0610Bank(bank)) return [...BIOLOGY_0610_TOPIC_ORDER, ...(questions.some((question) => question.primaryTopic === BIOLOGY_0610_EARLIER_TOPIC) ? [BIOLOGY_0610_EARLIER_TOPIC] : [])];
  if (!isReleaseBank(bank)) return getLegacyTopicOptions(questions);
  const available = new Set(questions.flatMap((question) => [question.primaryTopic, ...question.secondaryTopics]));
  const ordered = ECONOMICS_TOPIC_ORDER.filter((topic) => available.has(topic));
  const remaining = [...available].filter((topic) => !ordered.includes(topic)).sort();
  return [...ordered, ...remaining];
}

/**
 * Cambridge A Level banks whose subtopics are syllabus sections under one topic each (topic label -> its sections, in
 * syllabus order). The picker lists every section present in syllabus order, and a selected topic's own sections first.
 */
const A_LEVEL_SECTIONS: Partial<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  [A_LEVEL_PHYSICS_9702]: PHYSICS_9702_SUBTOPICS,
  [A_LEVEL_CHEMISTRY_9701]: CHEMISTRY_9701_SUBTOPICS,
  [A_LEVEL_BIOLOGY_9700]: BIOLOGY_9700_SUBTOPICS,
  [A_LEVEL_ECONOMICS_9708]: ECONOMICS_9708_SUBTOPICS,
  [A_LEVEL_COMPUTER_SCIENCE_9618]: COMPUTER_SCIENCE_9618_SUBTOPICS,
  [A_LEVEL_FURTHER_MATHS_9231]: FURTHER_MATHS_9231_SUBTOPICS,
};

/**
 * Until a CBSE bank's curriculum subtopic order is pinned (CBSE_SUBTOPICS), a chapter's subtopics are the ones its
 * questions carry, in label order: the picker still narrows to the chosen chapter's subtopics.
 */
function cbseSubtopicsByQuestion(questions: UnifiedQuestion[]): Record<string, readonly string[]> {
  const byTopic = new Map<string, Set<string>>();
  for (const question of questions) for (const label of question.subtopics) {
    const set = byTopic.get(question.primaryTopic) ?? new Set<string>();
    byTopic.set(question.primaryTopic, set.add(label));
  }
  return Object.fromEntries([...byTopic].map(([topic, labels]) => [topic, [...labels].sort()]));
}

function aLevelSubtopicGroups(sections: Readonly<Record<string, readonly string[]>>, questions: UnifiedQuestion[], selectedTopics: string[], selectedSubtopics: string[]) {
  const available = new Set(questions.flatMap((question) => question.subtopics));
  const ordered = Object.values(sections).flat();
  const all = [...new Set([...ordered.filter((label) => available.has(label)), ...[...available].filter((label) => !ordered.includes(label)).sort()])];
  const relevant = selectedTopics.length ? [...new Set(selectedTopics.flatMap((topic) => sections[topic] ?? []).filter((label) => available.has(label)))] : all;
  const relevantSet = new Set(relevant);
  return { all, relevant, other: all.filter((label) => !relevantSet.has(label)), selectedOutsideContext: selectedSubtopics.filter((label) => available.has(label) && !relevantSet.has(label)) };
}

type SubtopicGroups = { all: string[]; relevant: string[]; other: string[]; selectedOutsideContext: string[]; earlier?: string[] };

/**
 * The subtopic picker's groups. For a bank with an earlier-syllabus map (src/lib/earlier-syllabus.ts), labels that only
 * appear on papers before its current syllabus move from the topic's list into `earlier`, whichever branch built it.
 */
export function getSubtopicGroups(
  questions: UnifiedQuestion[],
  selectedTopics: string[],
  selectedSubtopics: string[],
): SubtopicGroups {
  const groups = baseSubtopicGroups(questions, selectedTopics, selectedSubtopics);
  const bank = questions[0]?.bankSlug;
  if (groups.earlier || !earlierSyllabusFor(bank)) return groups;
  const earlierOnly = earlierOnlyLabels(bank, questions, groups.relevant);
  if (!earlierOnly.size) return groups;
  return { ...groups, relevant: groups.relevant.filter((label) => !earlierOnly.has(label)), earlier: groups.relevant.filter((label) => earlierOnly.has(label)) };
}

function baseSubtopicGroups(
  questions: UnifiedQuestion[],
  selectedTopics: string[],
  selectedSubtopics: string[],
): SubtopicGroups {
  const bank = questions[0]?.bankSlug;
  const aLevelSections = bank ? A_LEVEL_SECTIONS[bank] : undefined;
  if (aLevelSections) return aLevelSubtopicGroups(aLevelSections, questions, selectedTopics, selectedSubtopics);
  if (isCbseTopicBank(bank)) return aLevelSubtopicGroups(CBSE_SUBTOPICS[bank] ?? cbseSubtopicsByQuestion(questions), questions, selectedTopics, selectedSubtopics);
  if (bank === "igcse") {
    // Keep 0580's picker cleanup outside the sealed shared taxonomy source:
    // archived production audits bind its exact bytes for other banks.
    const available = new Set(questions.flatMap((question) => question.subtopics));
    const controlled = getLegacyTopicOptions(questions).flatMap((topic) => getLegacyControlledSubtopics(bank, topic));
    const official = IGCSE_0580_SECTIONS.map((section) => section.displayTitle);
    const legacy = uniqueSorted([...available, ...controlled]);
    const legacyFine = legacy.filter((label) => !official.includes(label));
    const all = [...official, ...legacy.filter((label) => !official.includes(label))];
    const relevant = selectedTopics.length
      ? [...new Set([...selectedTopics.flatMap((topic) => getControlledSubtopics(bank, topic)), ...questions.filter((question) => [question.primaryTopic, ...question.secondaryTopics].some((topic) => selectedTopics.includes(topic))).flatMap((question) => question.subtopics).filter((label) => legacyFine.includes(label))])]
      : all;
    const relevantSet = new Set(relevant);
    return { all, relevant, other: all.filter((label) => !relevantSet.has(label)), selectedOutsideContext: selectedSubtopics.filter((label) => available.has(label) && !relevantSet.has(label)) };
  }
  if (bank === "igcse-additional") {
    // The 14 official headings are topics, but the 17 original source labels
    // are still useful subtopic filters. Do not hide them while section work is open.
    const official = numbered0606.sections.map(section => section.displayTitle);
    const fine = uniqueSorted(questions.flatMap((question) => question.subtopics)).filter(label => !official.includes(label));
    const all = [...official, ...fine];
    const available = new Set(all);
    const selected = new Set(selectedTopics);
    const currentSelected = new Set(selectedTopics.filter((topic) => topic !== EARLIER_0606_TOPIC));
    const currentLabels = currentSelected.size
      ? questions
        .filter((question) => [question.primaryTopic, ...question.secondaryTopics].some((topic) => currentSelected.has(topic)))
        .flatMap((question) => question.subtopics).filter(label => fine.includes(label))
      : [];
    const earlierLabels = selected.has(EARLIER_0606_TOPIC)
      ? EARLIER_0606_SUBTOPICS.filter((label) => available.has(label))
      : [];
    const relevant = !selected.size ? all : currentSelected.size
      ? [...new Set([...selectedTopics.flatMap(topic => getControlledSubtopics(bank, topic)), ...earlierLabels, ...currentLabels])]
      : [...earlierLabels];
    const relevantSet = new Set(relevant);
    return { all, relevant, other: all.filter((label) => !relevantSet.has(label)), selectedOutsideContext: selectedSubtopics.filter((label) => available.has(label) && !relevantSet.has(label)) };
  }
  if (bank === "igcse-economics-0455") {
    const all = [...ECONOMICS_0455_SECTIONS.map((section) => section.title),
      ...(questions.some((question) => question.subtopics.includes(ECONOMICS_0455_EARLIER)) ? [ECONOMICS_0455_EARLIER] : [])];
    const sourceLabels = new Set(questions.flatMap((question) => [...question.subtopics, ...question.skills]));
    const relevant = selectedTopics.length
      ? [...new Set(selectedTopics.flatMap((topic) => OFFICIAL_0455_GROUPS[topic] ?? []).concat(
        questions.some((question) => question.subtopics.includes(ECONOMICS_0455_EARLIER)
          && selectedTopics.some((topic) => topic === question.primaryTopic || question.secondaryTopics.includes(topic)))
          ? [ECONOMICS_0455_EARLIER] : [],
      ))]
      : all;
    return { all, relevant, other: all.filter((label) => !relevant.includes(label)), selectedOutsideContext: selectedSubtopics.filter((label) => sourceLabels.has(label) && !relevant.includes(label)) };
  }
  if (isComputerScienceBank(bank)) {
    const all = [...COMPUTER_SCIENCE_SECTIONS];
    const available = new Set(all);
    const relevant = selectedTopics.length
      ? [...new Set(selectedTopics.flatMap((topic) => COMPUTER_SCIENCE_GROUPS[topic] ?? []))]
      : all;
    const relevantSet = new Set(relevant);
    return { all, relevant, other: all.filter((label) => !relevantSet.has(label)), selectedOutsideContext: selectedSubtopics.filter((label) => available.has(label) && !relevantSet.has(label)) };
  }
  if (isIbComputerScienceBank(bank) || isIbBusinessManagementBank(bank) || isIbPsychologyBank(bank) || isIbHistoryBank(bank) || isIbEssBank(bank)) {
    const topics = isIbBusinessManagementBank(bank) ? ibBusinessManagementTopics(bank!) : isIbPsychologyBank(bank) ? ibPsychologyTopics(bank!) : isIbHistoryBank(bank) ? ibHistoryTopics(bank!) : isIbEssBank(bank) ? ibEssTopics(bank!) : ibComputerScienceTopics(bank!);
    const all = topics.flatMap((topic) => topic.sections);
    const available = new Set(all);
    const relevant = selectedTopics.length
      ? [...new Set(topics.filter((topic) => selectedTopics.includes(topic.label)).flatMap((topic) => topic.sections))]
      : all;
    const relevantSet = new Set(relevant);
    return { all, relevant, other: all.filter((label) => !relevantSet.has(label)), selectedOutsideContext: selectedSubtopics.filter((label) => available.has(label) && !relevantSet.has(label)) };
  }
  if (isCoordinatedBank(bank)) {
    const all = [...COORDINATED_0654_SECTIONS.map((section) => section.studentTitle), ...(questions.some((question) => question.officialCodeRefs?.includes("earlier:content")) ? [COORDINATED_0654_EARLIER] : [])];
    const available = new Set(all);
    const selected = new Set(selectedTopics);
    const relevant = selectedTopics.length === 1 && selectedTopics[0] === COORDINATED_0654_EARLIER_TOPIC
      ? [COORDINATED_0654_EARLIER]
      : selectedTopics.length
        ? [...new Set([...selectedTopics.flatMap((topic) => COORDINATED_GROUPS[topic] ?? []), ...questions
          .filter((question) => [question.primaryTopic, ...question.secondaryTopics].some((topic) => selected.has(topic)))
          .flatMap((question) => display0654Sections(question.officialCodeRefs ?? []))]
          .filter((label) => available.has(label) && (label !== COORDINATED_0654_EARLIER || selected.has(COORDINATED_0654_EARLIER_TOPIC))))]
        : all;
    const relevantSet = new Set(relevant);
    return { all, relevant, other: all.filter((label) => !relevantSet.has(label)), selectedOutsideContext: selectedSubtopics.filter((label) => available.has(label) && !relevantSet.has(label)) };
  }
  if (bank === "igcse-physics-0625") {
    const all = [...PHYSICS_0625_SECTIONS.map((section) => section.title), ...(questions.some((question) => question.officialCodeRefs?.includes("earlier:content")) ? [PHYSICS_0625_EARLIER] : []), ...(questions.some((question) => question.officialCodeRefs?.includes("unresolved:current")) ? [PHYSICS_0625_REVIEW] : [])];
    const available = new Set(all);
    const selected = new Set(selectedTopics);
    const special = selectedTopics.length === 1 && selected.has(PHYSICS_0625_EARLIER_TOPIC) ? [PHYSICS_0625_EARLIER] : selectedTopics.length === 1 && selected.has(PHYSICS_0625_REVIEW_TOPIC) ? [PHYSICS_0625_REVIEW] : null;
    const relevant = special ?? (selectedTopics.length ? [...new Set([...selectedTopics.flatMap((topic) => getControlledSubtopics(bank, topic)), ...questions.filter((question) => [question.primaryTopic, ...question.secondaryTopics].some((topic) => selected.has(topic))).flatMap((question) => display0625Sections(question.officialCodeRefs ?? []))].filter((label) => available.has(label) && (label !== PHYSICS_0625_EARLIER || selected.has(PHYSICS_0625_EARLIER_TOPIC)) && (label !== PHYSICS_0625_REVIEW || selected.has(PHYSICS_0625_REVIEW_TOPIC))))] : all);
    const relevantSet = new Set(relevant);
    return { all, relevant, other: all.filter((label) => !relevantSet.has(label)), selectedOutsideContext: selectedSubtopics.filter((label) => available.has(label) && !relevantSet.has(label)) };
  }
  if (bank === "igcse-chemistry-0620") {
    const all = [...CHEMISTRY_0620_SECTIONS.map((section) => section.title), ...(questions.some((question) => question.officialCodeRefs?.includes("earlier:content")) ? [CHEMISTRY_0620_EARLIER] : []), ...(questions.some((question) => question.officialCodeRefs?.includes("unresolved:current")) ? [CHEMISTRY_0620_REVIEW] : [])];
    const available = new Set(all);
    const selected = new Set(selectedTopics);
    const special = selectedTopics.length === 1 && selected.has(CHEMISTRY_0620_EARLIER_TOPIC) ? [CHEMISTRY_0620_EARLIER] : selectedTopics.length === 1 && selected.has(CHEMISTRY_0620_REVIEW_TOPIC) ? [CHEMISTRY_0620_REVIEW] : null;
    const relevant = special ?? (selectedTopics.length ? [...new Set([...selectedTopics.flatMap((topic) => getControlledSubtopics(bank, topic)), ...questions.filter((question) => [question.primaryTopic, ...question.secondaryTopics].some((topic) => selected.has(topic))).flatMap((question) => display0620Sections(question.officialCodeRefs ?? []))].filter((label) => available.has(label) && (label !== CHEMISTRY_0620_EARLIER || selected.has(CHEMISTRY_0620_EARLIER_TOPIC)) && (label !== CHEMISTRY_0620_REVIEW || selected.has(CHEMISTRY_0620_REVIEW_TOPIC))))] : all);
    const relevantSet = new Set(relevant);
    return { all, relevant, other: all.filter((label) => !relevantSet.has(label)), selectedOutsideContext: selectedSubtopics.filter((label) => available.has(label) && !relevantSet.has(label)) };
  }
  if (isOfficialBiologyBank(bank)) {
    const all = [...new Set(questions.flatMap((question) => question.subtopics))];
    const available = new Set(all);
    const relevant = selectedTopics.length
      ? [...new Set(selectedTopics.flatMap((topic) => BIOLOGY_OFFICIAL_GROUPS[topic] ?? []).filter((label) => available.has(label)))]
      : all;
    const relevantSet = new Set(relevant);
    return {
      all,
      relevant,
      other: all.filter((subtopic) => !relevantSet.has(subtopic)),
      selectedOutsideContext: selectedSubtopics.filter((subtopic) => available.has(subtopic) && !relevantSet.has(subtopic)),
    };
  }
  if (isOfficial0610Bank(bank)) {
    const all = [...BIOLOGY_0610_SECTIONS.map((section) => section.title), ...(questions.some((question) => display0610Sections(question.officialCodeRefs).includes(BIOLOGY_0610_EARLIER)) ? [BIOLOGY_0610_EARLIER] : [])];
    const available = new Set(all);
    const selected = new Set(selectedTopics.map(canonicalBiology0610Topic));
    const relevant = selectedTopics.length === 1 && selectedTopics[0] === BIOLOGY_0610_EARLIER_TOPIC
      ? [BIOLOGY_0610_EARLIER]
      : selectedTopics.length
      ? [...new Set([...selectedTopics.flatMap((topic) => getControlledSubtopics(bank, topic)), ...questions
        .filter((question) => [question.primaryTopic, ...question.secondaryTopics]
          .some((topic) => selected.has(canonicalBiology0610Topic(topic))))
        .flatMap((question) => display0610Sections(question.officialCodeRefs))]
        .filter((label) => available.has(label) && (label !== BIOLOGY_0610_EARLIER || selectedTopics.includes(BIOLOGY_0610_EARLIER_TOPIC))))]
      : all;
    const relevantSet = new Set(relevant);
    return {
      all,
      relevant,
      other: all.filter((subtopic) => !relevantSet.has(subtopic)),
      selectedOutsideContext: selectedSubtopics.filter((subtopic) => available.has(subtopic) && !relevantSet.has(subtopic)),
    };
  }
  if (isAaBank(bank) && hasCurrentAa(questions)) {
    const { current, legacy } = splitAaQuestions(questions);
    const all = [...new Set(questions.flatMap((question) => question.subtopics))];
    const available = new Set(all);
    const currentRelevant = selectedTopics.length
      ? [...new Set(selectedTopics.flatMap((topic) => AA_GROUPS[topic] ?? []).filter((label) => available.has(label)))]
      : current.flatMap((question) => question.subtopics);
    const legacyRelevant = legacy.length
      ? getLegacySubtopicGroups(legacy, selectedTopics, selectedSubtopics).relevant
      : [];
    // Current-syllabus groups lead; the 2017–2020 labels are listed apart as the earlier syllabus.
    const relevant = [...new Set(currentRelevant.filter((label) => available.has(label)))];
    const relevantSet = new Set(relevant);
    const earlier = [...new Set(legacyRelevant.filter((label) => available.has(label) && !relevantSet.has(label)))];
    const shown = new Set([...relevant, ...earlier]);
    return {
      all,
      relevant,
      earlier,
      other: all.filter((subtopic) => !shown.has(subtopic)),
      selectedOutsideContext: selectedSubtopics.filter((subtopic) => available.has(subtopic) && !shown.has(subtopic)),
    };
  }
  if (!isReleaseBank(bank)) return getLegacySubtopicGroups(questions, selectedTopics, selectedSubtopics);
  const all = uniqueSorted(questions.flatMap((question) => [...question.subtopics, ...question.skills]));
  const available = new Set(all);
  let relevant = all;
  if (selectedTopics.length) {
    const selected = new Set(selectedTopics);
    relevant = uniqueSorted(questions
      .filter((question) => selected.has(question.primaryTopic) || question.secondaryTopics.some((topic) => selected.has(topic)))
      .flatMap((question) => [...question.subtopics, ...question.skills])
      .filter((label) => available.has(label)));
  }
  const relevantSet = new Set(relevant);
  return {
    all,
    relevant,
    other: all.filter((subtopic) => !relevantSet.has(subtopic)),
    selectedOutsideContext: selectedSubtopics.filter((subtopic) => available.has(subtopic) && !relevantSet.has(subtopic)),
  };
}
