import "server-only";
import { cookies } from "next/headers";
import { getBank, type BankSlug } from "@/lib/banks";
import { courseToneForBank, type CourseTone } from "@/components/CourseIcon";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PUBLIC_BANK_INDEX_FILES } from "@/lib/bank-index-manifest";
import { publicMetadataToQuestion, type PublicBankIndex } from "@/lib/question-index";
import type { UnifiedQuestion } from "@/lib/questions";
import { currentQuestionId } from "@/lib/question-id-aliases";
import { isPreviewQuestion } from "@/lib/access";
import {
  continueTarget, mainTopicOf, progressTopics, summarizePractice, topicProgress, validTimeZone,
  type ContinueTarget, type PracticeRow, type PracticeSummary, type TopicProgress,
} from "@/lib/practice-progress";

/** Set by the browser (usePracticeTimeZone, on the dashboard strip and /progress) so weeks and days follow the student's clock; UTC until then. */
export const TIME_ZONE_COOKIE = "ppp-tz";
const PAGE = 1000;
/** A bound on one read; the heaviest account had 425 attempts on 2026-12-01. */
const MAX_PAGES = 20;

type QueryResult<T> = PromiseLike<{ data: T[] | null; error: { message?: string; code?: string } | null }>;
// The narrow slice of the Supabase client used here, so tests can stub it.
export type PracticeReader = {
  from(table: "attempts" | "practice_results"): { select(columns: string): { eq(column: string, value: string): { order(column: string, options: { ascending: boolean }): { range(from: number, to: number): QueryResult<{ bank_slug: string; question_id: string; created_at: string }> } } } };
};
export type PreferencesReader = {
  from(table: "practice_preferences"): { select(columns: string): { eq(column: string, value: string): { maybeSingle(): PromiseLike<{ data: PreferenceRow | null; error: { message?: string; code?: string } | null }> } } };
};
type PreferenceRow = { exam_month: string | null; exam_prompt_answered_at: string | null; streaks_enabled: boolean; suggestions_enabled: boolean };

export type PracticePreferences = {
  /** False when the preferences can't be read: nothing is asked or stored, and streaks and tips stay hidden. */
  available: boolean;
  examMonth: string | null;
  examAnswered: boolean;
  streaksOn: boolean;
  suggestionsOn: boolean;
};

export async function practiceTimeZone(): Promise<string> {
  try {
    return validTimeZone((await cookies()).get(TIME_ZONE_COOKIE)?.value);
  } catch {
    return "UTC";
  }
}

/** Whether the account has practised anything; any failure is "no" (it only decides whether to hold space). */
export async function hasAnyPractice(supabase: unknown, userId: string): Promise<boolean> {
  try {
    const { data, error } = await (supabase as { from(table: "attempts"): { select(columns: string): { eq(column: string, value: string): { limit(count: number): PromiseLike<{ data: unknown[] | null; error: unknown }> } } } })
      .from("attempts").select("question_id").eq("user_id", userId).limit(1);
    return !error && Array.isArray(data) && data.length > 0;
  } catch {
    return false;
  }
}

type PracticeTable = "attempts" | "practice_results";

/**
 * Every practised question for the account (read in pages), or null when the read fails. `attempts` holds each
 * question's first reveal; `practice_results` adds later visits (a Yes / Partly / No or a Pepper mark).
 */
export async function loadPracticeRows(supabase: PracticeReader, userId: string, table: PracticeTable = "attempts"): Promise<PracticeRow[] | null> {
  return (await readPracticeRows(supabase, userId, table)).rows;
}

/** The same read for server jobs: a failed read throws the database error, so the job can log its code. */
export async function loadPracticeRowsOrThrow(supabase: PracticeReader, userId: string, table: PracticeTable = "attempts"): Promise<PracticeRow[]> {
  const read = await readPracticeRows(supabase, userId, table);
  if (read.rows === null) throw read.error ?? new Error("Practice rows read returned no data");
  return read.rows;
}

async function readPracticeRows(supabase: PracticeReader, userId: string, table: PracticeTable): Promise<{ rows: PracticeRow[]; error?: undefined } | { rows: null; error: unknown }> {
  const rows: PracticeRow[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await supabase.from(table).select("bank_slug, question_id, created_at")
      .eq("user_id", userId).order("created_at", { ascending: true }).range(page * PAGE, page * PAGE + PAGE - 1);
    if (error || !data) return { rows: null, error };
    for (const row of data) {
      if (!getBank(row.bank_slug)) continue;
      rows.push({ bank: row.bank_slug, questionId: currentQuestionId(row.bank_slug, row.question_id), at: new Date(row.created_at) });
    }
    if (data.length < PAGE) break;
  }
  return { rows };
}

export async function loadPracticePreferences(supabase: PreferencesReader, userId: string): Promise<PracticePreferences> {
  // Unknown preferences never bring back a streak or tip the student may have turned off.
  const fallback: PracticePreferences = { available: false, examMonth: null, examAnswered: false, streaksOn: false, suggestionsOn: false };
  try {
    const { data, error } = await supabase.from("practice_preferences")
      .select("exam_month, exam_prompt_answered_at, streaks_enabled, suggestions_enabled").eq("user_id", userId).maybeSingle();
    if (error) return fallback;
    if (!data) return { available: true, examMonth: null, examAnswered: false, streaksOn: true, suggestionsOn: true };
    return {
      available: true,
      examMonth: data.exam_month ? data.exam_month.slice(0, 7) : null,
      examAnswered: Boolean(data.exam_prompt_answered_at || data.exam_month),
      streaksOn: data.streaks_enabled !== false,
      suggestionsOn: data.suggestions_enabled !== false,
    };
  } catch {
    return fallback;
  }
}

type IndexReader = (file: string) => Promise<string>;
// The explorer's own public index (traced for /dashboard and /progress in next.config.ts), never the full corpus:
// topic totals then match what the bank page lists, and the functions stay small.
const readIndex: IndexReader = (file) => readFile(join(process.cwd(), "public", "bank-index", file), "utf8");
const indexCache = new Map<string, Promise<UnifiedQuestion[]>>();

export function loadIndexQuestions(bank: BankSlug, read: IndexReader = readIndex): Promise<UnifiedQuestion[]> {
  const file = (PUBLIC_BANK_INDEX_FILES as Partial<Record<string, string>>)[bank];
  if (!file) return Promise.reject(new Error("No bank index"));
  const load = async () => {
    const index = JSON.parse(await read(file)) as PublicBankIndex;
    if (index.version !== 1 || index.bank !== bank || !Array.isArray(index.questions)) throw new Error("Bank index unavailable");
    return index.questions.map((question) => publicMetadataToQuestion(question, bank));
  };
  if (read !== readIndex) return load();
  let entry = indexCache.get(file);
  if (!entry) {
    entry = load();
    indexCache.set(file, entry);
    void entry.catch(() => { if (indexCache.get(file) === entry) indexCache.delete(file); });
  }
  return entry;
}

export type BankProgress = {
  bank: BankSlug;
  name: string;
  tone: CourseTone;
  practised: number;
  questionCount: number;
  topics: TopicProgress[];
  /** The topic of the last practised question in this bank. */
  lastTopic: string | null;
};

/** Per-topic progress for one bank, from its public question index. Null if the bank can't be read. */
export async function bankProgress(bankSlug: string, practisedIds: readonly string[]): Promise<BankProgress | null> {
  const bank = getBank(bankSlug);
  if (!bank) return null;
  try {
    const questions = await loadIndexQuestions(bank.slug);
    const practised = new Set(practisedIds);
    const topics = progressTopics(questions);
    const byId = new Map(questions.map((question) => [question.id, question]));
    const lastId = practisedIds.findLast((id) => byId.has(id));
    return {
      bank: bank.slug,
      name: bank.shortName,
      tone: courseToneForBank(bank),
      practised: questions.reduce((count, question) => count + (practised.has(question.id) ? 1 : 0), 0),
      questionCount: questions.length,
      topics: topicProgress(questions, topics, practised),
      lastTopic: mainTopicOf(lastId ? byId.get(lastId) : undefined, topics),
    };
  } catch {
    return null;
  }
}

/**
 * The main topic of the latest practised question the bank's public index still has (ids in latest-event order, as
 * Continue reads them). Null if the bank or question can't be read.
 */
export async function practisedTopic(bankSlug: string, practisedIds: readonly string[]): Promise<string | null> {
  const bank = getBank(bankSlug);
  if (!bank) return null;
  try {
    const questions = await loadIndexQuestions(bank.slug);
    const byId = new Map(questions.map((question) => [question.id, question]));
    const lastId = practisedIds.findLast((id) => byId.has(id));
    return mainTopicOf(lastId ? byId.get(lastId) : undefined, progressTopics(questions));
  } catch {
    return null;
  }
}

export type PracticeSnapshot = { summary: PracticeSummary; preferences: PracticePreferences; rows: PracticeRow[]; timeZone: string };

export async function loadPracticeSnapshot(supabase: unknown, userId: string): Promise<PracticeSnapshot | null> {
  const [rows, revisits, preferences, timeZone] = await Promise.all([
    loadPracticeRows(supabase as PracticeReader, userId),
    loadPracticeRows(supabase as PracticeReader, userId, "practice_results"),
    loadPracticePreferences(supabase as PreferencesReader, userId),
    practiceTimeZone(),
  ]);
  if (!rows) return null;
  // Graded revisits count toward this week and the streak; if they can't be read, first reveals still do.
  return { summary: summarizePractice([...rows, ...(revisits ?? [])], { timeZone }), preferences, rows, timeZone };
}

export type BankContinue = { bank: BankSlug; name: string; tone: CourseTone; free: boolean; target: ContinueTarget };

/**
 * "Continue" for one bank, counted over what this student can open: every question when the bank is in their plan,
 * otherwise its free questions. Null if the bank can't be read.
 */
export async function bankContinue(bankSlug: string, practisedIds: readonly string[], included: boolean): Promise<BankContinue | null> {
  const bank = getBank(bankSlug);
  if (!bank) return null;
  try {
    const questions = await loadIndexQuestions(bank.slug);
    const canOpen = included ? () => true : (id: string) => isPreviewQuestion(bank.slug, id);
    return {
      bank: bank.slug,
      name: bank.shortName,
      tone: courseToneForBank(bank),
      free: !included,
      target: continueTarget(bank.slug, questions, progressTopics(questions), practisedIds, canOpen),
    };
  } catch {
    return null;
  }
}
