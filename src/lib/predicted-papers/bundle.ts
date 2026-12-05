import { createHash } from 'node:crypto';
import type { BundledPaper } from './catalog';
import type { PredictedPaper } from './types';

/** The JSON the site serves for one paper: meta + questions with diagram SVGs inlined. The receipt stays offline. */
export function bundlePaper(paper: PredictedPaper, svgFor: (diagram: string) => string): BundledPaper {
  return {
    meta: paper.meta,
    questions: paper.questions.map(({ diagram, ...q }) => ({ ...q, diagramSvg: diagram ? svgFor(diagram) : null })),
  };
}

/** Stable serialisation: the uploaded bytes and the manifest hash come from this one string. */
export const bundleText = (bundle: BundledPaper) => `${JSON.stringify(bundle)}\n`;

export const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

/** Marks per topic, largest first (ties by name). */
export function topicMarks(paper: { questions: { topic: string; marks: number }[] }): { topic: string; marks: number }[] {
  const marks = new Map<string, number>();
  for (const q of paper.questions) marks.set(q.topic, (marks.get(q.topic) ?? 0) + q.marks);
  return [...marks].map(([topic, m]) => ({ topic, marks: m })).sort((a, b) => b.marks - a.marks || a.topic.localeCompare(b.topic));
}
