import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import type { BankRow } from './bank-source';
import { runGate } from './gate';
import type { PredictedQuestion } from './types';

const q = (number: number, value: number, marks = 2): PredictedQuestion => ({
  number, topic: 'Number', subtopics: ['Ratio'], stem: `Original question ${number} about pens and boxes in a shop window display today.`, diagram: null, marks,
  parts: [{ label: '', text: '', marks, answer: { kind: 'number', value } }],
  markScheme: [{ part: '', answer: String(value), marks, guidance: 'M1 for method' }], workedSolution: 'steps',
});
const write = (dir: string, file: string, data: unknown) => { mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); writeFileSync(path.join(dir, file), JSON.stringify(data)); };

function fixture(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'pp-gate-'));
  write(dir, 'blueprint.json', { slots: [{ position: 1, marks: 2 }, { position: 2, marks: 2 }], meta: { board: 'cambridge-igcse' } });
  write(dir, 'slots/q01.json', q(1, 36));
  write(dir, 'slots/q02.json', q(2, 7));
  write(dir, 'solve/q01.answers.json', [{ label: '', answer: '36' }]);
  write(dir, 'solve/q02.answers.json', [{ label: '', answer: '8' }]);
  write(dir, 'audit/q01.json', { verdict: 'pass', notes: [] });
  write(dir, 'audit/q02.json', { verdict: 'pass', notes: [] });
  return dir;
}
const rows: BankRow[] = [];

describe('runGate', () => {
  test('agreeing questions pass and disagreeing ones fail with the details', () => {
    const report = runGate(fixture(), rows, () => false);
    expect(report.questions.map(x => x.agreed)).toEqual([true, false]);
    expect(report.questions[1].disagreements).toEqual([{ label: '', expected: '7', got: '8' }]);
    expect(report.pass).toBe(false);
  });

  test('an audit asking for a fix fails the question; earlier rounds are counted', () => {
    const dir = fixture();
    write(dir, 'solve/q02.answers.json', [{ label: '', answer: '7' }]);
    write(dir, 'solve/q02.answers.r1.json', [{ label: '', answer: '8' }]);
    write(dir, 'audit/q01.json', { verdict: 'fix', notes: ['wrong'] });
    const report = runGate(dir, rows, () => false);
    expect(report.questions[0].passed).toBe(false);
    expect(report.questions[1]).toMatchObject({ agreed: true, solveRounds: 2, passed: true });
  });

  test('missing question, answers or audit files fail; marks must match the slot', () => {
    const dir = fixture();
    write(dir, 'slots/q02.json', q(2, 7, 3));
    const report = runGate(dir, rows, () => false);
    expect(report.questions[1].problems.join(' ')).toContain('marks 3 != slot 2');
    const empty = mkdtempSync(path.join(tmpdir(), 'pp-gate-'));
    write(empty, 'blueprint.json', { slots: [{ position: 1, marks: 2 }], meta: { board: 'cambridge-igcse' } });
    expect(runGate(empty, rows, () => false).questions[0].problems.join(' ')).toContain('missing slots/q01.json');
  });

  test('expressions go to SymPy', () => {
    const dir = fixture();
    const expr = { ...q(1, 0), parts: [{ label: '', text: '', marks: 2, answer: { kind: 'expression' as const, value: '27*x**12*y**6' } }] };
    write(dir, 'slots/q01.json', expr);
    write(dir, 'solve/q01.answers.json', [{ label: '', answer: '27x^12y^6' }]);
    expect(runGate(dir, rows, () => true).questions[0].agreed).toBe(true);
    expect(runGate(dir, rows, () => false).questions[0].agreed).toBe(false);
  });

  test('a recorded manual verdict settles a worded answer, and the report says so', () => {
    const dir = fixture();
    write(dir, 'solve/q02.manual.json', [{ label: '', verdict: 'agree', note: 'same value, worded differently' }]);
    const report = runGate(dir, rows, () => false);
    expect(report.questions[1]).toMatchObject({ agreed: true, passed: true, manual: [''] });
    write(dir, 'solve/q02.manual.json', [{ label: 'z', verdict: 'agree', note: 'no such part' }]);
    expect(runGate(dir, rows, () => false).questions[1].agreed).toBe(false);
  });
});
