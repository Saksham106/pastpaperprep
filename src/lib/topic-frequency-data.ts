import 'server-only';
import type { BankSlug } from './catalog';
import { paperSlug, sessionRank } from './past-paper-catalog';
import { completeInventory } from './past-paper-insights';
import { paperQuestions } from './past-paper-pages';
import { loadBankQuestions } from './question-loader';
import { publicMetadataToQuestion, toPublicQuestionMetadata } from './question-index';
import type { UnifiedQuestion } from './questions';
import { deriveCourseRoute, routeLabel } from './course-route';
import { STATUS_TOPIC } from './question-filter';
import { FREQUENCY_WINDOW, MIN_FREQUENCY_PAPERS, frequencyBand, measureFrequency, paperNumber, type FrequencyBand, type FrequencyLabel, type PaperBand, type TopicFrequencyData } from './topic-frequency';
import { findWholePaperBySlug, getWholePaperSummaries } from './whole-paper-archive';
import type { WholePaperSummary } from './whole-paper-types';

/** Cambridge sessions read as their exam month; IB sessions are already months. */
const SESSION_MONTH: Record<string, string> = { 'May/June': 'June', 'February/March': 'March', 'October/November': 'November' };
const sitting = (p: WholePaperSummary) => `${SESSION_MONTH[p.session] ?? p.session} ${p.year}`;

const newestFirst = (a: WholePaperSummary, b: WholePaperSummary) =>
  b.year - a.year || sessionRank(b.session) - sessionRank(a.session) || b.variant.localeCompare(a.variant, undefined, { numeric: true });

/**
 * The year the current course was first examined, for banks whose archive also holds an earlier course with a different
 * paper layout or content (IB Diploma guides, Cambridge syllabus changes). Earlier papers say nothing about today's.
 */
const COURSE_FIRST_EXAMINED: Partial<Record<BankSlug, number>> = {
  'ib-hl': 2021, 'ib-sl': 2021,
  'ib-chemistry-hl': 2025, 'ib-chemistry-sl': 2025, 'ib-physics-hl': 2025, 'ib-physics-sl': 2025, 'ib-biology-hl': 2025, 'ib-biology-sl': 2025,
  'ib-economics-hl': 2022, 'ib-economics-sl': 2022,
  'ib-business-management-hl': 2024, 'ib-business-management-sl': 2024,
  'igcse-coordinated-sciences-0654': 2025,
  'igcse-computer-science-0478': 2023,
  'a-level-physics-9702': 2022, 'a-level-chemistry-9701': 2022, 'a-level-biology-9700': 2022, 'a-level-economics-9708': 2023,
};
/** Whole papers: "2", or IB's "1a" and "1b" (each its own paper since 2025). */
const WHOLE_PAPER = /^\d+[a-z]?$/;

/**
 * Per paper, the question ids of the latest complete papers of the current course (at most 12): the archive's question
 * list is the whole paper (completeInventory) and every question is in the bank, so a topic's count is never short.
 * Papers with fewer than 4 such papers, or whose latest is older than the bank's previous year (a paper the syllabus
 * has since replaced, such as IB Chemistry's old Paper 1), are left out.
 */
export function buildTopicFrequencyData(slug: BankSlug, bankIds: ReadonlySet<string>): TopicFrequencyData {
  const firstYear = COURSE_FIRST_EXAMINED[slug] ?? 0;
  const summaries = getWholePaperSummaries(slug).filter((p) => WHOLE_PAPER.test(p.paper) && p.year >= firstYear);
  if (!summaries.length) return { papers: [] };
  const latestYear = Math.max(...summaries.map((p) => p.year));
  const numbers = [...new Set(summaries.map((p) => p.paper))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const papers = numbers.flatMap((paper) => {
    const taken: { summary: WholePaperSummary; ids: string[] }[] = [];
    for (const summary of summaries.filter((p) => p.paper === paper).sort(newestFirst)) {
      if (taken.length >= FREQUENCY_WINDOW) break;
      const detail = findWholePaperBySlug(slug, paperSlug(summary));
      const questions = detail ? paperQuestions(slug, detail) : [];
      if (completeInventory(summary, questions) && questions.every((q) => bankIds.has(q.id))) taken.push({ summary, ids: questions.map((q) => q.id) });
    }
    if (taken.length < MIN_FREQUENCY_PAPERS || taken[0].summary.year < latestYear - 1) return [];
    return [{ paper, from: sitting(taken.at(-1)!.summary), to: sitting(taken[0].summary), sittings: taken.map((t) => t.ids) }];
  });
  return { papers };
}

const CACHE = new Map<BankSlug, Promise<{ data: TopicFrequencyData; questions: UnifiedQuestion[] }>>();
/** Pages build bank by bank; keeping the last two converted banks avoids rework without holding every bank twice. */
const CACHE_BANKS = 2;

/** The bank's frequency data with its filterable questions (build-time pages and the static route). */
export function loadTopicFrequency(slug: BankSlug): Promise<{ data: TopicFrequencyData; questions: UnifiedQuestion[] }> {
  const cached = CACHE.get(slug);
  if (cached) return cached;
  const loading = loadBankQuestions(slug).then((all) => {
    const questions = all.map((question) => publicMetadataToQuestion(toPublicQuestionMetadata(question), slug));
    return { data: buildTopicFrequencyData(slug, new Set(questions.map((q) => q.id))), questions };
  });
  CACHE.set(slug, loading);
  for (const key of [...CACHE.keys()].slice(0, Math.max(0, CACHE.size - CACHE_BANKS))) CACHE.delete(key);
  return loading;
}

/** "the last 12 papers of each, November 2024 to June 2026", or "…, up to June 2026" when start dates differ. */
function windowWords(data: TopicFrequencyData): string {
  const counts = new Set(data.papers.map((p) => p.sittings.length));
  const froms = new Set(data.papers.map((p) => p.from));
  const tos = new Set(data.papers.map((p) => p.to));
  const papers = counts.size === 1 ? `the last ${data.papers[0].sittings.length} papers of each` : 'the latest complete papers of each';
  if (tos.size !== 1) return papers;
  return froms.size === 1 ? `${papers}, ${data.papers[0].from} to ${data.papers[0].to}` : `${papers}, up to ${data.papers[0].to}`;
}

function bands(slug: BankSlug, data: TopicFrequencyData, questions: readonly UnifiedQuestion[], label: FrequencyLabel): PaperBand[] {
  return measureFrequency(data, questions, label).filter((row) => row.total >= MIN_FREQUENCY_PAPERS).map((row) => ({
    paper: row.paper,
    route: routeLabel(slug, deriveCourseRoute(slug, Number(paperNumber(row.paper)))),
    band: frequencyBand(row.appeared, row.total),
    appeared: row.appeared,
    total: row.total,
    marks: row.marks,
  }));
}

/**
 * A public topic page's "How often it comes up": each paper number in words, plus one exact sentence for Quick facts
 * (the paper it is most common on). Null when the bank has no paper with enough complete papers.
 */
export async function topicPageFrequency(slug: BankSlug, topic: string, bankName: string): Promise<{ rows: PaperBand[]; window: string; fact: string | null } | null> {
  const { data, questions } = await loadTopicFrequency(slug).catch(() => ({ data: { papers: [] }, questions: [] as UnifiedQuestion[] }));
  const rows = bands(slug, data, questions, { topic });
  if (!rows.length) return null;
  const best = [...rows].sort((a, b) => b.appeared / b.total - a.appeared / a.total || (b.marks ?? 0) - (a.marks ?? 0))[0];
  const source = data.papers.find((p) => p.paper === best.paper)!;
  const fact = best.appeared > 0
    ? `In the last ${best.total} ${bankName} Paper ${best.paper.toUpperCase()} papers (${source.from} to ${source.to}), ${topic} came up in ${best.appeared === best.total ? `all ${best.total}` : best.appeared}${best.marks ? `, usually for about ${best.marks} ${best.marks === 1 ? 'mark' : 'marks'}` : ''}.`
    : null;
  return { rows, window: `From ${windowWords(data)}.`, fact };
}

/** A syllabus page's topic × paper table, in words. Null when the bank has no paper with enough complete papers. */
export async function syllabusFrequency(slug: BankSlug, topics: readonly string[]): Promise<{ papers: Pick<PaperBand, 'paper' | 'route'>[]; rows: { topic: string; bands: (FrequencyBand | null)[] }[]; window: string } | null> {
  const { data, questions } = await loadTopicFrequency(slug).catch(() => ({ data: { papers: [] }, questions: [] as UnifiedQuestion[] }));
  const papers = data.papers.filter((p) => p.sittings.length >= MIN_FREQUENCY_PAPERS).map((p) => ({ paper: p.paper, route: routeLabel(slug, deriveCourseRoute(slug, Number(paperNumber(p.paper)))) }));
  if (!papers.length) return null;
  const rows = topics.filter((topic) => !STATUS_TOPIC.test(topic)).map((topic) => {
    const measured = bands(slug, data, questions, { topic });
    return { topic, bands: papers.map((p) => measured.find((row) => row.paper === p.paper)?.band ?? null) };
  });
  return { papers, rows, window: `In ${windowWords(data).replace(' of each', ' of each paper')}.` };
}
