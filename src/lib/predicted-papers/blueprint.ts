import type { BankRow } from './bank-source';
import type { PaperSet } from './types';

/** One question position in a predicted paper: how many marks, and which subtopic it tests. */
export type Slot = { position: number; marks: number; topic: string; subtopic: string; templatePaperId: string };

export type SubtopicStat = {
  subtopic: string;
  topic: string;
  /** Share of complete papers that test it at least once. */
  share: number;
  /** Mean marks of a question on it. */
  meanMarks: number;
  /** Most questions on it in any one real paper. */
  maxPerPaper: number;
  /** Typical questions on it per paper that has it (rounded mean, at least 1). */
  typicalPerPaper: number;
};

/** topics: share of complete papers with at least one question on the topic (a subtopic counts under its usual topic). */
export type PaperProfile = { paperIds: string[]; questionCounts: number[]; subtopics: SubtopicStat[]; topics: { topic: string; share: number }[] };

export const CORE_SHARE = 0.8;
/** Series order within a year: Cambridge March/June/November (9709 ids use m/s/w), IB May/November. */
const MONTH: Record<string, number> = { march: 1, m: 1, june: 2, s: 2, may: 2, november: 3, w: 3 };

/** Most recent first: year, then series month, then paper id. */
function recency(id: string): [number, number] {
  const m = /-(\d{4})-([a-z]+)-/.exec(id);
  return m ? [Number(m[1]), MONTH[m[2]] ?? 0] : [0, 0];
}
function byRecency(a: string, b: string): number {
  const [ya, ma] = recency(a); const [yb, mb] = recency(b);
  return yb - ya || mb - ma || a.localeCompare(b);
}

/** Papers of one paper number since minYear whose questions run 1..n and add up to the syllabus total. */
function completePapers(rows: BankRow[], paper: number, minYear: number, maxMarks: number): Map<string, BankRow[]> {
  const byPaper = new Map<string, BankRow[]>();
  for (const row of rows) if (row.paper === paper && row.year >= minYear) byPaper.set(row.paperId, [...(byPaper.get(row.paperId) ?? []), row]);
  const complete = new Map<string, BankRow[]>();
  for (const [id, qs] of byPaper) {
    const sorted = [...qs].sort((x, y) => x.number - y.number);
    const total = sorted.reduce((s, q) => s + q.marks, 0);
    if (total === maxMarks && sorted.every((q, i) => q.number === i + 1)) complete.set(id, sorted);
  }
  return complete;
}

export function profilePapers(rows: BankRow[], paper: number, minYear: number, maxMarks: number): PaperProfile {
  const complete = completePapers(rows, paper, minYear, maxMarks);
  const paperIds = [...complete.keys()].sort(byRecency);
  const stats = new Map<string, { papers: number; marks: number; questions: number; max: number; topics: Map<string, number> }>();
  for (const qs of complete.values()) {
    const perPaper = new Map<string, number>();
    for (const q of qs) {
      perPaper.set(q.subtopic, (perPaper.get(q.subtopic) ?? 0) + 1);
      const s = stats.get(q.subtopic) ?? { papers: 0, marks: 0, questions: 0, max: 0, topics: new Map() };
      s.marks += q.marks; s.questions += 1; s.topics.set(q.topic, (s.topics.get(q.topic) ?? 0) + 1);
      stats.set(q.subtopic, s);
    }
    for (const [sub, n] of perPaper) { const s = stats.get(sub)!; s.papers += 1; s.max = Math.max(s.max, n); }
  }
  const subtopics = [...stats].map(([subtopic, s]) => ({
    subtopic,
    topic: [...s.topics].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0][0],
    share: s.papers / paperIds.length,
    meanMarks: s.marks / s.questions,
    maxPerPaper: s.max,
    typicalPerPaper: Math.max(1, Math.round(s.questions / s.papers)),
  })).sort((x, y) => y.share - x.share || y.meanMarks - x.meanMarks || x.subtopic.localeCompare(y.subtopic));
  const usualTopic = new Map(subtopics.map(s => [s.subtopic, s.topic]));
  const topicPapers = new Map<string, number>();
  for (const qs of complete.values()) for (const topic of new Set(qs.map(q => usualTopic.get(q.subtopic)!))) topicPapers.set(topic, (topicPapers.get(topic) ?? 0) + 1);
  const topics = [...topicPapers].map(([topic, n]) => ({ topic, share: n / paperIds.length })).sort((x, y) => y.share - x.share || x.topic.localeCompare(y.topic));
  return { paperIds, questionCounts: paperIds.map(id => complete.get(id)!.length), subtopics, topics };
}

const SET_INDEX: Record<PaperSet, number> = { A: 0, B: 1, C: 2 };

/** Slots for one set. The template (1st/2nd/3rd most recent complete paper) fixes marks per position and so the exact total;
 * subtopics are placed by frequency, fit to the slot's marks, the template's topic at that position, and novelty against earlier sets. */
export function planSet(rows: BankRow[], profile: PaperProfile, set: PaperSet, priorSets: Slot[][]): Slot[] {
  const templateId = profile.paperIds[SET_INDEX[set]];
  if (!templateId) throw new Error(`Not enough complete papers for set ${set}`);
  const template = rows.filter(r => r.paperId === templateId).sort((x, y) => x.number - y.number);
  const usedBefore = new Set(priorSets.flat().map(s => s.subtopic));
  const uses = new Map<string, number>();
  const assigned = new Map<number, SubtopicStat>();

  const score = (stat: SubtopicStat, position: number) => {
    const slot = template[position - 1];
    const fit = Math.exp(-Math.abs(Math.log(slot.marks / stat.meanMarks)));
    const topicBonus = stat.topic === slot.topic ? 1.5 : 1;
    const novelty = usedBefore.has(stat.subtopic) && stat.share < CORE_SHARE ? 0.6 : 1;
    return stat.share * fit * topicBonus * novelty;
  };
  const best = <T>(items: T[], value: (item: T) => number): T | undefined =>
    items.reduce<{ item?: T; v: number }>((acc, item) => { const v = value(item); return v > acc.v ? { item, v } : acc; }, { v: -Infinity }).item;
  const place = (stat: SubtopicStat, position: number) => { assigned.set(position, stat); uses.set(stat.subtopic, (uses.get(stat.subtopic) ?? 0) + 1); };

  // Core subtopics first, each into the open slot where it scores best.
  for (const stat of profile.subtopics.filter(s => s.share >= CORE_SHARE)) {
    const open = template.map(q => q.number).filter(p => !assigned.has(p));
    const position = best(open, p => score(stat, p));
    if (position !== undefined) place(stat, position);
  }
  // Then the rest, largest slots first; a subtopic repeats only up to its typical count per paper (never past the real maximum).
  const order = template.map(q => q.number).filter(p => !assigned.has(p)).sort((x, y) => template[y - 1].marks - template[x - 1].marks || x - y);
  for (const position of order) {
    const fresh = profile.subtopics.filter(s => (uses.get(s.subtopic) ?? 0) < s.typicalPerPaper);
    const fallback = profile.subtopics.filter(s => (uses.get(s.subtopic) ?? 0) < s.maxPerPaper);
    const stat = best(fresh.length ? fresh : fallback, s => score(s, position));
    if (!stat) throw new Error(`No subtopic left for position ${position}`);
    place(stat, position);
  }
  // Repair: a topic real papers almost always set (e.g. probability, spread over subtopics that are each rarer) replaces the
  // weakest non-core slot of a topic the plan has more than once. Plans that already cover every such topic are unchanged.
  for (const { topic } of profile.topics.filter(t => t.share >= CORE_SHARE)) {
    if ([...assigned.values()].some(stat => stat.topic === topic)) continue;
    const topicCount = (t: string) => [...assigned.values()].filter(stat => stat.topic === t).length;
    const swappable = [...assigned].filter(([, stat]) => stat.share < CORE_SHARE && topicCount(stat.topic) > 1).map(([position]) => position);
    const pairs = profile.subtopics.filter(stat => stat.topic === topic).flatMap(stat => swappable.map(position => ({ stat, position })));
    const pick = best(pairs, ({ stat, position }) => score(stat, position) / score(assigned.get(position)!, position));
    if (pick) { const old = assigned.get(pick.position)!; uses.set(old.subtopic, uses.get(old.subtopic)! - 1); place(pick.stat, pick.position); }
  }
  return template.map(q => {
    const stat = assigned.get(q.number)!;
    return { position: q.number, marks: q.marks, topic: stat.topic, subtopic: stat.subtopic, templatePaperId: templateId };
  });
}
