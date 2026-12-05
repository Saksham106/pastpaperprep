import { describe, expect, test } from 'vitest';
import type { PredictedPaper } from './types';
import { validatePaper } from './validate';

function paper(): PredictedPaper {
  return {
    meta: { bankSlug: 'igcse', board: 'cambridge-igcse', subject: 'Mathematics 0580', paper: 2, component: '22', route: 'Extended', set: 'A', session: 'May/June 2027', durationMinutes: 120, maxMarks: 5, calculator: false, title: 'Paper 2' },
    questions: [
      { number: 1, topic: 'Number', subtopics: ['Standard form'], stem: 'Write 0.000 407 in standard form.', diagram: null, marks: 2,
        parts: [{ label: '', text: '', marks: 2, answer: { kind: 'exact', value: '4.07 \\times 10^{-4}' } }],
        markScheme: [{ part: '', answer: '$4.07 \\times 10^{-4}$', marks: 2, guidance: 'B1 for 4.07 seen' }], workedSolution: 'Move the point.' },
      { number: 2, topic: 'Algebra', subtopics: ['Equations'], stem: 'Solve.', diagram: null, marks: 3,
        parts: [
          { label: 'a', text: '$2x = 6$', marks: 1, answer: { kind: 'number', value: 3 } },
          { label: 'b', text: '$x + 1 = 4$', marks: 2, answer: { kind: 'number', value: 3 } },
        ],
        markScheme: [
          { part: 'a', answer: '3', marks: 1, guidance: '' },
          { part: 'b', answer: '3', marks: 2, guidance: 'M1 for $x = 4 - 1$' },
        ], workedSolution: 'Divide; subtract.' },
    ],
    receipt: { blueprintSeed: 'x', models: { writer: 'opus', solver: 'fable', audit: 'sonnet' }, gates: {} },
  };
}

describe('validatePaper', () => {
  test('valid paper has no errors', () => {
    expect(validatePaper(paper())).toEqual([]);
  });

  test('question marks must equal the sum of part marks', () => {
    const p = paper(); p.questions[0].parts[0].marks = 3; p.questions[0].markScheme[0].marks = 3;
    expect(validatePaper(p).join('\n')).toContain('Q1: parts 3 != question 2');
  });

  test('paper total must equal meta.maxMarks', () => {
    const p = paper(); p.questions[0].marks = 1; p.questions[0].parts[0].marks = 1; p.questions[0].markScheme[0].marks = 1;
    expect(validatePaper(p).join('\n')).toContain('total 4 != 5');
  });

  test('mark scheme rows for a part must add up to the part marks', () => {
    const p = paper(); p.questions[1].markScheme[1].marks = 1;
    expect(validatePaper(p).join('\n')).toContain('Q2(b): scheme 1 != 2');
  });

  test('mark codes must belong to the board', () => {
    const p = paper(); p.questions[1].markScheme[1].guidance = 'R1 for reasoning';
    expect(validatePaper(p).join('\n')).toContain('Q2: code R1 not used by cambridge-igcse');
  });

  test('non-calculator papers flag rounded decimals without an exact form', () => {
    const p = paper(); p.questions[1].parts[0].answer = { kind: 'number', value: 6.08, sf: 3 };
    expect(validatePaper(p).join('\n')).toContain('needs a calculator');
    p.questions[1].parts[0].answer = { kind: 'number', value: 6.08, sf: 3, exact: '\\sqrt{37}' };
    expect(validatePaper(p)).toEqual([]);
  });

  test('question numbers run 1..n', () => {
    const p = paper(); p.questions[1].number = 3;
    expect(validatePaper(p).join('\n')).toContain('question numbers');
  });
});
