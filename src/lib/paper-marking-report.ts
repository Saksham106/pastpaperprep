import { parseExplorerState, serializeExplorerState } from './explorer-state';
import type { KeyErratum } from './mcq-key-errata';

/** Review heuristic, not topic accuracy: net lost-question evidence first,
 * repeated losses second, mean normalized whole-question loss third.
 * Exact ties retain first topic appearance in manifest order. Never allocate
 * question lost-mark totals to topic labels. Full marks are counter-evidence. */
export const TOPIC_REVIEW_POLICY = 'net-loss-evidence/repeated-loss/mean-question-loss-v1';

/** Archive status buckets that group questions by syllabus status, not by content: never a topic to revise.
 * Exact labels only; a named chapter that ends "(earlier syllabus)" is a real topic and stays. */
export const GENERIC_STATUS_TOPIC = /^(?:earlier syllabus(?: topics| content)?|questions needing section review|section not yet verified|current syllabus section not yet mapped)$/i;

/** Whether the explorer's default "main topic only" depth lists a question under this topic. Mirrors isMainTopic
 * (question-filter.ts) for an archive list, which is the primary topic first and then the secondaries: an older-syllabus
 * row filed under a status label also counts under its first real secondary. */
export function isMainTopicInList(topics: readonly string[], topic: string): boolean {
  const main = [topics[0]];
  if (topics[0] !== undefined && STATUS_LABEL.test(topics[0])) {
    const own = topics.slice(1).find(t => !STATUS_LABEL.test(t));
    if (own) main.push(own);
  }
  return main.includes(topic);
}
const STATUS_LABEL = /earlier syllabus|needing section review/i;

export type PracticeLinkOptions = { route?: string; partial?: boolean; free?: boolean | null };

/** `route`: the paper's own tier ("core" / "extended"), so a Core paper never opens on the Extended default.
 * `partial`: list secondary-topic matches too, for a topic the paper cites only as a secondary.
 * `free`: true opens the free preview (default); false writes free=0, the full list, for a topic with no free question
 * at that tier and depth (guests otherwise default to free-only and would see nothing); null names neither. */
export function topicPracticeHref(topic: string, bankSlug = 'igcse-chemistry-0620', options: PracticeLinkOptions = {}): string {
  const { route, partial = false, free = true } = options;
  // Without a paper tier the link names none, so the student's saved tier applies.
  const bank = route ? bankSlug : undefined;
  const state = parseExplorerState({ topic, ...(route ? { route } : {}), ...(partial ? { partial: '1' } : {}), ...(free ? { free: '1' } : {}) }, { bank });
  return `/banks/${encodeURIComponent(bankSlug)}?${serializeExplorerState(state, { bank, persistFreeChoice: free === false })}`;
}

function compareReview(a: TopicReview, b: TopicReview): number {
  const net = (t: TopicReview) => t.lostEvidence.length - t.fullMarkEvidence.length;
  const meanLoss = (t: TopicReview) => t.lostEvidence.reduce((sum, q) => sum + (q.maxMarks - q.earned) / q.maxMarks, 0) / t.lostEvidence.length;
  return net(b) - net(a) || b.lostEvidence.length - a.lostEvidence.length || meanLoss(b) - meanLoss(a);
}

/**
 * `erratum`: a reviewed correction to the official key for this question (src/lib/mcq-key-errata.ts), shown only while marking.
 * `keyNote`: the official key is disputed (CBSE, owner 2026-11-27), so the question is shown with this note and never
 * self-marked: it takes no marks and leaves the score, which is out of the remaining marks.
 */
export type MarkingManifest = { maxMarks: number; /** Practice link per topic, built on the server from the bank's data (route, depth and free set). */ topicHrefs?: Readonly<Record<string, string>>; questions: readonly { id: string; number: number; maxMarks: number; topics: readonly string[]; erratum?: KeyErratum; keyNote?: string }[] };
export type QuestionMarks = Record<string, number | null>;
export type QuestionEvidence = { questionId: string; number: number; earned: number; maxMarks: number };
export type TopicReview = { topic: string; lostEvidence: QuestionEvidence[]; fullMarkEvidence: QuestionEvidence[]; exposureCount: number };

export function createPaperMarkingReport(paper: MarkingManifest, marks: QuestionMarks) {
  const ids = new Set<string>();
  let maximum = 0;
  if (!Number.isSafeInteger(paper.maxMarks) || paper.maxMarks <= 0) throw new Error('Invalid paper maximum');
  for (const question of paper.questions) {
    if (ids.has(question.id)) throw new Error('Duplicate question ID');
    ids.add(question.id);
    if (!Number.isSafeInteger(question.maxMarks) || question.maxMarks <= 0) throw new Error('Invalid question maximum');
    maximum += question.maxMarks;
  }
  if (maximum !== paper.maxMarks) throw new Error('Question maxima do not match paper maximum');
  for (const [id, earned] of Object.entries(marks)) {
    if (!ids.has(id)) throw new Error('Unknown question ID');
    const question = paper.questions.find(q => q.id === id)!;
    if (question.keyNote && earned !== null) throw new Error('Question is not self-marked');
    if (earned !== null && (!Number.isSafeInteger(earned) || earned < 0 || earned > question.maxMarks)) throw new Error('Invalid question marks');
  }
  let markedTotal = 0, markedMaximum = 0, unmarkedCount = 0;
  const topics = new Map<string, TopicReview>();
  let scoredMaximum = 0;
  for (const question of paper.questions) {
    if (question.keyNote) continue;
    scoredMaximum += question.maxMarks;
    const earned = marks[question.id];
    if (earned == null) { unmarkedCount++; continue; }
    markedTotal += earned;
    markedMaximum += question.maxMarks;
    const evidence = { questionId: question.id, number: question.number, earned, maxMarks: question.maxMarks };
    for (const topic of new Set(question.topics)) {
      if (GENERIC_STATUS_TOPIC.test(topic)) continue;
      const bucket = topics.get(topic) ?? { topic, lostEvidence: [], fullMarkEvidence: [], exposureCount: 0 };
      bucket.exposureCount++;
      (earned < question.maxMarks ? bucket.lostEvidence : bucket.fullMarkEvidence).push(evidence);
      topics.set(topic, bucket);
    }
  }
  const complete = unmarkedCount === 0;
  return { markedTotal, markedMaximum, unmarkedCount, complete, scoredMaximum, overallScore: complete ? { earned: markedTotal, maxMarks: scoredMaximum } : null, priorities: [...topics.values()].filter(t => t.lostEvidence.length).sort(compareReview), successfulTopics: [...topics.values()].filter(t => t.fullMarkEvidence.length) };
}

export type NotesLink = { href: string; label: string };

/** The top-priority topic that has a notes page, so the lesson sits beside the practice recommendation. Null when none does. */
export function topicLessonRecommendation(priorities: readonly TopicReview[], links: Record<string, NotesLink> | undefined): (NotesLink & { topic: string }) | null {
  if (!links) return null;
  for (const { topic } of priorities) if (links[topic]) return { topic, ...links[topic] };
  return null;
}
