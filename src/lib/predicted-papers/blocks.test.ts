import { describe, expect, test } from 'vitest';
import { inlineRuns, toBlocks } from './blocks';

describe('toBlocks', () => {
  test('paragraphs split on blank lines; single newlines become line breaks', () => {
    expect(toBlocks('Solve the equations.\nYou must show all your working.\n\nGive your answer.')).toEqual([
      { kind: 'paragraph', lines: ['Solve the equations.', 'You must show all your working.'] },
      { kind: 'paragraph', lines: ['Give your answer.'] },
    ]);
  });

  test('display maths on its own line, also inside a paragraph', () => {
    expect(toBlocks('Solve.\n$$3x + 2y = 16$$\n$$5x - 4y = 1$$')).toEqual([
      { kind: 'paragraph', lines: ['Solve.'] },
      { kind: 'math', tex: '3x + 2y = 16' },
      { kind: 'math', tex: '5x - 4y = 1' },
    ]);
    expect(toBlocks('$$\n\\frac{a}{b}\n$$')).toEqual([{ kind: 'math', tex: '\\frac{a}{b}' }]);
  });

  test('pipe tables, skipping the separator row', () => {
    expect(toBlocks('| $x$ | 0 | 1 |\n|---|---|---|\n| $y$ | 3 | |')).toEqual([
      { kind: 'table', rows: [['$x$', '0', '1'], ['$y$', '3', '']] },
    ]);
  });

  test('numbered and bulleted lists', () => {
    expect(toBlocks('1. Double it.\n2. Add.\n\n- a\n- b')).toEqual([
      { kind: 'list', ordered: true, items: ['Double it.', 'Add.'] },
      { kind: 'list', ordered: false, items: ['a', 'b'] },
    ]);
  });

  test('empty text gives no blocks', () => {
    expect(toBlocks('')).toEqual([]);
    expect(toBlocks('  \n \n')).toEqual([]);
  });
});

describe('inlineRuns', () => {
  test('bold runs, maths kept intact', () => {
    expect(inlineRuns('Find **all** values of $x$.')).toEqual([
      { text: 'Find ', bold: false }, { text: 'all', bold: true }, { text: ' values of $x$.', bold: false },
    ]);
  });

  test('asterisks inside maths are not bold markers', () => {
    expect(inlineRuns('$a**b$ and **c**')).toEqual([{ text: '$a**b$ and ', bold: false }, { text: 'c', bold: true }]);
  });

  test('a lone dollar (currency) is escaped so the maths parser never sees an unclosed $', () => {
    expect(inlineRuns('It costs $5 each.')).toEqual([{ text: 'It costs \\$5 each.', bold: false }]);
    expect(inlineRuns('Pay $12 or $x + 1$')).toEqual([{ text: 'Pay \\$12 or $x + 1$', bold: false }]);
  });

  test('maths starting with a number stays maths when letters follow a space (only a plain price then a word is currency)', () => {
    // 0580 P2 Set A q11 and 9709 P1 Set A q2 rendered as literal text before.
    for (const text of ['$5x - c = ax + 3a$', '$2x^2 - 5x + 4 = kx - 2k - 6$, so $x^2 - (5 + k)x + 2k + 10 = 0$', '$3 \\angle AOB = 90°$']) {
      expect(inlineRuns(text), text).toEqual([{ text, bold: false }]);
    }
    expect(inlineRuns('$12 each and $5 more')).toEqual([{ text: '\\$12 each and \\$5 more', bold: false }]);
  });

  test('maths starting with a number and holding words in braces stays maths', () => {
    expect(inlineRuns('Area $48\\text{ cm}^2$ and $5 \\times 10$.')).toEqual([{ text: 'Area $48\\text{ cm}^2$ and $5 \\times 10$.', bold: false }]);
  });
});
