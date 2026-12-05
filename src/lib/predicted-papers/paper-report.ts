import type { BankRow } from './bank-source';

/** How a paper is written, read from the tagged bank: structure, difficulty curve, command words, visuals and topic timing.
 * Shown to the owner before a paper is generated; the planner itself uses profilePapers/planSet. */

/** Printed marks per answer space ("[3]") — one per part a student answers. */
export const partCount = (text: string) => Math.max(1, (text.match(/\[\d+\]/g) ?? []).length);

/** Cambridge/IB command words, matched at the start of a sentence or after a part label. */
export const COMMAND_WORDS = ['Calculate', 'Find', 'Work out', 'Write down', 'Show that', 'Solve', 'Simplify', 'Factorise', 'Expand', 'Draw', 'Sketch', 'Complete', 'Describe', 'Explain', 'Estimate', 'Write', 'Use', 'Measure', 'Construct', 'Plot', 'Prove', 'Express', 'Rearrange', 'Shade', 'Give', 'Determine', 'Differentiate', 'Integrate', 'State'] as const;
const COMMAND_RE = new RegExp(`(?:^|[.?:]\\s+|\\(\\w{1,4}\\)\\s*|\\]\\s*)(${COMMAND_WORDS.map(w => w.replace(' ', '\\s+')).join('|')})\\b`, 'g');
export function commandWords(text: string): string[] {
  return [...text.matchAll(COMMAND_RE)].map(m => COMMAND_WORDS.find(w => w.toLowerCase() === m[1].replace(/\s+/g, ' ').toLowerCase())!).filter(Boolean);
}

/** A question with a printed diagram, grid, graph, chart or table (from its wording; the crops themselves are images). */
export const VISUAL = /NOT TO SCALE|the diagram|on the grid|the graph|grid below|axes|scatter|histogram|bar chart|pie chart|Venn|cumulative frequency|the table|box-and-whisker|tree diagram|stem-and-leaf/i;
export const hasVisual = (text: string) => VISUAL.test(text);

export type SubtopicTiming = {
  subtopic: string;
  topic: string;
  /** Share of all papers in the frequency window that test it. */
  rate: number;
  /** Share of the current-syllabus papers that test it. */
  recentRate: number;
  /** Most recent paper that tested it. */
  lastSeen: string;
  /** Usually tested (rate ≥ 0.5) but missing from the latest series. */
  due: boolean;
};

export type PaperReport = {
  structurePapers: string[];
  frequencyPapers: number;
  questions: { min: number; median: number; max: number };
  marksPerQuestion: { min: number; median: number; max: number };
  partsPerQuestion: number;
  /** Mean marks and parts by position band through the paper (difficulty proxy), with the share that carry a visual. */
  curve: { band: string; meanMarks: number; meanParts: number; visualShare: number }[];
  visualShare: number;
  commandWords: { word: string; share: number }[];
  subtopics: SubtopicTiming[];
};

/** Series order within a year: Cambridge March/June/November (9709 ids use m/s/w), IB May/November. */
const MONTH: Record<string, number> = { march: 1, m: 1, june: 2, s: 2, may: 2, november: 3, w: 3 };
const seriesKey = (paperId: string) => { const m = /-(\d{4})-([a-z]+)-/.exec(paperId); return m ? Number(m[1]) * 10 + (MONTH[m[2]] ?? 0) : 0; };
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };
const round = (x: number, dp = 2) => Math.round(x * 10 ** dp) / 10 ** dp;

/** Report one paper number: structure from current-syllabus papers (year ≥ structureFrom), topic timing over year ≥ frequencyFrom,
 * limited to subtopics that still appear in current-syllabus papers. */
export function paperReport(rows: BankRow[], paper: number, structureFrom: number, frequencyFrom: number): PaperReport {
  const group = (from: number) => {
    const map = new Map<string, BankRow[]>();
    for (const r of rows) if (r.paper === paper && r.year >= from) map.set(r.paperId, [...(map.get(r.paperId) ?? []), r]);
    for (const qs of map.values()) qs.sort((a, b) => a.number - b.number);
    return map;
  };
  const current = group(structureFrom);
  const window = group(frequencyFrom);
  const currentQs = [...current.values()].flat();
  const counts = [...current.values()].map(qs => qs.length);
  const bandSize = Math.max(1, Math.round(median(counts) / 4));
  const bands = new Map<number, BankRow[]>();
  for (const q of currentQs) { const b = Math.min(3, Math.floor((q.number - 1) / bandSize)); bands.set(b, [...(bands.get(b) ?? []), q]); }
  const curve = [...bands].sort((a, b) => a[0] - b[0]).map(([b, qs]) => ({
    band: b === 3 ? `Q${b * bandSize + 1}+` : `Q${b * bandSize + 1}–${(b + 1) * bandSize}`,
    meanMarks: round(qs.reduce((s, q) => s + q.marks, 0) / qs.length, 1),
    meanParts: round(qs.reduce((s, q) => s + partCount(q.text), 0) / qs.length, 1),
    visualShare: round(qs.filter(q => hasVisual(q.text)).length / qs.length),
  }));
  const words = new Map<string, number>();
  let totalWords = 0;
  for (const q of currentQs) for (const w of commandWords(q.text)) { words.set(w, (words.get(w) ?? 0) + 1); totalWords += 1; }

  const syllabus = new Set(currentQs.map(q => q.subtopic));
  const latestSeries = Math.max(...[...window.keys()].map(seriesKey));
  const latest = [...window.keys()].filter(id => seriesKey(id) === latestSeries);
  const timing = new Map<string, { topics: Map<string, number>; papers: Set<string>; recent: Set<string>; last: string }>();
  for (const [id, qs] of window) for (const q of qs) {
    if (!syllabus.has(q.subtopic)) continue;
    const t = timing.get(q.subtopic) ?? { topics: new Map(), papers: new Set(), recent: new Set(), last: id };
    t.topics.set(q.topic, (t.topics.get(q.topic) ?? 0) + 1);
    t.papers.add(id);
    if (current.has(id)) t.recent.add(id);
    if (seriesKey(id) > seriesKey(t.last)) t.last = id;
    timing.set(q.subtopic, t);
  }
  const subtopics = [...timing].map(([subtopic, t]) => {
    const rate = t.papers.size / window.size;
    const topic = [...t.topics].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
    return { subtopic, topic, rate: round(rate), recentRate: round(t.recent.size / Math.max(1, current.size)), lastSeen: t.last, due: rate >= 0.5 && !latest.some(id => t.papers.has(id)) };
  }).sort((a, b) => b.rate - a.rate || a.subtopic.localeCompare(b.subtopic));

  return {
    structurePapers: [...current.keys()].sort((a, b) => seriesKey(b) - seriesKey(a) || a.localeCompare(b)),
    frequencyPapers: window.size,
    questions: { min: Math.min(...counts), median: median(counts), max: Math.max(...counts) },
    marksPerQuestion: { min: Math.min(...currentQs.map(q => q.marks)), median: median(currentQs.map(q => q.marks)), max: Math.max(...currentQs.map(q => q.marks)) },
    partsPerQuestion: round(currentQs.reduce((s, q) => s + partCount(q.text), 0) / currentQs.length, 1),
    curve,
    visualShare: round(currentQs.filter(q => hasVisual(q.text)).length / currentQs.length),
    commandWords: [...words].map(([word, n]) => ({ word, share: round(n / totalWords) })).sort((a, b) => b.share - a.share),
    subtopics,
  };
}
