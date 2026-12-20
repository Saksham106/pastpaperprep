// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import reviewedLabels from '@/data/reviewed-ib-chemistry-extension-labels.json';
import { loadBankQuestions } from './question-fixtures';
import { withReviewedTopics } from './whole-paper-archive';
import type { WholePaperManifest } from './whole-paper-types';

const read = (bank: string) => JSON.parse(readFileSync(`src/data/paper-archives/${bank}.json`, 'utf8')) as WholePaperManifest;

describe('paper archive topics match the reviewed bank', () => {
  it.each(['ib-chemistry-hl', 'ib-chemistry-sl'] as const)('%s: every reportable question shows the bank question\'s first topic, with number and marks kept', bank => {
    const raw = read(bank), served = withReviewedTopics(raw, bank);
    const reviewed = new Set(Object.keys((reviewedLabels.banks as Record<string, object>)[bank]));
    const byId = new Map(loadBankQuestions(bank).map(q => [q.id, q]));
    let checked = 0, corrected = 0;
    served.papers.forEach((paper, i) => paper.questions.forEach((q, j) => {
      const row = byId.get(q.id)!;
      const topics = [...new Set([row.primaryTopic, ...row.secondaryTopics])].filter(t => t && t !== 'Questions needing section review');
      // Rows with a reviewed label match the bank exactly; the rest (later papers) keep the archive's own list, whose first topic must be the bank's.
      if (reviewed.has(q.id)) expect(q.topics, q.id).toEqual(topics); else expect(q.topics[0], q.id).toBe(topics[0]);
      const before = raw.papers[i].questions[j];
      expect([q.id, q.number, q.maxMarks, q.questionPage]).toEqual([before.id, before.number, before.maxMarks, before.questionPage]);
      if (before.topics[0] !== q.topics[0]) corrected++;
      checked++;
    }));
    expect(checked).toBeGreaterThan(1000);
    expect(corrected).toBeGreaterThan(40);
  });

  it('shows Kinetics, not the stale stoichiometry label, for the audited questions', () => {
    const find = (bank: string, id: string) => withReviewedTopics(read(bank), bank).papers.flatMap(p => p.questions).find(q => q.id === id)!;
    expect(find('ib-chemistry-hl', '2016-may-tz0-hl-p1-q20').topics[0]).toBe('Kinetics');
    expect(find('ib-chemistry-sl', '2016-may-tz0-sl-p1-q17').topics[0]).toBe('Kinetics');
  });

  it('leaves other banks untouched', () => {
    const m = read('igcse');
    expect(withReviewedTopics(m, 'igcse')).toBe(m);
  });
});
