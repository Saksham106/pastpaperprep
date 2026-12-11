// Client-safe: the explanation JSON format and its runtime shape check. No availability data here.
/** `code` is a monospace block kept line for line: pseudocode, program code or a trace table. */
export type ExplanationStep = { text: string; math?: string; code?: string; marks: string[] };
export type ExplanationPart = {
  label: string;
  marks: number;
  approach: string;
  steps: ExplanationStep[];
  answer: string;
  mistake?: string;
  /** The exam board withdrew this part from the paper and awards it no marks; it keeps its printed marks and carries no codes. */
  withdrawn?: true;
  /**
   * An internal choice ("(c) … OR (c) …", CBSE): an alternative to the latest earlier part with the same label, worth
   * the same marks. Students answer one of them, so its marks are not added to the total.
   */
  or?: true;
};
export type Explanation = {
  schemaVersion: 1;
  bank: string;
  questionId: string;
  totalMarks: number;
  parts: ExplanationPart[];
};

// CBSE schemes award value points: "½", "1", "1½", "2" … (SPEC 11g).
const MARK_CODE = /^(\(?(M|A|R|B|N|SC|AG|E|C|P|S|G|L)\d*\)?( ?\(?dep\)?)?|✓|[1-9]\d?½?|½)$/;
// Cambridge papers number some sub-subparts, "(c)(ii) 1." and "2.", each with its own printed marks: label "c(ii)1";
// others letter them, "(b)(ii)(a)" and "(b)": label "b(ii)(a)". Older papers number parts with bare numerals, "(i)" and "(ii)", sometimes lettered below, "(ii)(a)": labels "ii", "ii(a)".
const LABEL = /^([a-z](\([ivx]+\)([1-9]|\([a-z]\))?)?|[ivx]+(\([a-z]\))?)?$/;
const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const onlyKeys = (value: Record<string, unknown>, allowed: string[]) => Object.keys(value).every((key) => allowed.includes(key));
const text = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const marks = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
/** A part may carry half marks when the paper prints them (CBSE: "(i) ½, (iii) 1½"); totals stay whole. */
const partMarks = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value * 2) && value >= 0;

/** Accept only complete, internally consistent published JSON for this question, not review drafts. */
export function parseExplanation(value: unknown, bank: string, questionId: string): Explanation | null {
  if (!record(value) || !onlyKeys(value, ["schemaVersion", "bank", "questionId", "totalMarks", "parts"])) return null;
  if (value.schemaVersion !== 1 || value.bank !== bank || value.questionId !== questionId
    || !marks(value.totalMarks) || !Array.isArray(value.parts) || value.parts.length === 0) return null;
  const labels = new Map<string, number>();
  let total = 0;
  for (const part of value.parts) {
    if (!record(part) || !onlyKeys(part, ["label", "marks", "approach", "steps", "answer", "mistake", "withdrawn", "or"])
      || (part.withdrawn !== undefined && part.withdrawn !== true)
      || (part.or !== undefined && (part.or !== true || part.withdrawn !== undefined))
      || typeof part.label !== "string" || !LABEL.test(part.label)
      || !partMarks(part.marks) || !text(part.approach) || !text(part.answer)
      || (part.mistake !== undefined && !text(part.mistake))
      || !Array.isArray(part.steps) || part.steps.length < 1 || part.steps.length > 10) return null;
    if (part.or) {
      // An alternative must follow the part it replaces and carry the same marks; it adds nothing to the total.
      if (labels.get(part.label) !== part.marks) return null;
    } else {
      if (labels.has(part.label)) return null;
      labels.set(part.label, part.marks);
      total += part.marks;
    }
    for (const step of part.steps) {
      if (!record(step) || !onlyKeys(step, ["text", "math", "code", "marks"]) || !text(step.text)
        || (step.math !== undefined && !text(step.math))
        || (step.code !== undefined && !text(step.code))
        || !Array.isArray(step.marks) || !step.marks.every((code) => typeof code === "string" && MARK_CODE.test(code))
        || (part.withdrawn && step.marks.length > 0)) return null;
    }
  }
  return total === value.totalMarks ? value as Explanation : null;
}
