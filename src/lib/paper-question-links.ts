import { paperHref } from './past-paper-catalog';
import { GENERIC_STATUS_TOPIC, isMainTopicInList, topicPracticeHref } from './paper-marking-report';
import type { WholePaperDetail, WholePaperSummary } from './whole-paper-types';

/** Links between bank questions and the full papers they came from.
 * A bank question id is its paper's key plus "-q<number>"; full-paper ids use the same key with a
 * subject prefix and language suffix, so both sides resolve to one key without a mapping table. */
export type PaperQuestion = { id: string; number: number; marks: number | null; topics: readonly string[]; page?: number };

export const questionPaperKey = (questionId: string) => questionId.replace(/-q\d+[a-z]*$/i, '');

/** Banks whose question ids order the parts differently: <prefix>-<year>-<session>-<level>-<paper>-<tz>. */
const REORDERED_PREFIX: Record<string, string> = { 'ib-computer-science': 'ib-cs', 'ib-business-management': 'ibbm' };

export function archivePaperKey(bankSlug: string, paperId: string): string {
  const key = paperId.replace(/-english$/, '').replace(/^(biology|chemistry|physics|economics|computer-science|business-management)-/, '');
  const prefix = REORDERED_PREFIX[bankSlug.replace(/-(hl|sl)$/, '')];
  if (!prefix) return key;
  const match = /^(\d{4})-([a-z]+)-(tz\d)-(hl|sl|hlsl)-(p\d)$/.exec(key);
  return match ? `${prefix}-${match[1]}-${match[2]}-${match[4]}-${match[5]}-${match[3]}` : key;
}

/** Paper key -> full-paper page, for the "Full paper" link on question cards. */
export function fullPaperHrefs(papers: readonly WholePaperSummary[]): Record<string, string> {
  return Object.fromEntries(papers.map(p => [archivePaperKey(p.bankSlug, p.id), paperHref(p)]));
}

export function fullPaperQuestionHref(hrefs: Readonly<Record<string, string>> | undefined, questionId: string, number: number): string | undefined {
  const href = hrefs?.[questionPaperKey(questionId)];
  return href ? `${href}#q${number}` : undefined;
}

/** Question number -> page in the question paper, for jumping straight to a question. */
export function questionPages(questions: readonly PaperQuestion[]): Record<number, number> {
  return Object.fromEntries(questions.filter(q => q.page).map(q => [q.number, q.page!]));
}

/** The archive's own question list (papers that passed the self-marking checks). */
export function archiveQuestions(detail: Pick<WholePaperDetail, 'questions'>): PaperQuestion[] {
  return detail.questions.map(q => ({ id: q.id, number: q.number, marks: q.maxMarks, topics: q.topics, ...(q.questionPage ? { page: q.questionPage } : {}) }));
}

export type PaperTopic = { topic: string; numbers: number[] };
/** Each topic in the paper with the questions that test it, most-tested first (ties keep paper order). */
export function paperTopicSummary(questions: readonly PaperQuestion[]): PaperTopic[] {
  const byTopic = new Map<string, number[]>();
  for (const q of [...questions].sort((a, b) => a.number - b.number)) for (const topic of q.topics) {
    const numbers = byTopic.get(topic) ?? [];
    if (!numbers.includes(q.number)) numbers.push(q.number);
    byTopic.set(topic, numbers);
  }
  return [...byTopic].map(([topic, numbers]) => ({ topic, numbers })).sort((a, b) => b.numbers.length - a.numbers.length);
}

/** The explorer route for a paper's own tier: Core and Extended papers name theirs; Shared, IB and the rest name none. */
export function paperTierRoute(route: WholePaperSummary['route']): 'core' | 'extended' | undefined {
  return route === 'Core' ? 'core' : route === 'Extended' ? 'extended' : undefined;
}

/** Practice link for a topic of this paper. Keeps the paper's tier, and lists secondary-topic matches when any question
 * the paper cites for the topic is filed under it only as a secondary (the default depth would drop that question).
 * `freeListing`: only the self-marking report passes it. It says whether the free-preview link lists anything (by the
 * explorer's own parsing and filter); when it doesn't, the link opens the full list (free=0), which unlocks nothing.
 * Without it the link names no free choice. */
export function paperTopicHref(bankSlug: string, topic: string, questions: readonly PaperQuestion[], options: { route?: WholePaperSummary['route']; freeListing?: (href: string) => boolean | undefined } = {}): string {
  const cited = questions.filter(q => q.topics.includes(topic));
  const partial = !GENERIC_STATUS_TOPIC.test(topic) && cited.some(q => !isMainTopicInList(q.topics, topic));
  const route = paperTierRoute(options.route ?? null);
  if (!options.freeListing) return topicPracticeHref(topic, bankSlug, { route, partial, free: null });
  const freeHref = topicPracticeHref(topic, bankSlug, { route, partial, free: true });
  return options.freeListing(freeHref) === false ? topicPracticeHref(topic, bankSlug, { route, partial, free: false }) : freeHref;
}
