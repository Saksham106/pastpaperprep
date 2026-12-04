import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Board } from './types';

/** One real past-paper question, reduced to what the predicted-paper pipeline needs. */
export type BankRow = {
  id: string;
  paperId: string;
  paper: number;
  component: string;
  year: number;
  number: number;
  marks: number;
  topic: string;
  subtopic: string;
  text: string;
  questionImages: string[];
  markschemeImages: string[];
};

export type BankKey = 'igcse-maths-0580' | 'a-level-maths-9709' | 'ib-maths-aa-hl' | 'ib-maths-aa-sl';

export type BankSource = {
  key: BankKey;
  bankSlug: string;
  board: Board;
  subject: string;
  dataFile: string;
  route: string | null;
  /** Papers in scope, e.g. 0580 Extended Papers 2 and 4. */
  papers: readonly number[];
  calculator: (paper: number) => boolean;
  rows(): BankRow[];
  /** Absolute path of a question or mark-scheme crop in the local ingestion folder. */
  cropPath(image: string): string;
};

/** Finds a sibling ingestion folder by walking up from the working directory, so it works from the main checkout and from worktrees. */
export function ingestionDir(name: string, from = process.cwd()): string {
  for (let dir = path.resolve(from); ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, name);
    if (existsSync(candidate)) return candidate;
    if (path.dirname(dir) === dir) return path.join(path.resolve(from), '..', name);
  }
}

type Raw0580 = {
  excludedQuestionIds?: string[];
  questions: Array<{ id: string; paperId: string; paper: number; component: string; year: number; number: number; marks: number | null; primaryTopic: string; detailedSubtopics?: string[]; accessibleText?: string; questionImages?: string[]; markschemeImages?: string[] }>;
};

const igcse0580: BankSource = {
  key: 'igcse-maths-0580',
  bankSlug: 'igcse',
  board: 'cambridge-igcse',
  subject: 'Cambridge IGCSE Mathematics 0580',
  dataFile: 'src/data/raw/igcse.json',
  route: 'Extended',
  papers: [2, 4],
  calculator: paper => paper === 4,
  rows() {
    const data = JSON.parse(readFileSync(this.dataFile, 'utf8')) as Raw0580;
    const excluded = new Set(data.excludedQuestionIds ?? []);
    return data.questions
      .filter(q => !excluded.has(q.id) && q.marks !== null)
      .map(q => ({
        id: q.id, paperId: q.paperId, paper: q.paper, component: q.component, year: q.year, number: q.number, marks: q.marks as number,
        topic: q.primaryTopic, subtopic: q.detailedSubtopics?.[0] ?? q.primaryTopic, text: q.accessibleText ?? '',
        questionImages: q.questionImages ?? [], markschemeImages: q.markschemeImages ?? [],
      }));
  },
  cropPath: image => path.join(ingestionDir('igcse-0580-topic-practice'), 'site', image),
};

/** Banks with a resolver so far. 9709 and IB AA are added when those subjects are generated. */
export const BANK_SOURCES: Partial<Record<BankKey, BankSource>> = { 'igcse-maths-0580': igcse0580 };

export function bankSource(key: string): BankSource {
  const source = BANK_SOURCES[key as BankKey];
  if (!source) throw new Error(`No predicted-paper bank source for ${key}`);
  return source;
}
