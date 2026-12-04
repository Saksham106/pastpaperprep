import { existsSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { bankSource } from './bank-source';
import { ORIGINALITY_THRESHOLD, originality } from './originality';
import type { PredictedQuestion } from './types';

const source = bankSource('igcse-maths-0580');

const asQuestion = (stem: string, subtopic = 'Ratio, proportion and rates'): PredictedQuestion => ({
  number: 1, topic: 'Number', subtopics: [subtopic], stem, diagram: null, marks: 2,
  parts: [{ label: '', text: '', marks: 2, answer: { kind: 'number', value: 1 } }], markScheme: [], workedSolution: 'x',
});

describe.skipIf(!existsSync(source.dataFile))('originality against the 0580 bank', () => {
  const rows = source.rows();
  const real = rows.find(r => r.id === '0580-2025-june-42-q17')!;

  test('an untouched real question scores as a copy', () => {
    const result = originality(asQuestion(real.text, real.subtopic), rows);
    expect(result.score).toBeGreaterThanOrEqual(0.8);
    expect(result.closestId).toBe(real.id);
  });

  test('a lightly edited real question is still flagged', () => {
    const edited = real.text.replace(/\d+/, m => String(Number(m) + 1)).replace(/\b(the)\s+(\w+)/, '$2 $1');
    const result = originality(asQuestion(edited, real.subtopic), rows);
    expect(result.score).toBeGreaterThanOrEqual(ORIGINALITY_THRESHOLD);
  });

  test('short boilerplate questions are not flagged on wording alone', () => {
    const result = originality(asQuestion('Write 0.000 407 in standard form.', 'Standard form'), rows);
    expect(result.reasons).not.toContain('near-copy');
  });

  test('a lightly edited real question is flagged as a near-copy', () => {
    const edited = real.text.replace(/\d+/, m => String(Number(m) + 1));
    expect(originality(asQuestion(edited, real.subtopic), rows).reasons).toContain('near-copy');
  });

  test('standard exam phrasing alone is not a near-copy', () => {
    const fraction = originality(asQuestion('**Without using a calculator**, work out $3\\frac{1}{3} \\div 1\\frac{3}{5}$.\n\nYou must show all your working and give your answer as a mixed number in its simplest form.', 'Fractions, decimals and percentages'), rows);
    expect(fraction.reasons).not.toContain('near-copy');
    const circle = originality(asQuestion('$A$, $B$ and $C$ are points on the circle, centre $O$.\nAngle $ACB = 62°$.\n\nFind angle $OAB$.', 'Circle theorems'), rows);
    expect(circle.reasons).not.toContain('near-copy');
  });

  test('a short real question copied word for word is flagged even when most of its phrasing is common (review I3)', () => {
    const copy = rows.find(r => r.id === '0580-2026-june-23-q11')!;
    expect(originality(asQuestion(copy.text, copy.subtopic), rows).reasons).toContain('near-copy');
  });

  test('an original question passes', () => {
    const result = originality(asQuestion('A box contains red, blue and green pens in the ratio red : blue : green = 3 : 5 : 4.\nThere are 18 more blue pens than red pens.\nFind the number of green pens.'), rows);
    expect(result.score).toBeLessThan(ORIGINALITY_THRESHOLD);
    expect(result.reasons).not.toContain('same-numbers');
  });

  test('reusing a real question\'s numbers in the same subtopic is flagged', () => {
    const numbers = (real.text.replace(/\[\d+\]/g, '').replace(/^\s*\d+\s*/, '').match(/\d+(\.\d+)?/g) ?? []).slice(0, 40);
    expect(numbers.length).toBeGreaterThanOrEqual(3);
    const result = originality(asQuestion(`Completely new words around ${numbers.join(' then ')}.`, real.subtopic), rows);
    expect(result.reasons).toContain('same-numbers');
  });
});
