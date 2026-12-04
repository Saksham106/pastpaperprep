import { describe, expect, test } from 'vitest';
import { answersAgree, toSolverPacket } from './compare';
import type { PredictedQuestion } from './types';

const question: PredictedQuestion = {
  number: 4, topic: 'Algebra', subtopics: ['Equations'], stem: 'Solve $3x + 2y = 16$ and $5x - 4y = 1$.', diagram: null, marks: 3,
  parts: [{ label: '', text: '', marks: 3, answer: { kind: 'set', values: ['x = 3', 'y = 3.5'] } }],
  markScheme: [{ part: '', answer: 'SECRET-ANSWER x = 3, y = 3.5', marks: 3, guidance: 'M1 for eliminating' }],
  workedSolution: 'SECRET-WORKING double the first equation',
};

describe('toSolverPacket', () => {
  test('strips the mark scheme, worked solution and answers', () => {
    const packet = JSON.stringify(toSolverPacket(question, '/tmp/q04.png', false));
    for (const hidden of ['markScheme', 'SECRET-ANSWER', 'SECRET-WORKING', 'workedSolution', '"answer"', '3.5']) expect(packet).not.toContain(hidden);
    expect(packet).toContain('Solve');
    expect(packet).toContain('/tmp/q04.png');
  });
});

describe('answersAgree', () => {
  test('equivalent forms of a number agree', () => {
    for (const got of ['7/2', '3.50', 'y = 3.5', '3½']) expect(answersAgree({ kind: 'number', value: 3.5 }, got, 'cambridge-igcse'), got).toBe('agree');
    expect(answersAgree({ kind: 'number', value: 3.5 }, '3.4', 'cambridge-igcse')).toBe('disagree');
  });

  test('accuracy matters when the question sets it', () => {
    expect(answersAgree({ kind: 'number', value: 6.0828, sf: 3 }, '6.08', 'cambridge-igcse')).toBe('agree');
    expect(answersAgree({ kind: 'number', value: 6.0828, sf: 3 }, '6.1', 'cambridge-igcse')).toBe('disagree');
  });

  test('angles to 1 dp with a degree sign', () => {
    expect(answersAgree({ kind: 'number', value: 38.66, dp: 1, unit: '°' }, '38.7°', 'cambridge-igcse')).toBe('agree');
  });

  test('units and thousands separators are ignored', () => {
    expect(answersAgree({ kind: 'number', value: 1250, unit: 'cm²' }, '1,250 cm^2', 'cambridge-igcse')).toBe('agree');
  });

  test('standard form in several notations', () => {
    for (const got of ['4.07 x 10^-4', '4.07 × 10⁻⁴', '4.07\\times10^{-4}', '0.000407']) expect(answersAgree({ kind: 'exact', value: '4.07 \\times 10^{-4}' }, got, 'cambridge-igcse'), got).toBe('agree');
  });

  test('exact non-numeric answers compare after normalising', () => {
    expect(answersAgree({ kind: 'exact', value: '2^3 \\times 3^2 \\times 5' }, '2³ × 3² × 5', 'cambridge-igcse')).toBe('agree');
    expect(answersAgree({ kind: 'exact', value: '\\frac{3}{8}' }, '3/8', 'cambridge-igcse')).toBe('agree');
  });

  test('unicode roots and trailing units on exact answers', () => {
    expect(answersAgree({ kind: 'exact', value: '4\\sqrt{5}' }, '4√5 cm', 'cambridge-igcse')).toBe('agree');
    expect(answersAgree({ kind: 'exact', value: '36\\pi - 72' }, '36π − 72 cm²', 'cambridge-igcse')).toBe('agree');
    expect(answersAgree({ kind: 'exact', value: '4\\sqrt{5}' }, '5√4', 'cambridge-igcse')).toBe('disagree');
  });

  test('sets are order-free and accept "or" / "and" lists', () => {
    expect(answersAgree({ kind: 'set', values: ['3', '-5'] }, 'x = -5 or x = 3', 'cambridge-igcse')).toBe('agree');
    expect(answersAgree({ kind: 'set', values: ['x = 3', 'y = 3.5'] }, 'x = 3, y = 7/2', 'cambridge-igcse')).toBe('agree');
    expect(answersAgree({ kind: 'set', values: ['3', '-5'] }, 'x = 5 or x = 3', 'cambridge-igcse')).toBe('disagree');
  });

  test('coordinate pairs stay whole inside sets', () => {
    expect(answersAgree({ kind: 'set', values: ['(1, 2)', '(2, 1)'] }, '(2, 1), (1, 2)', 'cambridge-igcse')).toBe('agree');
    expect(answersAgree({ kind: 'set', values: ['(1, 2)', '(2, 1)'] }, '(1, 2), (2, 3)', 'cambridge-igcse')).toBe('disagree');
  });

  test('bold vector letters and plus-or-minus', () => {
    expect(answersAgree({ kind: 'expression', value: 'b - a' }, '\\mathbf{b} - \\mathbf{a}', 'cambridge-igcse')).toBe('agree');
    expect(answersAgree({ kind: 'exact', value: 't = \\pm\\sqrt{5w + 20k}' }, 't = ±√(5w + 20k)', 'cambridge-igcse')).toBe('agree');
    expect(answersAgree({ kind: 'exact', value: 't = \\pm\\sqrt{5w + 20k}' }, 't = \\sqrt{5w + 20k}', 'cambridge-igcse')).toBe('disagree');
  });

  test('an exact answer can list other accepted forms', () => {
    const spec = { kind: 'exact' as const, value: 't = \\pm\\sqrt{5w + 20k}', accept: ['t = \\sqrt{5w + 20k}'] };
    expect(answersAgree(spec, 't = √(5w + 20k)', 'cambridge-igcse')).toBe('agree');
    expect(answersAgree(spec, 't = ±√(5w + 20k)', 'cambridge-igcse')).toBe('agree');
    expect(answersAgree(spec, 't = √(5w + 4k)', 'cambridge-igcse')).toBe('disagree');
  });

  test('expressions need SymPy; show-that and drawings are not checkable', () => {
    expect(answersAgree({ kind: 'expression', value: '27*x**12*y**6' }, '27x^12y^6', 'cambridge-igcse')).toBe('needs-sympy');
    expect(answersAgree({ kind: 'show' }, 'shown', 'cambridge-igcse')).toBe('not-checkable');
    expect(answersAgree({ kind: 'drawing' }, '', 'cambridge-igcse')).toBe('not-checkable');
  });

  test('round-number keys are not matched by nearby wrong answers (review I1)', () => {
    expect(answersAgree({ kind: 'number', value: 1250 }, '1254', 'cambridge-igcse')).toBe('disagree');
    expect(answersAgree({ kind: 'number', value: 142 }, '142.3', 'cambridge-igcse')).toBe('disagree');
    expect(answersAgree({ kind: 'exact', value: '1000' }, '1004', 'cambridge-igcse')).toBe('disagree');
    expect(answersAgree({ kind: 'number', value: 142 }, '142.0', 'cambridge-igcse')).toBe('agree');
    expect(answersAgree({ kind: 'number', value: 2 / 3 }, '0.667', 'cambridge-igcse')).toBe('agree');
    expect(answersAgree({ kind: 'number', value: 6.0828 }, '6.08', 'cambridge-igcse')).toBe('agree');
  });

  test('expression answers: a list or a different variable never agrees (review I2)', () => {
    expect(answersAgree({ kind: 'expression', value: '3' }, 'x = 3 or x = -2', 'cambridge-igcse')).toBe('disagree');
    expect(answersAgree({ kind: 'expression', value: 'y = 2*x + 3' }, 'x = 2x + 3', 'cambridge-igcse')).toBe('disagree');
    expect(answersAgree({ kind: 'expression', value: '3*x + 7' }, 'y = 3x + 7', 'cambridge-igcse')).toBe('needs-sympy');
  });

  test('column vectors match the same components written in a row', () => {
    const spec = { kind: 'exact' as const, value: '\\begin{pmatrix} 17 \\\\ -12 \\end{pmatrix}' };
    expect(answersAgree(spec, '(17, -12)', 'cambridge-igcse')).toBe('agree');
    expect(answersAgree(spec, '\\begin{pmatrix}17\\\\-12\\end{pmatrix}', 'cambridge-igcse')).toBe('agree');
    expect(answersAgree(spec, '(-12, 17)', 'cambridge-igcse')).toBe('disagree');
  });

  test('a solver that reports a problem never agrees', () => {
    expect(answersAgree({ kind: 'number', value: 3 }, 'PROBLEM: diagram contradicts text', 'cambridge-igcse')).toBe('disagree');
  });
});
