import type { BundledPaper } from './catalog';

/** A student's sitting of one predicted paper, kept in their browser only. */
export type AttemptStage = 'sitting' | 'marking' | 'results';
export type Attempt = {
  /** Paper version (manifest sha256); an attempt from another version is discarded. */
  sha: string;
  stage: AttemptStage;
  answers: Record<string, string>;
  /** Self-awarded marks per part key; absent = not marked yet. */
  marks: Record<string, number>;
};

export const attemptKey = (subject: string, slug: string) => `pp-predicted:${subject}/${slug}`;
export const partKey = (question: number, label: string) => `${question}:${label}`;
export const emptyAttempt = (sha: string): Attempt => ({ sha, stage: 'sitting', answers: {}, marks: {} });

/** Reads a saved attempt; anything malformed or from another paper version gives a fresh one. */
export function parseAttempt(raw: string | null, sha: string): Attempt {
  try {
    const value = raw ? JSON.parse(raw) as Partial<Attempt> : null;
    if (!value || value.sha !== sha || !['sitting', 'marking', 'results'].includes(value.stage as string)) return emptyAttempt(sha);
    const answers = Object.fromEntries(Object.entries(value.answers ?? {}).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
    const marks = Object.fromEntries(Object.entries(value.marks ?? {}).filter(([, v]) => Number.isInteger(v) && (v as number) >= 0)) as Record<string, number>;
    return { sha, stage: value.stage as AttemptStage, answers, marks };
  } catch {
    return emptyAttempt(sha);
  }
}

export type AttemptSummary = {
  scored: number;
  /** Marks available on the parts marked so far. */
  markedOf: number;
  max: number;
  questionsMarked: number;
  questions: number;
  /** Per topic: marks scored and available (marked parts only), lowest share first. */
  topics: { topic: string; scored: number; available: number }[];
};

export function summarise(paper: BundledPaper, attempt: Attempt): AttemptSummary {
  let scored = 0; let markedOf = 0; let questionsMarked = 0;
  const topics = new Map<string, { scored: number; available: number }>();
  for (const q of paper.questions) {
    let all = true;
    for (const part of q.parts) {
      const mark = attempt.marks[partKey(q.number, part.label)];
      if (mark === undefined) { all = false; continue; }
      const given = Math.min(mark, part.marks);
      scored += given; markedOf += part.marks;
      const t = topics.get(q.topic) ?? { scored: 0, available: 0 };
      topics.set(q.topic, { scored: t.scored + given, available: t.available + part.marks });
    }
    if (all) questionsMarked += 1;
  }
  return {
    scored, markedOf, max: paper.meta.maxMarks, questionsMarked, questions: paper.questions.length,
    topics: [...topics].map(([topic, t]) => ({ topic, ...t }))
      .sort((a, b) => a.scored / a.available - b.scored / b.available || b.available - a.available || a.topic.localeCompare(b.topic)),
  };
}

/** Score as a 10-point band for analytics ("60-69"); never the exact score. */
export function scoreBand(scored: number, max: number): string {
  const pct = max > 0 ? Math.min(100, Math.max(0, Math.floor((scored / max) * 100))) : 0;
  if (pct === 100) return '100';
  const low = Math.floor(pct / 10) * 10;
  return `${low}-${low + 9}`;
}
