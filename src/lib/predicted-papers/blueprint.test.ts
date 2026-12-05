import { existsSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { bankSource, type BankRow } from './bank-source';
import { planSet, profilePapers, type Slot } from './blueprint';

const source = bankSource('igcse-maths-0580');

describe.skipIf(!existsSync(source.dataFile))('0580 Paper 2 blueprint', () => {
  const rows = source.rows();
  const profile = profilePapers(rows, 2, 2025, 100);
  const a = planSet(rows, profile, 'A', []);
  const b = planSet(rows, profile, 'B', [a]);
  const c = planSet(rows, profile, 'C', [a, b]);

  test('profile uses only complete papers and sorts subtopics by share', () => {
    expect(profile.paperIds.length).toBeGreaterThanOrEqual(10);
    for (const id of profile.paperIds) expect(rows.filter(r => r.paperId === id).reduce((s, r) => s + r.marks, 0)).toBe(100);
    expect(profile.subtopics.every(s => s.share > 0 && s.share <= 1)).toBe(true);
    const shares = profile.subtopics.map(s => s.share);
    expect(shares).toEqual([...shares].sort((x, y) => y - x));
  });

  test('set A marks sum to exactly 100 and follow its template paper', () => {
    expect(a.reduce((s, slot) => s + slot.marks, 0)).toBe(100);
    const template = rows.filter(r => r.paperId === a[0].templatePaperId);
    expect(a.length).toBe(template.length);
    expect(a.map(s => s.position)).toEqual(a.map((_, i) => i + 1));
  });

  test('every core subtopic (share >= 0.8) appears in every set', () => {
    const core = profile.subtopics.filter(s => s.share >= 0.8).map(s => s.subtopic);
    expect(core.length).toBeGreaterThan(0);
    for (const set of [a, b, c]) for (const sub of core) expect(set.map(s => s.subtopic)).toContain(sub);
  });

  test('no subtopic is used more often than in any real paper', () => {
    const max = new Map(profile.subtopics.map(s => [s.subtopic, s.maxPerPaper]));
    for (const set of [a, b, c]) {
      const counts = new Map<string, number>();
      for (const slot of set) counts.set(slot.subtopic, (counts.get(slot.subtopic) ?? 0) + 1);
      for (const [sub, n] of counts) expect(n, sub).toBeLessThanOrEqual(max.get(sub) ?? 0);
    }
  });

  test('sets use different templates and mostly different non-core subtopics', () => {
    expect(new Set([a, b, c].map(s => s[0].templatePaperId)).size).toBe(3);
    const nonCore = (set: Slot[]) => new Set(set.filter(s => (profile.subtopics.find(p => p.subtopic === s.subtopic)?.share ?? 0) < 0.8).map(s => s.subtopic));
    const aSubs = nonCore(a); const bSubs = nonCore(b);
    const shared = [...aSubs].filter(s => bSubs.has(s)).length;
    expect(shared / aSubs.size).toBeLessThan(0.6);
  });

  test('deterministic', () => {
    expect(planSet(rows, profile, 'A', [])).toEqual(a);
  });
});

describe.skipIf(!existsSync(source.dataFile))('0580 Paper 4 topic coverage', () => {
  const rows = source.rows();
  const profile = profilePapers(rows, 4, 2025, 100);
  const a = planSet(rows, profile, 'A', []);
  const b = planSet(rows, profile, 'B', [a]);

  test('every topic set in most real papers is covered, even when its subtopics are each rarer', () => {
    const core = profile.topics.filter(t => t.share >= 0.8).map(t => t.topic);
    for (const set of [a, b]) for (const topic of core) expect(set.map(s => s.topic), topic).toContain(topic);
    expect(a.reduce((s, slot) => s + slot.marks, 0)).toBe(100);
  });
});

describe('topic coverage rule', () => {
  const row = (paper: number, number: number, subtopic: string, marks: number): BankRow => ({
    id: `0580-2025-june-4${paper}-q${number}`, paperId: `0580-2025-june-4${paper}`, paper: 4, component: `4${paper}`, year: 2025, number, marks,
    topic: subtopic.startsWith('P') ? 'Probability' : 'Algebra', subtopic, text: '', questionImages: [], markschemeImages: [],
  });
  // The template paper (…-41) has no probability; the other four split it over two subtopics, each in only 40% of papers.
  const layout = [['A3', 'A4'], ['A3', 'P1'], ['A3', 'P1'], ['A4', 'P2'], ['A4', 'P2']];
  const rows = layout.flatMap(([c, d], i) => [row(i + 1, 1, 'A1', 4), row(i + 1, 2, 'A2', 2), row(i + 1, 3, c, 2), row(i + 1, 4, d, 2)]);

  test('a topic in 80%+ of papers gets a slot even when the template paper lacks it', () => {
    const profile = profilePapers(rows, 4, 2025, 10);
    expect(profile.topics.find(t => t.topic === 'Probability')!.share).toBe(0.8);
    const slots = planSet(rows, profile, 'A', []);
    expect(slots.map(s => s.topic)).toContain('Probability');
    expect(slots.reduce((s, x) => s + x.marks, 0)).toBe(10);
  });
});

describe('cross-set spread rule', () => {
  const row = (paper: number, number: number, subtopic: string, marks: number): BankRow => ({
    id: `0580-2025-june-4${paper}-q${number}`, paperId: `0580-2025-june-4${paper}`, paper: 4, component: `4${paper}`, year: 2025, number, marks,
    topic: subtopic.startsWith('T') ? 'Trigonometry' : 'Algebra', subtopic, text: '', questionImages: [], markschemeImages: [],
  });
  // Trigonometry is in 3 of 5 papers (60%), below the 80% core share; the template paper (…-41) has none.
  const layout = [['A3', 'A4'], ['A3', 'T1'], ['A4', 'T1'], ['A3', 'T2'], ['A4', 'A5']];
  const rows = layout.flatMap(([c, d], i) => [row(i + 1, 1, 'A1', 4), row(i + 1, 2, 'A2', 2), row(i + 1, 3, c, 2), row(i + 1, 4, d, 2)]);
  const profile = profilePapers(rows, 4, 2025, 10);
  const slot = (topic: string) => ({ topic }) as Slot;

  test('a topic set in half or more of real papers appears in about that share of the sets', () => {
    expect(profile.topics.find(t => t.topic === 'Trigonometry')!.share).toBe(0.6);
    // round(0.6 × 1) = 1: set A needs it.
    expect(planSet(rows, profile, 'A', []).map(s => s.topic)).toContain('Trigonometry');
    // round(0.6 × 3) = 2: set C needs it when only one earlier set has it.
    const c = planSet(rows, profile, 'C', [[slot('Trigonometry')], [slot('Algebra')]]);
    expect(c.map(s => s.topic)).toContain('Trigonometry');
    expect(c.reduce((s, x) => s + x.marks, 0)).toBe(10);
  });

  test('works when every other subtopic is core (9709: one subtopic per topic): a repeated topic gives up a slot', () => {
    // Every paper sets A1 twice and A2 twice, which fills the template's four slots; papers 2–4 add a fifth question on T.
    const coreRows = [1, 2, 3, 4, 5].flatMap(i => [2, 3, 4].includes(i)
      ? [row(i, 1, 'A1', 2), row(i, 2, 'A2', 2), row(i, 3, 'A1', 2), row(i, 4, 'A2', 2), row(i, 5, 'T1', 2)]
      : [row(i, 1, 'A1', 4), row(i, 2, 'A2', 2), row(i, 3, 'A1', 2), row(i, 4, 'A2', 2)]);
    const coreProfile = profilePapers(coreRows, 4, 2025, 10);
    const a = planSet(coreRows, coreProfile, 'A', []);
    expect(a.map(s => s.topic)).toContain('Trigonometry');
    expect(a.filter(s => s.subtopic === 'A1').length).toBeGreaterThan(0);
    expect(a.filter(s => s.subtopic === 'A2').length).toBeGreaterThan(0);
  });
});

describe('topic balance rule', () => {
  // Every real paper: X1, X2, one of X4/X5, and two of eight rarer Y subtopics → X 6 marks, Y 4 marks, always.
  // Filling by subtopic frequency alone picks X4 and X5 (each in half the papers) over any Y (each in a quarter): X 8, Y 2.
  const ys = ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'Y7', 'Y8'];
  const rows: BankRow[] = Array.from({ length: 8 }, (_, i) => {
    const year = 2018 + i;
    const subs = ['X1', 'X2', i % 2 ? 'X5' : 'X4', ys[i], ys[(i + 1) % 8]];
    return subs.map((subtopic, k): BankRow => ({
      id: `0580-${year}-june-41-q${k + 1}`, paperId: `0580-${year}-june-41`, paper: 4, component: '41', year, number: k + 1, marks: 2,
      topic: subtopic[0], subtopic, text: '', questionImages: [], markschemeImages: [],
    }));
  }).flat();

  test('profile records each topic\'s marks per paper (mean and range, 0 when absent)', () => {
    const profile = profilePapers(rows, 4, 2018, 10);
    expect(profile.topicMarks).toEqual([{ topic: 'X', mean: 6, min: 6, max: 6 }, { topic: 'Y', mean: 4, min: 4, max: 4 }]);
  });

  test('planned topic marks stay within the real papers\' range', () => {
    const profile = profilePapers(rows, 4, 2018, 10);
    const slots = planSet(rows, profile, 'A', []);
    const marks = (t: string) => slots.filter(s => s.topic === t).reduce((s, x) => s + x.marks, 0);
    expect([marks('X'), marks('Y')]).toEqual([6, 4]);
    expect(slots.map(s => s.subtopic)).toEqual(expect.arrayContaining(['X1', 'X2']));
  });
});
