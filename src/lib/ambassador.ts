/** Student ambassador application: field options and form parsing, shared by the page and the action. */

export const AMBASSADOR_BOARDS = [
  { value: "igcse", label: "Cambridge IGCSE" },
  { value: "ib", label: "IB Diploma" },
  { value: "a_level", label: "Cambridge A Level" },
  { value: "cbse", label: "CBSE" },
  { value: "other", label: "Other" },
] as const;

export const AMBASSADOR_FIRST_EXAM_YEAR = 2026;
export const AMBASSADOR_LAST_EXAM_YEAR = 2034;
export const AMBASSADOR_PITCH_MIN = 20;
export const AMBASSADOR_PITCH_MAX = 600;

export type AmbassadorBoard = (typeof AMBASSADOR_BOARDS)[number]["value"];

export type AmbassadorApplication = {
  fullName: string;
  school: string;
  country: string;
  board: AmbassadorBoard;
  yearGroup: string;
  finalExamsYear: number;
  pitch: string;
  guardianOk: true;
};

export type AmbassadorStatus = "pending" | "accepted" | "declined";

const FIELD_LIMITS = { fullName: 80, school: 120, country: 60, board: 20, yearGroup: 40, finalExamsYear: 4, pitch: AMBASSADOR_PITCH_MAX + 50 } as const;
export type AmbassadorFormField = keyof typeof FIELD_LIMITS;
/** What the student typed, sent back with an error so React's post-action form reset keeps it. */
export type AmbassadorFormValues = Partial<Record<AmbassadorFormField, string>> & { guardianOk?: boolean };

/** The form is two steps; fields not listed here are on step 1. */
export const AMBASSADOR_STEP_TWO_FIELDS = ["pitch", "guardianOk"] as const;
export type AmbassadorStep = 1 | 2;
export type AmbassadorErrorField = AmbassadorFormField | "guardianOk";

/** Which step to show for an error: the failing field's step, or step 2 (where the send button is). */
export function ambassadorStepForField(field: AmbassadorErrorField | undefined): AmbassadorStep {
  return field && !(AMBASSADOR_STEP_TWO_FIELDS as readonly string[]).includes(field) ? 1 : 2;
}

export type AmbassadorFormState =
  | { status: "idle" }
  | { status: "error"; message: string; field?: AmbassadorErrorField; signedOut?: true; values?: AmbassadorFormValues }
  | { status: "submitted" }
  | { status: "already_applied" };

export const initialAmbassadorFormState: AmbassadorFormState = { status: "idle" };

export function ambassadorFormValues(form: FormData): AmbassadorFormValues {
  const values: AmbassadorFormValues = { guardianOk: form.get("guardianOk") === "on" };
  for (const [field, limit] of Object.entries(FIELD_LIMITS) as [AmbassadorFormField, number][]) {
    const value = form.get(field);
    if (typeof value === "string") values[field] = value.slice(0, limit);
  }
  return values;
}

const oneLine = (value: FormDataEntryValue | null) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "");
const lengthBetween = (value: string, min: number, max: number) => value.length >= min && value.length <= max;

/** Final exam years a student can pick, from this year (never before the first allowed year). */
export function ambassadorExamYears(now = new Date()): number[] {
  const first = Math.max(AMBASSADOR_FIRST_EXAM_YEAR, now.getUTCFullYear());
  const years: number[] = [];
  for (let year = first; year <= Math.min(first + 6, AMBASSADOR_LAST_EXAM_YEAR); year += 1) years.push(year);
  return years;
}

/** Validates the submitted form. The database repeats every check; this only gives a readable message. */
export function parseAmbassadorApplication(form: FormData): { ok: true; value: AmbassadorApplication } | { ok: false; message: string; field: AmbassadorErrorField } {
  const fullName = oneLine(form.get("fullName"));
  const school = oneLine(form.get("school"));
  const country = oneLine(form.get("country"));
  const board = oneLine(form.get("board"));
  const yearGroup = oneLine(form.get("yearGroup"));
  const finalExamsYearRaw = oneLine(form.get("finalExamsYear"));
  const pitchRaw = form.get("pitch");
  const pitch = typeof pitchRaw === "string" ? pitchRaw.trim() : "";
  const finalExamsYear = /^\d{4}$/.test(finalExamsYearRaw) ? Number(finalExamsYearRaw) : NaN;

  if (!lengthBetween(fullName, 2, 80)) return { ok: false, message: "Enter your name.", field: "fullName" };
  if (!lengthBetween(school, 2, 120)) return { ok: false, message: "Enter your school's name.", field: "school" };
  if (!lengthBetween(country, 2, 60)) return { ok: false, message: "Enter your country.", field: "country" };
  if (!AMBASSADOR_BOARDS.some(option => option.value === board)) return { ok: false, message: "Choose your course.", field: "board" };
  if (!lengthBetween(yearGroup, 1, 40)) return { ok: false, message: "Enter your year or grade.", field: "yearGroup" };
  if (!(finalExamsYear >= AMBASSADOR_FIRST_EXAM_YEAR && finalExamsYear <= AMBASSADOR_LAST_EXAM_YEAR)) return { ok: false, message: "Choose the year of your final exams.", field: "finalExamsYear" };
  if (pitch.length < AMBASSADOR_PITCH_MIN) return { ok: false, message: "Tell us a little more about how you'd spread the word.", field: "pitch" };
  if (pitch.length > AMBASSADOR_PITCH_MAX) return { ok: false, message: `Keep your answer under ${AMBASSADOR_PITCH_MAX} characters.`, field: "pitch" };
  if (form.get("guardianOk") !== "on") return { ok: false, message: "Tick the box to confirm your age.", field: "guardianOk" };

  return {
    ok: true,
    value: { fullName, school, country, board: board as AmbassadorBoard, yearGroup, finalExamsYear, pitch, guardianOk: true },
  };
}

export function isAmbassadorStatus(value: unknown): value is AmbassadorStatus {
  return value === "pending" || value === "accepted" || value === "declined";
}
