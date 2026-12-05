import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import type { BankRow } from './bank-source';
import { runGate } from './gate';
import { questionStamp, slotStamp } from './stamps';
import type { PredictedQuestion } from './types';

const q = (number: number, value: number, marks = 2): PredictedQuestion => ({
  number, topic: 'Number', subtopics: ['Ratio'], stem: `Original question ${number} about pens and boxes in a shop window display today.`, diagram: null, marks,
  parts: [{ label: '', text: '', marks, answer: { kind: 'number', value } }],
  markScheme: [{ part: '', answer: String(value), marks, guidance: 'M1 for method' }], workedSolution: 'steps',
});
const write = (dir: string, file: string, data: unknown) => { mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); writeFileSync(path.join(dir, file), JSON.stringify(data)); };
const read = (dir: string, file: string) => readFileSync(path.join(dir, file), 'utf8');
/** Solver answers stamped with the question they were given; audits stamped with the slot file they read. */
const answers = (dir: string, nn: string, list: { label: string; answer: string }[], file = `solve/${nn}.answers.json`) =>
  write(dir, file, { packetId: questionStamp(JSON.parse(read(dir, `slots/${nn}.json`)), null), answers: list });
const audit = (dir: string, nn: string, verdict: 'pass' | 'fix', file = `audit/${nn}.json`) => write(dir, file, { verdict, notes: [], slotId: slotStamp(read(dir, `slots/${nn}.json`)) });

function fixture(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'pp-gate-'));
  write(dir, 'blueprint.json', { slots: [{ position: 1, marks: 2 }, { position: 2, marks: 2 }], meta: { board: 'cambridge-igcse' } });
  write(dir, 'slots/q01.json', q(1, 36));
  write(dir, 'slots/q02.json', q(2, 7));
  answers(dir, 'q01', [{ label: '', answer: '36' }]);
  answers(dir, 'q02', [{ label: '', answer: '8' }]);
  audit(dir, 'q01', 'pass');
  audit(dir, 'q02', 'pass');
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
    answers(dir, 'q02', [{ label: '', answer: '7' }]);
    answers(dir, 'q02', [{ label: '', answer: '8' }], 'solve/q02.answers.r1.json');
    audit(dir, 'q01', 'fix');
    const report = runGate(dir, rows, () => false);
    expect(report.questions[0].passed).toBe(false);
    expect(report.questions[1]).toMatchObject({ agreed: true, solveRounds: 2, passed: true });
  });

  test('missing question, answers or audit files fail; marks must match the slot', () => {
    const dir = fixture();
    write(dir, 'slots/q02.json', q(2, 7, 3));
    answers(dir, 'q02', [{ label: '', answer: '7' }]);
    audit(dir, 'q02', 'pass');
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
    answers(dir, 'q01', [{ label: '', answer: '27x^12y^6' }]);
    audit(dir, 'q01', 'pass');
    expect(runGate(dir, rows, () => true).questions[0].agreed).toBe(true);
    expect(runGate(dir, rows, () => false).questions[0].agreed).toBe(false);
  });

  test('a recorded manual verdict settles a worded answer, and the report says so', () => {
    const dir = fixture();
    const packetId = questionStamp(q(2, 7), null);
    write(dir, 'solve/q02.manual.json', [{ label: '', verdict: 'agree', note: 'same value, worded differently', packetId }]);
    const report = runGate(dir, rows, () => false);
    expect(report.questions[1]).toMatchObject({ agreed: true, passed: true, manual: [''] });
    write(dir, 'solve/q02.manual.json', [{ label: 'z', verdict: 'agree', note: 'no such part', packetId }]);
    expect(runGate(dir, rows, () => false).questions[1].agreed).toBe(false);
  });

  test('results are tied to what they checked: an edited question, slot or diagram makes them stale (review I4)', () => {
    const dir = fixture();
    write(dir, 'solve/q01.manual.json', [{ label: '', verdict: 'agree', note: 'x', packetId: questionStamp(q(1, 36), null) }]);
    write(dir, 'slots/q01.json', { ...q(1, 36), stem: 'Edited wording of question 1 about pens and boxes in a shop window display today.' });
    const edited = runGate(dir, rows, () => false).questions[0];
    expect(edited.passed).toBe(false);
    expect(edited.manual).toEqual([]);
    expect(edited.problems.join(' ')).toContain('stale solve');
    expect(edited.problems.join(' ')).toContain('stale audit');

    const schemeOnly = fixture();
    write(schemeOnly, 'slots/q01.json', { ...q(1, 36), workedSolution: 'better steps' });
    const report = runGate(schemeOnly, rows, () => false).questions[0];
    expect(report.problems.join(' ')).not.toContain('stale solve');
    expect(report.problems.join(' ')).toContain('stale audit');

    const legacy = fixture();
    write(legacy, 'solve/q01.answers.json', [{ label: '', answer: '36' }]);
    expect(runGate(legacy, rows, () => false).questions[0].problems.join(' ')).toContain('stale solve');
  });
});
