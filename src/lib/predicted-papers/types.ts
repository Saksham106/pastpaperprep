/** Predicted papers: original AI-written practice papers in a real paper's style.
 * Text fields (stem, text, answer, guidance, workedSolution) are Markdown with LaTeX in `$…$`.
 * A question without parts has one part with `label: ''`. */

export type Board = 'cambridge-igcse' | 'cambridge-a-level' | 'ib';

export type AnswerSpec =
  | { kind: 'number'; value: number; sf?: number; dp?: number; unit?: string; exact?: string }
  | { kind: 'exact'; value: string }
  | { kind: 'expression'; value: string }
  | { kind: 'set'; values: string[] }
  | { kind: 'show' }
  | { kind: 'drawing' };

export type MarkRow = { part: string; answer: string; marks: number; guidance: string };

export type QuestionPart = { label: string; text: string; marks: number; answer: AnswerSpec };

export type PredictedQuestion = {
  number: number;
  topic: string;
  subtopics: string[];
  stem: string;
  diagram: string | null;
  parts: QuestionPart[];
  marks: number;
  markScheme: MarkRow[];
  workedSolution: string;
};

export type PaperSet = 'A' | 'B' | 'C';

export type PaperMeta = {
  bankSlug: string;
  board: Board;
  subject: string;
  paper: number;
  component: string;
  route: string | null;
  set: PaperSet;
  session: 'May/June 2027' | 'May 2027';
  durationMinutes: number;
  maxMarks: number;
  calculator: boolean;
  title: string;
};

export type QuestionGate = { solveRounds: number; agreed: boolean; audit: 'pass' | 'fixed'; originality: number };

export type Receipt = {
  blueprintSeed: string;
  models: { writer: string; solver: string; audit: string };
  gates: Record<number, QuestionGate>;
};

export type PredictedPaper = { meta: PaperMeta; questions: PredictedQuestion[]; receipt: Receipt };
