import { existsSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { bankSource } from './bank-source';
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
