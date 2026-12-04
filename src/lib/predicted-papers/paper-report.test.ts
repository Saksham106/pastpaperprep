import { describe, expect, test } from 'vitest';
import type { BankRow } from './bank-source';
import { commandWords, hasVisual, paperReport, partCount } from './paper-report';

const row = (paperId: string, number: number, subtopic: string, marks: number, text: string): BankRow => ({
  id: `${paperId}-q${number}`, paperId, paper: 4, component: '42', year: Number(/-(\d{4})-/.exec(paperId)![1]), number, marks,
  topic: 'T', subtopic, text, questionImages: [], markschemeImages: [],
});

describe('question text features', () => {
  test('parts are counted from printed marks', () => {
    expect(partCount('3 (a) Find x. ..... [2] (b) Calculate y. ..... [3]')).toBe(2);
    expect(partCount('no marks printed')).toBe(1);
  });
  test('command words at sentence starts and after part labels', () => {
    expect(commandWords('5 (a) Calculate the area. [2] (b) Show that x = 3. [2] Work out y. [1]')).toEqual(['Calculate', 'Show that', 'Work out']);
    expect(commandWords('The farmer will find it hard.')).toEqual([]);
  });
  test('visuals come from the wording', () => {
    expect(hasVisual('NOT TO SCALE ABC is a triangle')).toBe(true);
    expect(hasVisual('Solve 3x = 9')).toBe(false);
  });
});

describe('paperReport', () => {
  const rows = [
    row('0580-2019-june-42', 1, 'Old topic', 4, 'Find x. [4]'),
    row('0580-2019-june-42', 2, 'Vectors', 6, 'Calculate a. [3] Find b. [3]'),
    row('0580-2024-june-42', 1, 'Vectors', 5, 'Find x. [5]'),
    row('0580-2024-june-42', 2, 'Sets', 5, 'Shade the Venn diagram. [5]'),
    row('0580-2025-june-42', 1, 'Vectors', 4, 'Find x. [4]'),
    row('0580-2025-june-42', 2, 'Sets', 6, 'NOT TO SCALE Calculate y. [6]'),
    row('0580-2026-march-42', 1, 'Sets', 5, 'Find x. [5]'),
    row('0580-2026-march-42', 2, 'Sets', 5, 'Work out y. [5]'),
  ];
  const report = paperReport(rows, 4, 2025, 2019);

  test('structure comes from current-syllabus papers only', () => {
    expect(report.structurePapers).toEqual(['0580-2026-march-42', '0580-2025-june-42']);
    expect(report.questions).toEqual({ min: 2, median: 2, max: 2 });
    expect(report.visualShare).toBe(0.25);
  });

  test('topic timing drops subtopics no longer set and marks usual topics missing from the latest series as due', () => {
    expect(report.frequencyPapers).toBe(4);
    expect(report.subtopics.map(s => s.subtopic)).not.toContain('Old topic');
    const vectors = report.subtopics.find(s => s.subtopic === 'Vectors')!;
    expect(vectors).toMatchObject({ rate: 0.75, recentRate: 0.5, lastSeen: '0580-2025-june-42', due: true });
    expect(report.subtopics.find(s => s.subtopic === 'Sets')!.due).toBe(false);
  });
});
