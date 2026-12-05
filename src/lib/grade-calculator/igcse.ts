import type { SubjectThresholds } from "@/lib/grade-thresholds";

/**
 * Share of the weighted total for each paper number (the first digit of a component code), from each syllabus's
 * assessment overview (the same figures as `assessment-guides.ts`). Subjects missing here are unweighted: their option
 * maximum is the plain sum of the papers' marks. `igcse.test.ts` checks these weights against Cambridge's own tables by
 * rebuilding every option's A and C thresholds from its component thresholds.
 */
const PAPER_WEIGHTS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  "igcse-biology-0610": { 1: 0.3, 2: 0.3, 3: 0.5, 4: 0.5, 5: 0.2, 6: 0.2 },
  "igcse-chemistry-0620": { 1: 0.3, 2: 0.3, 3: 0.5, 4: 0.5, 5: 0.2, 6: 0.2 },
  "igcse-physics-0625": { 1: 0.3, 2: 0.3, 3: 0.5, 4: 0.5, 5: 0.2, 6: 0.2 },
  "igcse-coordinated-sciences-0654": { 1: 0.3, 2: 0.3, 3: 0.5, 4: 0.5, 5: 0.2, 6: 0.2 },
  "igcse-economics-0455": { 1: 0.3, 2: 0.7 },
};

const PAPER_KIND: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  science: { 1: "multiple choice", 2: "multiple choice", 3: "theory", 4: "theory", 5: "practical", 6: "alternative to practical" },
  "igcse-maths-0580": { 1: "non-calculator", 2: "non-calculator", 3: "calculator", 4: "calculator" },
  "igcse-additional-maths-0606": { 1: "non-calculator", 2: "calculator" },
  "igcse-economics-0455": { 1: "multiple choice", 2: "structured questions" },
};

export type CalculatorPaper = { code: string; label: string; maxMark: number; weight: number | null; factor: number };
export type CalculatorOption = {
  id: string;
  label: string;
  maxMark: number;
  papers: readonly CalculatorPaper[];
  /** Highest grade first; only grades this option can reach. */
  grades: readonly { grade: string; min: number }[];
};
export type CalculatorSeries = { code: string; series: string; sourceUrl: string; options: readonly CalculatorOption[] };

const kindOf = (subjectSlug: string, paper: string) =>
  (PAPER_WEIGHTS[subjectSlug] && subjectSlug !== "igcse-economics-0455" ? PAPER_KIND.science : PAPER_KIND[subjectSlug])?.[paper];

/** Every option of every series that the calculator can score: two or more papers, each with a known maximum and weight. */
export function calculatorSeries(data: SubjectThresholds): CalculatorSeries[] {
  const weights = PAPER_WEIGHTS[data.subjectSlug];
  return data.tables.map((table) => {
    const maxima = new Map(table.components.rows.map((row) => [row.component.replace(/^Component\s+/, ""), row.maxMark]));
    const options = table.options.rows.flatMap((row): CalculatorOption[] => {
      const codes = row.components.split(",").map((code) => code.trim()).filter(Boolean);
      if (codes.length < 2 || codes.some((code) => !maxima.has(code))) return [];
      const raw = codes.reduce((sum, code) => sum + maxima.get(code)!, 0);
      if (!weights && raw !== row.maxMark) return [];
      if (weights && codes.some((code) => weights[code[0]] === undefined)) return [];
      const papers = codes.map((code): CalculatorPaper => {
        const maxMark = maxima.get(code)!;
        const weight = weights ? weights[code[0]] : null;
        const kind = kindOf(data.subjectSlug, code[0]);
        return {
          code,
          label: `Paper ${code[0]} (variant ${code.slice(1)})${kind ? ` · ${kind}` : ""}`,
          maxMark,
          weight,
          factor: weight === null ? 1 : (weight * row.maxMark) / maxMark,
        };
      });
      const grades = table.options.headings.flatMap((grade, index) => {
        const min = row.values[index];
        return min === null || min === undefined ? [] : [{ grade, min }];
      });
      if (!grades.length) return [];
      const extended = row.values[0] !== null && row.values[0] !== undefined;
      const routed = Boolean(PAPER_WEIGHTS[data.subjectSlug]) || data.subjectSlug === "igcse-maths-0580";
      return [{
        id: codes.join("-"),
        label: `${routed ? `${extended ? "Extended" : "Core"} · ` : ""}Papers ${codes.join(", ")}`,
        maxMark: row.maxMark,
        papers,
        grades,
      }];
    });
    return { code: table.code, series: table.series, sourceUrl: table.sourceUrl, options };
  }).filter((series) => series.options.length > 0);
}

export type IgcseGradeResult = {
  total: number;
  maxMark: number;
  grade: string;
  next: { grade: string; marksShort: number } | null;
};

/** The weighted total Cambridge compares with the thresholds, rounded to a whole mark, and the grade it reaches. */
export function igcseGrade(option: CalculatorOption, marks: readonly number[]): IgcseGradeResult {
  const total = Math.round(option.papers.reduce((sum, paper, index) => {
    const mark = Math.min(Math.max(Number(marks[index]) || 0, 0), paper.maxMark);
    return sum + mark * paper.factor;
  }, 0));
  const reached = option.grades.findIndex(({ min }) => total >= min);
  const grade = reached === -1 ? "U" : option.grades[reached].grade;
  const target = reached === -1 ? option.grades.at(-1) : reached > 0 ? option.grades[reached - 1] : undefined;
  return { total, maxMark: option.maxMark, grade, next: target ? { grade: target.grade, marksShort: target.min - total } : null };
}
