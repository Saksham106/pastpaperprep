import { addDays, localDay, validTimeZone } from "@/lib/practice-progress";

/**
 * Practice results: how a student did on a question, from their own pick after revealing the answer or from Pepper's
 * mark. Browser-safe plain rules; the table is public.practice_results (append-only, newest result wins).
 */

export const GRADES = ["got", "partly", "missed"] as const;
export type Grade = (typeof GRADES)[number];
export type ResultSource = "self" | "pepper";

/** "Did you get it right?" Yes / Partly / No; the card badge then reads Right / Partly right / Wrong. */
export const GRADE_QUESTION = "Did you get it right?";
export const GRADE_LABELS: Readonly<Record<Grade, { button: string; badge: string }>> = {
  got: { button: "Yes", badge: "Right" },
  partly: { button: "Partly", badge: "Partly right" },
  missed: { button: "No", badge: "Wrong" },
};

export const isGrade = (value: unknown): value is Grade => typeof value === "string" && (GRADES as readonly string[]).includes(value);

/** Full marks = right, none = wrong, anything between = partly right. */
export function gradeFromMarks(earned: number, available: number): Grade {
  if (earned >= available) return "got";
  if (earned <= 0) return "missed";
  return "partly";
}

/**
 * What the explorer keeps per question: the latest result, with Pepper's marks when the latest came from Pepper.
 * `stamp` (own picks only) is the saved row's time exactly as the database returned it. Clearing a pick must name it
 * along with the grade, so an old tab or a repeated request can't take back a different pick.
 */
export type QuestionResult = { grade: Grade; source: ResultSource; earned?: number; available?: number; stamp?: string };

export type PracticeResultRow = {
  bank: string;
  questionId: string;
  topic: string | null;
  source: ResultSource;
  grade: Grade;
  marksEarned: number | null;
  marksAvailable: number | null;
  at: Date;
  /** `created_at` as the database returned it (full precision), when read from the database. */
  stamp?: string;
};

export const resultKey = (bank: string, questionId: string) => `${bank}:${questionId}`;

/** The newest result per question (by time; a later row wins a tie). */
export function latestResults(rows: readonly PracticeResultRow[]): Map<string, PracticeResultRow> {
  const latest = new Map<string, PracticeResultRow>();
  for (const row of rows) {
    const key = resultKey(row.bank, row.questionId);
    const current = latest.get(key);
    if (!current || row.at.getTime() >= current.at.getTime()) latest.set(key, row);
  }
  return latest;
}

export function toQuestionResult(row: Pick<PracticeResultRow, "grade" | "source" | "marksEarned" | "marksAvailable" | "stamp">): QuestionResult {
  if (row.source === "pepper" && row.marksAvailable) return { grade: row.grade, source: "pepper", earned: row.marksEarned ?? 0, available: row.marksAvailable };
  return row.source === "self" && row.stamp ? { grade: row.grade, source: "self", stamp: row.stamp } : { grade: row.grade, source: row.source };
}

/** Right = 1, partly = ½, wrong = 0; a Pepper mark counts as marks ÷ total. */
export function resultScore(row: Pick<PracticeResultRow, "grade" | "source" | "marksEarned" | "marksAvailable">): number {
  if (row.source === "pepper" && row.marksAvailable) return Math.min(1, Math.max(0, (row.marksEarned ?? 0) / row.marksAvailable));
  return row.grade === "got" ? 1 : row.grade === "partly" ? 0.5 : 0;
}

/** "To retry": the latest result is partly right or wrong. */
export const needsRetry = (result: Pick<QuestionResult, "grade"> | undefined) => Boolean(result && result.grade !== "got");

/** The badge text: Pepper's marks when the latest result is Pepper's, otherwise the grade. */
export function resultBadge(result: QuestionResult): string {
  return result.source === "pepper" && result.available ? `${formatMarks(result.earned ?? 0)} / ${result.available} · Pepper` : GRADE_LABELS[result.grade].badge;
}
export const formatMarks = (value: number) => Number.isInteger(value) ? String(value) : value.toFixed(1);

export type WeakTopic = {
  bank: string;
  topic: string;
  graded: number;
  /** Questions whose latest result is right. */
  right: number;
  /** 0–1 over the latest result per question. */
  score: number;
  /** Questions to retry (partly right or wrong). */
  retry: number;
  /** Set when every graded question in the topic was marked by Pepper: "Pepper 9 / 20". */
  pepper?: { earned: number; available: number };
};

/**
 * Topics to work on, weakest first: each question's latest result, topics with at least `minGraded` graded questions
 * scoring under `below`. Ties go to the topic with more to retry.
 */
export function weakTopics(latest: Iterable<PracticeResultRow>, { minGraded = 3, below = 0.7, limit = 5 }: { minGraded?: number; below?: number; limit?: number } = {}): WeakTopic[] {
  const topics = new Map<string, { bank: string; topic: string; graded: number; right: number; total: number; retry: number; pepperOnly: boolean; earned: number; available: number }>();
  for (const row of latest) {
    if (!row.topic) continue;
    const key = resultKey(row.bank, row.topic);
    const entry = topics.get(key) ?? { bank: row.bank, topic: row.topic, graded: 0, right: 0, total: 0, retry: 0, pepperOnly: true, earned: 0, available: 0 };
    entry.graded += 1;
    entry.total += resultScore(row);
    if (row.grade === "got") entry.right += 1; else entry.retry += 1;
    if (row.source === "pepper" && row.marksAvailable) {
      entry.earned += row.marksEarned ?? 0;
      entry.available += row.marksAvailable;
    } else entry.pepperOnly = false;
    topics.set(key, entry);
  }
  return [...topics.values()]
    .map((entry) => ({ ...entry, score: entry.total / entry.graded }))
    .filter((entry) => entry.graded >= minGraded && entry.score < below)
    .sort((a, b) => a.score - b.score || b.retry - a.retry || a.topic.localeCompare(b.topic))
    .slice(0, limit)
    .map(({ bank, topic, graded, right, score, retry, pepperOnly, earned, available }) => ({
      bank, topic, graded, right, score, retry, ...(pepperOnly ? { pepper: { earned, available } } : {}),
    }));
}

/** Share right over graded questions (latest result per question), or null when nothing was graded. */
export function rightRate(latest: Iterable<PracticeResultRow>): { rate: number; graded: number } | null {
  let graded = 0;
  let total = 0;
  for (const row of latest) {
    graded += 1;
    total += resultScore(row);
  }
  return graded ? { rate: total / graded, graded } : null;
}

/** Rows whose local day falls in [start, end) ("YYYY-MM-DD"). */
export function resultsBetween(rows: readonly PracticeResultRow[], start: string, end: string, timeZone = "UTC"): PracticeResultRow[] {
  const zone = validTimeZone(timeZone);
  return rows.filter((row) => {
    const day = localDay(row.at, zone);
    return day >= start && day < end;
  });
}

export type PracticeWeekBank = {
  bank: string;
  /** Questions revealed for the first time this week (public.attempts). */
  practised: number;
  graded: number;
  got: number;
  partly: number;
  missed: number;
  /** Pepper marks over questions whose latest result this week is Pepper's. */
  pepper: { earned: number; available: number };
  /** Up to 3, weakest first (at least 2 graded in the week, under 70%). */
  weakTopics: WeakTopic[];
};

/**
 * One student's week, per bank: for the weekly parent email. `weekStart` is the Monday ("YYYY-MM-DD") in `timeZone`;
 * results count each question's latest result within the week. Banks appear when anything was practised or graded.
 */
export function summarizePracticeWeek(
  results: readonly PracticeResultRow[],
  attempts: readonly { bank: string; questionId: string; at: Date }[],
  { weekStart, timeZone = "UTC" }: { weekStart: string; timeZone?: string },
): PracticeWeekBank[] {
  const zone = validTimeZone(timeZone);
  const end = addDays(weekStart, 7);
  const inWeek = (at: Date) => { const day = localDay(at, zone); return day >= weekStart && day < end; };
  const banks = new Map<string, PracticeWeekBank>();
  const bankEntry = (bank: string) => {
    let entry = banks.get(bank);
    if (!entry) {
      entry = { bank, practised: 0, graded: 0, got: 0, partly: 0, missed: 0, pepper: { earned: 0, available: 0 }, weakTopics: [] };
      banks.set(bank, entry);
    }
    return entry;
  };
  const practised = new Set<string>();
  for (const attempt of attempts) {
    if (!inWeek(attempt.at)) continue;
    const key = resultKey(attempt.bank, attempt.questionId);
    if (practised.has(key)) continue;
    practised.add(key);
    bankEntry(attempt.bank).practised += 1;
  }
  const latest = latestResults(results.filter((row) => inWeek(row.at)));
  for (const row of latest.values()) {
    const entry = bankEntry(row.bank);
    entry.graded += 1;
    entry[row.grade] += 1;
    if (row.source === "pepper" && row.marksAvailable) {
      entry.pepper.earned += row.marksEarned ?? 0;
      entry.pepper.available += row.marksAvailable;
    }
  }
  for (const entry of banks.values()) {
    entry.weakTopics = weakTopics([...latest.values()].filter((row) => row.bank === entry.bank), { minGraded: 2, limit: 3 });
  }
  return [...banks.values()].sort((a, b) => (b.practised + b.graded) - (a.practised + a.graded) || a.bank.localeCompare(b.bank));
}

/** Raw rows from public.practice_results to PracticeResultRow; anything malformed is dropped. */
export function parseResultRow(row: { bank_slug?: unknown; question_id?: unknown; topic?: unknown; source?: unknown; grade?: unknown; marks_earned?: unknown; marks_available?: unknown; created_at?: unknown }): PracticeResultRow | null {
  if (typeof row.bank_slug !== "string" || typeof row.question_id !== "string" || !isGrade(row.grade) || (row.source !== "self" && row.source !== "pepper") || typeof row.created_at !== "string") return null;
  const at = new Date(row.created_at);
  if (Number.isNaN(at.getTime())) return null;
  const number = (value: unknown) => value === null || value === undefined ? null : Number.isFinite(Number(value)) ? Number(value) : null;
  return {
    bank: row.bank_slug,
    questionId: row.question_id,
    topic: typeof row.topic === "string" && row.topic ? row.topic : null,
    source: row.source,
    grade: row.grade,
    marksEarned: number(row.marks_earned),
    marksAvailable: number(row.marks_available),
    at,
    stamp: row.created_at,
  };
}

/** Sent by Pepper's panel when a mark is saved, so the question's card shows it at once. */
export const RESULT_SAVED_EVENT = "ppp:practice-result";
export type ResultSavedDetail = { bank: string; questionId: string; result: QuestionResult };
