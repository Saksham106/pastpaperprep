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
  /** Component code the assessment-structure table uses for this paper ("22" for Cambridge variant 2, "P1" for IB). */
  officialComponent: (paper: number) => string;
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
  officialComponent: paper => `${paper}2`,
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

type Raw9709 = {
  heldQuestionIds?: string[];
  questions: Array<{ id: string; paperId: string; paper: number; component: string; year: number; number: number | string; marks: number | null; primaryTopic: string; accessibleText?: string; questionImages?: string[]; markschemeImages?: string[] }>;
};

/** 9709 is tagged by syllabus topic only, so topic and subtopic are the same. Crops live in the segmentation assets as <paperId>/<kind>/<file>. */
const aLevel9709: BankSource = {
  key: 'a-level-maths-9709',
  bankSlug: 'a-level-maths-9709',
  board: 'cambridge-a-level',
  subject: 'Cambridge International AS & A Level Mathematics 9709',
  dataFile: 'src/data/production/a-level-maths-9709.json',
  route: null,
  papers: [1, 3],
  calculator: () => true,
  officialComponent: paper => `${paper}2`,
  rows() {
    const data = JSON.parse(readFileSync(this.dataFile, 'utf8')) as Raw9709;
    const held = new Set(data.heldQuestionIds ?? []);
    return data.questions
      .filter(q => !held.has(q.id) && q.marks !== null)
      .map(q => ({
        id: q.id, paperId: q.paperId, paper: Number(q.paper), component: String(q.component), year: Number(q.year), number: Number(q.number), marks: Number(q.marks),
        topic: q.primaryTopic, subtopic: q.primaryTopic, text: q.accessibleText ?? '',
        questionImages: q.questionImages ?? [], markschemeImages: q.markschemeImages ?? [],
      }));
  },
  cropPath: image => {
    const [kind, paperId, file] = image.split('/');
    return path.join(ingestionDir('cambridge-a-level-mathematics-9709-topic-practice'), 'data/segmentation/full/assets', paperId, kind, file);
  },
};

type RawIb = {
  questions: Array<{ id: string; paper: number | string; year: number | string; number: number | string; marks: number | string | null; courseEra?: string; primaryTopic: string; skills?: string[]; accessibleText?: string; questionImages?: string[]; officialMarkscheme?: { images?: string[] } }>;
};

/** IB AA (2021+ course): paper id from the question id ("2026-may-tz1-p1-q1" → "ib-aa-hl-2026-may-tz1-p1"); subtopic = first skill tag. */
function ibAa(level: 'hl' | 'sl'): BankSource {
  return {
    key: `ib-maths-aa-${level}`,
    bankSlug: `ib-${level}`,
    board: 'ib',
    subject: `IB Mathematics: Analysis and Approaches ${level.toUpperCase()}`,
    dataFile: `src/data/raw/ib-${level}.json`,
    route: level.toUpperCase(),
    papers: [1, 2],
    calculator: paper => paper !== 1,
    officialComponent: paper => `P${paper}`,
    rows() {
      const data = JSON.parse(readFileSync(this.dataFile, 'utf8')) as RawIb;
      return data.questions
        .filter(q => q.marks !== null && q.marks !== '' && (level === 'sl' || q.courseEra === 'aa-hl') && Number(q.year) >= 2021)
        .map(q => ({
          id: q.id, paperId: `ib-aa-${level}-${q.id.replace(/-q\d+$/, '')}`, paper: Number(q.paper), component: String(q.paper), year: Number(q.year), number: Number(q.number), marks: Number(q.marks),
          topic: q.primaryTopic, subtopic: q.skills?.[0] ?? q.primaryTopic, text: q.accessibleText ?? '',
          questionImages: q.questionImages ?? [], markschemeImages: q.officialMarkscheme?.images ?? [],
        }));
    },
    cropPath: image => path.join(ingestionDir(level === 'hl' ? 'ib-maths-aa-hl-topic-practice' : 'ib-maths-aa-topic-finder-audit'), 'site', image),
  };
}

export const BANK_SOURCES: Partial<Record<BankKey, BankSource>> = {
  'igcse-maths-0580': igcse0580, 'a-level-maths-9709': aLevel9709, 'ib-maths-aa-hl': ibAa('hl'), 'ib-maths-aa-sl': ibAa('sl'),
};

export function bankSource(key: string): BankSource {
  const source = BANK_SOURCES[key as BankKey];
  if (!source) throw new Error(`No predicted-paper bank source for ${key}`);
  return source;
}
