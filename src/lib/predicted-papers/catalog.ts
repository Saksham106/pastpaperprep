import manifestJson from '@/data/predicted-papers/manifest.json';
import type { BankSlug } from '@/lib/banks';
import { getCatalogBanksForDisplay } from '@/lib/catalog';
import type { PaperSet, PredictedQuestion, PaperMeta } from './types';

/** Client-safe catalogue of predicted-paper subjects and the public manifest (structure only, never question text). */

export type PredictedSubject = {
  slug: 'igcse-maths-0580' | 'a-level-maths-9709' | 'ib-maths-aa-hl' | 'ib-maths-aa-sl';
  /** Bank whose plan unlocks the paid sets. */
  bankSlug: BankSlug;
  /** Short name for titles and cards. */
  name: string;
  /** Qualification line for breadcrumbs. */
  qualification: string;
  /** Who does not make or endorse these papers. */
  examBody: 'Cambridge' | 'the IB';
  session: 'May/June 2027' | 'May 2027';
  freePaper: string;
};

export const PREDICTED_SUBJECTS: readonly PredictedSubject[] = [
  { slug: 'igcse-maths-0580', bankSlug: 'igcse', name: 'IGCSE Maths 0580', qualification: 'Cambridge IGCSE', examBody: 'Cambridge', session: 'May/June 2027', freePaper: 'paper-2-set-a' },
  { slug: 'a-level-maths-9709', bankSlug: 'a-level-maths-9709', name: 'A Level Maths 9709', qualification: 'Cambridge International A Level', examBody: 'Cambridge', session: 'May/June 2027', freePaper: 'paper-1-set-a' },
  { slug: 'ib-maths-aa-hl', bankSlug: 'ib-hl', name: 'IB Maths AA HL', qualification: 'IB Diploma', examBody: 'the IB', session: 'May 2027', freePaper: 'paper-1-set-a' },
  { slug: 'ib-maths-aa-sl', bankSlug: 'ib-sl', name: 'IB Maths AA SL', qualification: 'IB Diploma', examBody: 'the IB', session: 'May 2027', freePaper: 'paper-1-set-a' },
];

export type ManifestPaper = {
  slug: string;
  paper: number;
  set: PaperSet;
  title: string;
  durationMinutes: number;
  maxMarks: number;
  calculator: boolean;
  questions: number;
  /** Marks per topic in this paper, largest first. */
  topics: { topic: string; marks: number }[];
  /** sha256 of the bundled JSON (what the site loads); versions saved attempts and checks private loads. */
  sha256: string;
  free: boolean;
  /** Paid papers are published once uploaded to private storage. */
  published: boolean;
};

/** "What Paper N usually tests": per topic, how many of the recent real papers set it and its mean marks when set. */
export type UsualTopics = { papers: number; from: number; to: number; topics: { topic: string; papers: number; marks: number }[] };

export type ManifestSubject = { slug: PredictedSubject['slug']; papers: ManifestPaper[]; usual: Record<string, UsualTopics> };
export type PredictedManifest = { subjects: ManifestSubject[] };

/** A paper as the site serves it: the assembled paper with each diagram's SVG inlined. */
export type BundledQuestion = Omit<PredictedQuestion, 'diagram'> & { diagramSvg: string | null };
export type BundledPaper = { meta: PaperMeta; questions: BundledQuestion[] };

/** Written by build-manifest.mts with `satisfies PredictedManifest`; JSON inference only sees a union of literal shapes. */
const manifest = manifestJson as unknown as PredictedManifest;
export const getManifest = () => manifest;

export const paperSlug = (paper: number, set: PaperSet) => `paper-${paper}-set-${set.toLowerCase()}`;

export function getSubject(slug: string): PredictedSubject | undefined {
  return PREDICTED_SUBJECTS.find(s => s.slug === slug);
}

export function getManifestSubject(slug: string, from: PredictedManifest = manifest): ManifestSubject | undefined {
  return from.subjects.find(s => s.slug === slug);
}

export function getPaperEntry(subject: string, slug: string, from: PredictedManifest = manifest): ManifestPaper | undefined {
  return getManifestSubject(subject, from)?.papers.find(p => p.slug === slug);
}

type Env = Record<string, string | undefined>;

/** Subjects that have at least one published paper and whose bank is displayed (release gates apply), in catalogue order. */
export function listedSubjects(from: PredictedManifest = manifest, environment: Env = process.env): PredictedSubject[] {
  const displayed = new Set<string>(getCatalogBanksForDisplay(environment).map(b => b.slug));
  return PREDICTED_SUBJECTS.filter(s => displayed.has(s.bankSlug) && getManifestSubject(s.slug, from)?.papers.some(p => p.published));
}

/** The listed predicted-papers subject for a question bank, if it has one. */
export function predictedSubjectForBank(bankSlug: string, from: PredictedManifest = manifest, environment: Env = process.env): PredictedSubject | undefined {
  return listedSubjects(from, environment).find(s => s.bankSlug === bankSlug);
}

/** The real paper's front-cover rules (calculator, working, accuracy) and its formula sheet, shown and printed with the paper. */
export type FrontCover = { instructions: string[]; formulaSheet?: { label: string; href: string } };

const CAMBRIDGE_3SF = 'Give non-exact numerical answers correct to 3 significant figures, or 1 decimal place for angles in degrees, unless a different level of accuracy is specified in the question.';
const IB_ACCURACY = 'Unless otherwise stated in the question, all numerical answers should be given exactly or correct to three significant figures.';

export function frontCover(subject: PredictedSubject['slug'], calculator: boolean): FrontCover {
  switch (subject) {
    case 'igcse-maths-0580':
      return {
        instructions: calculator
          ? ['Answer all questions.', 'You should use a calculator where appropriate.', 'You must show all necessary working clearly.', CAMBRIDGE_3SF, 'For π, use either your calculator value or 3.142.']
          : ['Answer all questions.', 'Calculators must not be used in this paper.', 'You must show all necessary working clearly.'],
        // The 0580 list of formulas is printed on page 2 of every Extended paper from 2025.
        formulaSheet: { label: 'List of formulas', href: 'https://www.cambridgeinternational.org/Images/663664-2025-specimen-paper-2.pdf#page=2' },
      };
    case 'a-level-maths-9709':
      return {
        instructions: ['Answer all questions.', 'You should use a calculator where appropriate.', 'You must show all necessary working clearly; no marks will be given for unsupported answers from a calculator.', CAMBRIDGE_3SF],
        formulaSheet: { label: 'List of formulae (MF19)', href: 'https://www.cambridgeinternational.org/Images/737429-list-of-formulae-and-statistical-tables-2025.pdf' },
      };
    case 'ib-maths-aa-hl':
    case 'ib-maths-aa-sl':
      return {
        instructions: [
          calculator ? 'A graphic display calculator is required for this paper.' : 'You are not permitted access to any calculator for this paper.',
          'Section A: answer all questions. Section B: answer all questions.',
          'Full marks are not necessarily awarded for a correct answer with no working; show your working.',
          IB_ACCURACY,
          'A clean copy of the mathematics: analysis and approaches formula booklet is required for this paper.',
        ],
      };
  }
}

export const disclaimer =(subject: PredictedSubject) =>
  `Predicted papers are practice papers based on past-paper patterns. They are not the real 2027 papers and are not made or endorsed by ${subject.examBody}.`;

export const durationLabel = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h} hour${h > 1 ? 's' : ''}` : '', m ? `${m} min` : ''].filter(Boolean).join(' ');
};

/** Sitemap paths: the hub, each listed subject and its free paper (paid paper pages are indexable but thin, so left out). */
export function predictedPaperSitemapPaths(from: PredictedManifest = manifest, environment: Env = process.env): string[] {
  const subjects = listedSubjects(from, environment);
  if (!subjects.length) return [];
  return ['/predicted-papers', ...subjects.flatMap(s => [
    `/predicted-papers/${s.slug}`,
    ...getManifestSubject(s.slug, from)!.papers.filter(p => p.free && p.published).map(p => `/predicted-papers/${s.slug}/${p.slug}`),
  ])];
}
