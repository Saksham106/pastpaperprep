import { describe, expect, test } from 'vitest';
import { attemptKey, emptyAttempt, parseAttempt, partKey, scoreBand, summarise } from './attempt';
import type { BundledPaper } from './catalog';

const paper = {
  meta: { maxMarks: 10 },
  questions: [
    { number: 1, topic: 'Number', marks: 3, parts: [{ label: '', marks: 3 }] },
    { number: 2, topic: 'Algebra', marks: 7, parts: [{ label: 'a', marks: 2 }, { label: 'b', marks: 5 }] },
  ],
} as unknown as BundledPaper;

describe('parseAttempt', () => {
  test('keeps a saved attempt for the same paper version', () => {
    const saved = { sha: 'abc', stage: 'marking', answers: { '1:': '12' }, marks: { '1:': 2 } };
    expect(parseAttempt(JSON.stringify(saved), 'abc')).toEqual(saved);
  });

  test('discards an attempt from another paper version, malformed JSON or bad values', () => {
    expect(parseAttempt(JSON.stringify({ sha: 'old', stage: 'results', answers: {}, marks: { '1:': 3 } }), 'new')).toEqual(emptyAttempt('new'));
    expect(parseAttempt('{not json', 'abc')).toEqual(emptyAttempt('abc'));
    expect(parseAttempt(null, 'abc')).toEqual(emptyAttempt('abc'));
    expect(parseAttempt(JSON.stringify({ sha: 'abc', stage: 'done' }), 'abc')).toEqual(emptyAttempt('abc'));
    expect(parseAttempt(JSON.stringify({ sha: 'abc', stage: 'sitting', answers: { a: 1 }, marks: { x: -1, y: 1.5, z: 2 } }), 'abc'))
      .toEqual({ sha: 'abc', stage: 'sitting', answers: {}, marks: { z: 2 } });
  });

  test('keys are per subject and paper', () => {
    expect(attemptKey('igcse-maths-0580', 'paper-2-set-a')).toBe('pp-predicted:igcse-maths-0580/paper-2-set-a');
    expect(partKey(4, 'b(ii)')).toBe('4:b(ii)');
  });
});

describe('summarise', () => {
  test('totals marked parts, caps a mark at the part maximum, counts fully marked questions, weakest topic first', () => {
    const s = summarise(paper, { ...emptyAttempt('x'), marks: { '1:': 3, '2:a': 9, '2:b': 1 } });
    expect(s).toEqual({
      scored: 6, markedOf: 10, max: 10, questionsMarked: 2, questions: 2,
      topics: [{ topic: 'Algebra', scored: 3, available: 7 }, { topic: 'Number', scored: 3, available: 3 }],
    });
  });

  test('a partly marked question does not count as marked', () => {
    expect(summarise(paper, { ...emptyAttempt('x'), marks: { '2:a': 2 } }).questionsMarked).toBe(0);
  });
});

test('scoreBand reports a 10-point band only', () => {
  expect(scoreBand(0, 100)).toBe('0-9');
  expect(scoreBand(58, 100)).toBe('50-59');
  expect(scoreBand(80, 80)).toBe('100');
  expect(scoreBand(5, 0)).toBe('0-9');
});
