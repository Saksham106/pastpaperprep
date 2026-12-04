import { describe, expect, it } from "vitest";
import { GRADE_THRESHOLDS, getGradeThresholds } from "@/lib/grade-thresholds";
import { calculatorSeries, igcseGrade } from "@/lib/grade-calculator/igcse";

describe("IGCSE grade calculator", () => {
  it("offers every threshold subject, with scoreable options in every series", () => {
    for (const subject of GRADE_THRESHOLDS) {
      const series = calculatorSeries(subject);
      expect(series.length, subject.subjectSlug).toBe(subject.tables.length);
      for (const { options } of series) expect(options.length).toBeGreaterThan(0);
    }
  });

  it("weights papers the way Cambridge does: rebuilt A and C option thresholds match the published ones", () => {
    let checked = 0;
    for (const subject of GRADE_THRESHOLDS) {
      for (const series of calculatorSeries(subject)) {
        const table = subject.tables.find((candidate) => candidate.code === series.code)!;
        const componentRow = (code: string) => table.components.rows.find((row) => row.component === `Component ${code}`)!;
        for (const option of series.options) {
          // A full-mark paper set always scores the option maximum.
          expect(option.papers.reduce((sum, paper) => sum + paper.maxMark * paper.factor, 0)).toBeCloseTo(option.maxMark, 6);
          for (const grade of ["A", "C"]) {
            const optionGrade = option.grades.find((entry) => entry.grade === grade || entry.grade === grade + grade);
            const column = table.components.headings.findIndex((heading) => heading === grade || heading === grade + grade);
            if (!optionGrade || column === -1) continue;
            const parts = option.papers.map((paper) => componentRow(paper.code).values[column]);
            if (parts.some((value) => value === null)) continue;
            const rebuilt = option.papers.reduce((sum, paper, at) => sum + parts[at]! * paper.factor, 0);
            expect(Math.abs(rebuilt - optionGrade.min), `${subject.subjectSlug} ${series.series} ${option.id} ${grade}`).toBeLessThanOrEqual(1.5);
            checked += 1;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(300);
  });

  it("scores Biology June 2026 Extended papers 21, 41, 51 with the weighted total", () => {
    const june = calculatorSeries(getGradeThresholds("igcse-biology-0610")!).find((series) => series.series === "June 2026")!;
    const option = june.options.find((candidate) => candidate.id === "21-41-51")!;
    expect(option.label).toBe("Extended · Papers 21, 41, 51");
    expect(option.papers.map((paper) => paper.factor)).toEqual([1.5, 1.25, 1]);
    // 33×1.5 + 61×1.25 + 29 = 154.75 → 155; A is 137, A* is 165.
    expect(igcseGrade(option, [33, 61, 29])).toEqual({ total: 155, maxMark: 200, grade: "A", next: { grade: "A*", marksShort: 10 } });
    expect(igcseGrade(option, [40, 80, 40])).toMatchObject({ total: 200, grade: "A*", next: null });
    expect(igcseGrade(option, [0, 0, 0])).toMatchObject({ grade: "U", next: { grade: option.grades.at(-1)!.grade } });
    // Marks above a paper's maximum are capped, not counted.
    expect(igcseGrade(option, [99, 99, 99]).total).toBe(200);
  });

  it("labels unweighted Maths options by route and leaves Core without A*", () => {
    const june = calculatorSeries(getGradeThresholds("igcse-maths-0580")!).find((series) => series.series === "June 2026")!;
    const core = june.options.find((option) => option.id === "11-31")!;
    expect(core.label).toBe("Core · Papers 11, 31");
    expect(core.papers.every((paper) => paper.factor === 1)).toBe(true);
    expect(core.grades[0].grade).toBe("C");
  });
});
