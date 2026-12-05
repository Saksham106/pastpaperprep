/**
 * IB Diploma points and award rules, from the IB's published Diploma Programme regulations (source in IB_RULES_SOURCE).
 * Rules only: no grade boundaries, no IB content. The embed at /embed/ib-points runs the same table and checks
 * (its script is tested against this module).
 */

export type IbLevel = "HL" | "SL";
export type CoreGrade = "A" | "B" | "C" | "D" | "E";
export type IbSubject = { level: IbLevel; grade: number };
export type IbInput = { subjects: readonly IbSubject[]; ee: CoreGrade; tok: CoreGrade; cas: boolean };

export const CORE_GRADES: readonly CoreGrade[] = ["A", "B", "C", "D", "E"];

/** Bonus points for the Extended Essay (rows) and Theory of Knowledge (columns). null: an E is a failing condition. */
export const BONUS_MATRIX: Readonly<Record<CoreGrade, Readonly<Record<CoreGrade, number | null>>>> = {
  A: { A: 3, B: 3, C: 2, D: 2, E: null },
  B: { A: 3, B: 2, C: 2, D: 1, E: null },
  C: { A: 2, B: 2, C: 1, D: 0, E: null },
  D: { A: 2, B: 1, C: 0, D: 0, E: null },
  E: { A: null, B: null, C: null, D: null, E: null },
};

export type IbCheck = { id: string; label: string; ok: boolean };
export type IbResult = { subjectPoints: number; bonus: number; total: number; awarded: boolean; checks: readonly IbCheck[] };

export function ibDiplomaResult({ subjects, ee, tok, cas }: IbInput): IbResult {
  const grades = subjects.map(({ grade }) => grade);
  const subjectPoints = grades.reduce((sum, grade) => sum + grade, 0);
  const bonus = BONUS_MATRIX[ee][tok] ?? 0;
  const total = subjectPoints + bonus;
  const hl = subjects.filter(({ level }) => level === "HL").map(({ grade }) => grade).sort((a, b) => b - a);
  const sl = subjects.filter(({ level }) => level === "SL").map(({ grade }) => grade);
  // With four HL subjects, only the three highest HL grades count towards the HL minimum.
  const hlPoints = hl.slice(0, 3).reduce((sum, grade) => sum + grade, 0);
  const slPoints = sl.reduce((sum, grade) => sum + grade, 0);
  // Candidates registered for two SL subjects need 5 SL points instead of 9.
  const slMinimum = sl.length <= 2 ? 5 : 9;
  const checks: IbCheck[] = [
    // Diploma candidates take three or four subjects at HL; the rest at SL.
    { id: "levels", label: "Three or four subjects at HL", ok: hl.length === 3 || hl.length === 4 },
    { id: "points", label: "At least 24 points", ok: total >= 24 },
    { id: "core", label: "No E in the Extended Essay or TOK", ok: ee !== "E" && tok !== "E" },
    { id: "no-1", label: "No grade 1 in any subject", ok: !grades.includes(1) },
    { id: "twos", label: "No more than two grade 2s", ok: grades.filter((grade) => grade === 2).length <= 2 },
    { id: "threes", label: "No more than three grades of 3 or below", ok: grades.filter((grade) => grade <= 3).length <= 3 },
    { id: "hl", label: "At least 12 points across HL subjects", ok: hlPoints >= 12 },
    { id: "sl", label: `At least ${slMinimum} points across SL subjects`, ok: slPoints >= slMinimum },
    { id: "cas", label: "CAS requirements met", ok: cas },
  ];
  return { subjectPoints, bonus, total, awarded: checks.every(({ ok }) => ok), checks };
}
