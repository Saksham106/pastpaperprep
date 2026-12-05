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

/** Marks a topic gets per complete paper: mean and range (0 for a paper without it). */
export type TopicMarks = { topic: string; mean: number; min: number; max: number };

/** topics: share of complete papers with at least one question on the topic; topicMarks: its marks per paper
 * (a subtopic counts under its usual topic in both). */
export type PaperProfile = { paperIds: string[]; questionCounts: number[]; subtopics: SubtopicStat[]; topics: { topic: string; share: number }[]; topicMarks: TopicMarks[] };

export const CORE_SHARE = 0.8;
/** Topics set in at least this share of papers are spread across sets in proportion (see planSet). */
export const SPREAD_SHARE = 0.5;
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
  const perPaper = [...complete.values()].map(qs => {
    const marks = new Map<string, number>();
    for (const q of qs) { const topic = usualTopic.get(q.subtopic)!; marks.set(topic, (marks.get(topic) ?? 0) + q.marks); }
    return marks;
  });
  const topicMarks = topics.map(({ topic }) => {
    const values = perPaper.map(m => m.get(topic) ?? 0);
    return { topic, mean: Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10, min: Math.min(...values), max: Math.max(...values) };
  }).sort((x, y) => y.mean - x.mean || x.topic.localeCompare(y.topic));
  return { paperIds, questionCounts: paperIds.map(id => complete.get(id)!.length), subtopics, topics, topicMarks };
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
  // weakest non-core slot of a topic the plan has more than once. So does a topic set in half or more of real papers when
  // too few earlier sets have it: across sets it should appear in about its share of them (60% → set A, then 2 of 3 sets).
  // Plans that already cover every such topic are unchanged.
  const setsWith = (topic: string) => priorSets.filter(slots => slots.some(s => s.topic === topic)).length;
  const required = profile.topics.filter(t => t.share >= CORE_SHARE
    || (t.share >= SPREAD_SHARE && setsWith(t.topic) < Math.round(t.share * (priorSets.length + 1)))).map(t => t.topic);
  for (const topic of required) {
    if ([...assigned.values()].some(stat => stat.topic === topic)) continue;
    const topicCount = (t: string) => [...assigned.values()].filter(stat => stat.topic === t).length;
    // A non-core slot, or a repeat of a core subtopic (9709 has one subtopic per topic, all core), whose topic keeps another slot.
    const swappable = [...assigned].filter(([, stat]) => (stat.share < CORE_SHARE || uses.get(stat.subtopic)! > 1) && topicCount(stat.topic) > 1).map(([position]) => position);
    const pairs = profile.subtopics.filter(stat => stat.topic === topic).flatMap(stat => swappable.map(position => ({ stat, position })));
    const pick = best(pairs, ({ stat, position }) => score(stat, position) / score(assigned.get(position)!, position));
    if (pick) { const old = assigned.get(pick.position)!; uses.set(old.subtopic, uses.get(old.subtopic)! - 1); place(pick.stat, pick.position); }
  }
  // Balance: a topic's planned marks should sit inside the range real papers give it. Swap one non-core slot at a time to a
  // subtopic of an under-weighted topic while that cuts the marks outside those ranges, then (equally in range) while it
  // brings topics at least 4 marks nearer their means. Only subtopics within 2.5x of the slot's marks are used, a core
  // topic never loses its last slot, and the use caps above still hold.
  const target = new Map(profile.topicMarks.map(t => [t.topic, t]));
  const deviation = (plan: Map<number, SubtopicStat>) => {
    const marks = new Map<string, number>();
    for (const [position, stat] of plan) marks.set(stat.topic, (marks.get(stat.topic) ?? 0) + template[position - 1].marks);
    let outside = 0; let fromMean = 0;
    for (const topic of new Set([...marks.keys(), ...target.keys()])) {
      const m = marks.get(topic) ?? 0; const t = target.get(topic) ?? { mean: 0, min: 0, max: 0 };
      outside += Math.max(0, m - t.max, t.min - m); fromMean += Math.abs(m - t.mean);
    }
    return { outside, fromMean };
  };
  // Core and spread-required topics keep their last slot.
  const coreTopics = new Set(required);
  for (let round = 0; round < template.length; round += 1) {
    const now = deviation(assigned);
    let pick: { position: number; stat: SubtopicStat; outside: number; fromMean: number; score: number } | undefined;
    for (const [position, old] of assigned) {
      if (old.share >= CORE_SHARE) continue;
      if (coreTopics.has(old.topic) && [...assigned.values()].filter(x => x.topic === old.topic).length === 1) continue;
      const marks = template[position - 1].marks;
      for (const stat of profile.subtopics) {
        if (stat.topic === old.topic || (uses.get(stat.subtopic) ?? 0) >= stat.maxPerPaper) continue;
        if (Math.abs(Math.log(marks / stat.meanMarks)) > Math.log(2.5)) continue;
        const next = new Map(assigned); next.set(position, stat);
        const d = deviation(next);
        const better = d.outside < now.outside || (d.outside === now.outside && d.fromMean <= now.fromMean - 4);
        if (!better) continue;
        const candidate = { position, stat, ...d, score: score(stat, position) / score(old, position) };
        if (!pick || candidate.outside < pick.outside || (candidate.outside === pick.outside && (candidate.fromMean < pick.fromMean || (candidate.fromMean === pick.fromMean && candidate.score > pick.score)))) pick = candidate;
      }
    }
    if (!pick) break;
    const old = assigned.get(pick.position)!;
    uses.set(old.subtopic, uses.get(old.subtopic)! - 1);
    place(pick.stat, pick.position);
  }
  return template.map(q => {
    const stat = assigned.get(q.number)!;
    return { position: q.number, marks: q.marks, topic: stat.topic, subtopic: stat.subtopic, templatePaperId: templateId };
  });
}
