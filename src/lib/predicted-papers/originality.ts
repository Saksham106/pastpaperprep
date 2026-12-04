import type { BankRow } from './bank-source';
import type { PredictedQuestion } from './types';

/** Share of a candidate's word 5-grams found in one real question at or above which it counts as a near-copy.
 * Calibrated 2026-12-04 on 274 real 0580 Paper 2 questions (2025+) against every other paper: median 0.17, 90th percentile 0.50.
 * The top scores are Cambridge itself reusing a question across Core and Extended papers, so 0.5 sits above ordinary shared phrasing. */
export const ORIGINALITY_THRESHOLD = 0.5;
/** Short questions ("Write 0.000 407 in standard form.") are mostly boilerplate; below this many 5-grams only the numbers check applies. */
export const MIN_GRAMS = 10;
/** A 5-gram found in this many real questions is standard exam phrasing ("you must show all your working",
 * "are points on the circle"), not evidence of copying; it is left out of both sides. 0580: ~1,200 of ~300k grams. */
export const COMMON_GRAM_ROWS = 10;
const N = 5;

export type OriginalityResult = { score: number; closestId: string; reasons: string[] };

/** Plain words and numbers: LaTeX commands, answer-line dots, printed marks and the leading question number removed. */
function words(text: string): string[] {
  return text
    .replace(/\[\d+\]/g, ' ').replace(/\.{3,}|…+/g, ' ').replace(/^\s*\d+\s+/, ' ')
    .replace(/\\[a-z]+/gi, ' ').replace(/[$^_{}]/g, ' ')
    .toLowerCase().match(/[a-z]+|\d+(?:\.\d+)?/g) ?? [];
}
function grams(tokens: string[]): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i + N <= tokens.length; i++) out.add(tokens.slice(i, i + N).join(' '));
  return out;
}
const numberKey = (tokens: string[]) => tokens.filter(t => /^\d/.test(t)).sort().join(',');

type Indexed = { row: BankRow; grams: Set<string>; numbers: string; count: number };
type Index = { rows: Indexed[]; common: Set<string> };
const cache = new WeakMap<BankRow[], Index>();
function index(rows: BankRow[]): Index {
  let built = cache.get(rows);
  if (!built) {
    const df = new Map<string, number>();
    const indexed = rows.map(row => {
      const t = words(row.text);
      const g = grams(t);
      for (const x of g) df.set(x, (df.get(x) ?? 0) + 1);
      return { row, grams: g, numbers: numberKey(t), count: t.filter(x => /^\d/.test(x)).length };
    });
    built = { rows: indexed, common: new Set([...df].filter(([, n]) => n >= COMMON_GRAM_ROWS).map(([g]) => g)) };
    cache.set(rows, built);
  }
  return built;
}

export function questionText(q: PredictedQuestion): string {
  return [q.stem, ...q.parts.map(p => p.text)].join('\n');
}

/** How close a predicted question is to any real question: containment of its uncommon 5-grams, plus a flag when it reuses a real
 * question's full set of numbers (3 or more) in the same subtopic. */
export function originality(q: PredictedQuestion, rows: BankRow[]): OriginalityResult {
  const tokens = words(questionText(q));
  const { rows: indexed, common } = index(rows);
  const mine = new Set([...grams(tokens)].filter(g => !common.has(g)));
  const myNumbers = numberKey(tokens);
  const myCount = tokens.filter(t => /^\d/.test(t)).length;
  let score = 0;
  let closestId = '';
  const reasons: string[] = [];
  for (const { row, grams: theirs, numbers, count } of indexed) {
    if (mine.size) {
      let shared = 0;
      for (const g of mine) if (theirs.has(g)) shared += 1;
      const s = shared / mine.size;
      if (s > score) { score = s; closestId = row.id; }
    }
    if (myCount >= 3 && count === myCount && numbers === myNumbers && q.subtopics.includes(row.subtopic) && !reasons.includes('same-numbers')) {
      reasons.push('same-numbers');
      if (!closestId) closestId = row.id;
    }
  }
  if (score >= ORIGINALITY_THRESHOLD && mine.size >= MIN_GRAMS) reasons.unshift('near-copy');
  return { score: Math.round(score * 1000) / 1000, closestId, reasons };
}
