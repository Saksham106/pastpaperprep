import { describe, expect, it } from "vitest";
import { BONUS_MATRIX, ibDiplomaResult, type IbSubject } from "@/lib/grade-calculator/ib";

const subjects = (grades: number[], hl = 3): IbSubject[] => grades.map((grade, index) => ({ level: index < hl ? "HL" : "SL", grade }));

describe("IB Diploma points", () => {
  it("adds six subjects and the EE/TOK bonus to a maximum of 45", () => {
    expect(ibDiplomaResult({ subjects: subjects([7, 7, 7, 7, 7, 7]), ee: "A", tok: "A", cas: true })).toMatchObject({ subjectPoints: 42, bonus: 3, total: 45, awarded: true });
    expect(ibDiplomaResult({ subjects: subjects([6, 5, 5, 6, 6, 5]), ee: "B", tok: "C", cas: true })).toMatchObject({ total: 35, bonus: 2, awarded: true });
  });

  it("matches the IB's published EE/TOK matrix (DP passing criteria page, updated 19 February 2026)", () => {
    expect(BONUS_MATRIX).toEqual({
      A: { A: 3, B: 3, C: 2, D: 2, E: null },
      B: { A: 3, B: 2, C: 2, D: 1, E: null },
      C: { A: 2, B: 2, C: 1, D: 0, E: null },
      D: { A: 2, B: 1, C: 0, D: 0, E: null },
      E: { A: null, B: null, C: null, D: null, E: null },
    });
  });

  it("uses a symmetric bonus matrix where any E scores nothing and fails", () => {
    for (const ee of ["A", "B", "C", "D"] as const) for (const tok of ["A", "B", "C", "D"] as const) expect(BONUS_MATRIX[ee][tok]).toBe(BONUS_MATRIX[tok][ee]);
    const result = ibDiplomaResult({ subjects: subjects([7, 7, 7, 7, 7, 7]), ee: "E", tok: "A", cas: true });
    expect(result).toMatchObject({ bonus: 0, total: 42, awarded: false });
    expect(result.checks.find((check) => check.id === "core")!.ok).toBe(false);
  });

  it("fails 24+ point totals that break a subject rule", () => {
    const failed = (grades: number[], hl = 3) => ibDiplomaResult({ subjects: subjects(grades, hl), ee: "C", tok: "C", cas: true }).checks.filter((check) => !check.ok).map((check) => check.id);
    expect(failed([7, 7, 7, 1, 6, 6])).toEqual(["no-1"]);
    expect(failed([7, 7, 7, 2, 2, 2])).toEqual(["twos", "sl"]);
    expect(failed([7, 6, 6, 3, 3, 3])).toEqual([]);
    expect(failed([7, 6, 6, 3, 3, 2])).toEqual(["sl"]);
    expect(failed([3, 3, 5, 7, 7, 7])).toEqual(["hl"]);
    expect(failed([3, 3, 3, 3, 7, 7])).toEqual(["threes", "hl"]);
  });

  it("counts the best three HL grades for candidates with four HL subjects", () => {
    const result = ibDiplomaResult({ subjects: subjects([2, 5, 4, 4, 6, 6], 4), ee: "C", tok: "C", cas: true });
    expect(result.checks.find((check) => check.id === "hl")!.ok).toBe(true);
    expect(result.checks.find((check) => check.id === "sl")!.label).toBe("At least 5 points across SL subjects");
  });

  it("needs three or four HL subjects", () => {
    const failed = (hl: number) => ibDiplomaResult({ subjects: subjects([7, 7, 7, 7, 7, 7], hl), ee: "A", tok: "A", cas: true }).checks.filter((check) => !check.ok).map((check) => check.id);
    expect(failed(2)).toEqual(["levels"]);
    expect(failed(3)).toEqual([]);
    expect(failed(4)).toEqual([]);
    expect(failed(5)).toEqual(["levels"]);
  });

  it("needs CAS", () => {
    expect(ibDiplomaResult({ subjects: subjects([7, 7, 7, 7, 7, 7]), ee: "A", tok: "A", cas: false }).awarded).toBe(false);
  });
});
