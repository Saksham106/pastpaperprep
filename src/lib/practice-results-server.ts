import "server-only";
import { isPreviewQuestion } from "@/lib/access";
import { getBank, type BankSlug } from "@/lib/banks";
import { currentQuestionId } from "@/lib/question-id-aliases";
import { addDays, localDay, mainTopicOf, nextQuestionHref, progressTopics, weekStart, type PracticeRow } from "@/lib/practice-progress";
import { encodeSharedSet } from "@/lib/shared-question-set";
import { loadIndexQuestions } from "@/lib/practice-progress-server";
import type { MarkPoint } from "@/lib/helper/marking";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  latestResults, needsRetry, parseResultRow, resultKey, resultsBetween, rightRate, toQuestionResult, weakTopics,
  type Grade, type PracticeResultRow, type QuestionResult, type ResultSource, type WeakTopic,
} from "@/lib/practice-results";

const PAGE = 1000;
const MAX_PAGES = 20;
const COLUMNS = "bank_slug, question_id, topic, source, grade, marks_earned, marks_available, created_at";

type QueryResult<T> = PromiseLike<{ data: T[] | null; error: { message?: string } | null }>;
type Filter<T> = { eq(column: string, value: string): Filter<T>; gte(column: string, value: string): Filter<T>; order(column: string, options: { ascending: boolean }): { range(from: number, to: number): QueryResult<T> } };
/** The narrow slice of a Supabase client used here, so tests can stub it. */
export type ResultsReader = { from(table: "practice_results" | "practice_results_latest"): { select(columns: string): Filter<Record<string, unknown>> } };

const topicIndex = new Map<string, Promise<{ topics: string[]; byId: Map<string, Parameters<typeof mainTopicOf>[0]> }>>();

/** The question's main topic, as the bank page lists it; null when the index can't be read. */
export async function questionTopic(bank: BankSlug, questionId: string): Promise<string | null> {
  let entry = topicIndex.get(bank);
  if (!entry) {
    entry = loadIndexQuestions(bank).then((questions) => ({ topics: progressTopics(questions), byId: new Map(questions.map((question) => [question.id, question])) }));
    topicIndex.set(bank, entry);
    void entry.catch(() => { if (topicIndex.get(bank) === entry) topicIndex.delete(bank); });
  }
  try {
    const { topics, byId } = await entry;
    return mainTopicOf(byId.get(questionId), topics);
  } catch {
    return null;
  }
}

export type NewResult = {
  userId: string;
  bank: BankSlug;
  questionId: string;
  source: ResultSource;
  grade: Grade;
  marks?: { earned: number; available: number; points: MarkPoint[] };
};

/** Writes one result with the service role (students can't write results). False when it couldn't be saved. */
export async function recordPracticeResult(result: NewResult, rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ error: unknown }> = (name, args) => createAdminClient().rpc(name, args)): Promise<boolean> {
  try {
    const topic = await questionTopic(result.bank, result.questionId);
    const { error } = await rpc("record_practice_result", {
      p_user_id: result.userId,
      p_bank_slug: result.bank,
      p_question_id: result.questionId,
      p_topic: topic,
      p_source: result.source,
      p_grade: result.grade,
      p_marks_earned: result.marks?.earned ?? null,
      p_marks_available: result.marks?.available ?? null,
      p_mark_points: result.marks ? result.marks.points : null,
    });
    return !error;
  } catch {
    return false;
  }
}

type WriterRow = Record<string, unknown>;
type NewestQuery = { eq(column: string, value: string): NewestQuery; order(column: string, options: { ascending: boolean }): NewestQuery; limit(count: number): PromiseLike<{ data: WriterRow[] | null; error: unknown }> };
type DeleteQuery = PromiseLike<{ error: unknown }> & { eq(column: string, value: string | number): DeleteQuery };
/** The narrow slice of the service-role client used to clear a pick, so tests can stub it. */
export type ResultsWriter = { from(table: "practice_results"): { select(columns: string): NewestQuery; delete(): DeleteQuery } };

async function newestResult(client: ResultsWriter, { userId, bank, questionId }: { userId: string; bank: BankSlug; questionId: string }) {
  const { data, error } = await client.from("practice_results").select(`id, ${COLUMNS}`)
    .eq("user_id", userId).eq("bank_slug", bank).eq("question_id", questionId)
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(1);
  if (error || !data) throw new Error("read");
  const raw = data[0];
  const row = raw ? parseResultRow(raw) : null;
  return raw && row ? { id: Number(raw.id), row } : null;
}

/** The question's saved result now (with the stamp a clear needs), null when there is none; throws when it can't be read. */
export async function currentPracticeResult(
  target: { userId: string; bank: BankSlug; questionId: string },
  client: ResultsWriter = createAdminClient() as unknown as ResultsWriter,
): Promise<QuestionResult | null> {
  const current = await newestResult(client, target);
  return current ? toQuestionResult(current.row) : null;
}

/**
 * Takes back the student's own pick (tapping the selected Yes / Partly / No again). It goes only while it is still the
 * question's newest result with the grade and stamp the student's card showed, so a stale tab or a repeated request
 * changes nothing; a Pepper mark stays. Returns the result now shown (an older one, the newer one that was kept, or
 * null), or `ok: false` when it couldn't be read or changed.
 */
export async function clearPracticeResult(
  { userId, bank, questionId, grade, stamp }: { userId: string; bank: BankSlug; questionId: string; grade: Grade; stamp?: string },
  client: ResultsWriter = createAdminClient() as unknown as ResultsWriter,
): Promise<{ ok: boolean; result: QuestionResult | null }> {
  const target = { userId, bank, questionId };
  try {
    const current = await newestResult(client, target);
    if (!current) return { ok: true, result: null };
    if (!stamp || current.row.source !== "self" || current.row.grade !== grade || current.row.stamp !== stamp) return { ok: true, result: toQuestionResult(current.row) };
    // One statement, matched on the row's grade and time too: if a pick changed it in the meantime, nothing is deleted.
    const { error } = await client.from("practice_results").delete()
      .eq("id", current.id).eq("user_id", userId).eq("source", "self").eq("grade", grade).eq("created_at", stamp);
    if (error) return { ok: false, result: null };
    const after = await newestResult(client, target);
    return { ok: true, result: after ? toQuestionResult(after.row) : null };
  } catch {
    return { ok: false, result: null };
  }
}

async function readPages(query: () => Filter<Record<string, unknown>>): Promise<PracticeResultRow[] | null> {
  const rows: PracticeResultRow[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await query().order("created_at", { ascending: true }).range(page * PAGE, page * PAGE + PAGE - 1);
    if (error || !data) return null;
    for (const raw of data) {
      const row = parseResultRow(raw);
      if (!row || !getBank(row.bank)) continue;
      rows.push({ ...row, questionId: currentQuestionId(row.bank as BankSlug, row.questionId) });
    }
    if (data.length < PAGE) break;
  }
  return rows;
}

/** Every result for the account (oldest first), optionally since an ISO time; null when the read fails. */
export function loadPracticeResults(supabase: unknown, userId: string, { since }: { since?: string } = {}): Promise<PracticeResultRow[] | null> {
  const client = supabase as ResultsReader;
  return readPages(() => {
    const query = client.from("practice_results").select(COLUMNS).eq("user_id", userId);
    return since ? query.gte("created_at", since) : query;
  }).catch(() => null);
}

/** The latest result per question in one bank, for the explorer; null when the read fails. */
export async function loadBankResults(supabase: unknown, userId: string, bank: BankSlug): Promise<Record<string, QuestionResult> | null> {
  const rows = await readPages(() => (supabase as ResultsReader).from("practice_results_latest").select(COLUMNS).eq("user_id", userId).eq("bank_slug", bank)).catch(() => null);
  if (!rows) return null;
  const out: Record<string, QuestionResult> = {};
  for (const row of rows) out[row.questionId] = toQuestionResult(row);
  return out;
}

export type ProgressWeakTopic = WeakTopic & { bankName: string; href: string };
export type RecentPractice = { bank: string; questionId: string; label: string; topic: string | null; day: string; href: string; result?: QuestionResult };
export type ProgressResults = {
  /** Over this week's graded questions (latest result each); null when nothing was graded this week. */
  rightThisWeek: { rate: number; graded: number } | null;
  weak: ProgressWeakTopic[];
  recent: RecentPractice[];
};

/** The bank showing just this question (a one-question shared set); the bank itself when the id can't be shared. */
function oneQuestionHref(bank: string, questionId: string): string {
  try {
    return `/banks/${bank}?set=${encodeURIComponent(encodeSharedSet([questionId]))}`;
  } catch {
    return `/banks/${bank}`;
  }
}

/** How many recent questions /progress lists. */
export const RECENT_PRACTICE = 8;

/**
 * The results half of /progress: this week's share right, weakest topics (each with a retry link) and the latest
 * questions practised, labelled from the public bank index.
 */
export async function progressResults(
  results: readonly PracticeResultRow[],
  attempts: readonly PracticeRow[],
  { today, timeZone, includedBanks }: { today: string; timeZone: string; includedBanks?: readonly string[] },
): Promise<ProgressResults> {
  const latest = latestResults(results);
  const thisWeek = weekStart(today);
  const rightThisWeek = rightRate(latestResults(resultsBetween(results, thisWeek, addDays(thisWeek, 7), timeZone)).values());
  const free = (bank: string) => Boolean(includedBanks && !includedBanks.includes(bank));
  // The topic's history stays as graded, but Retry counts only questions the link can open now (free ones once a plan ends).
  const weak = weakTopics(latest.values()).flatMap((topic) => {
    const bank = getBank(topic.bank);
    if (!bank) return [];
    const canOpen = free(bank.slug) ? (id: string) => isPreviewQuestion(bank.slug, id) : () => true;
    let retry = 0;
    for (const row of latest.values()) {
      if (row.bank === topic.bank && row.topic === topic.topic && needsRetry(row) && canOpen(row.questionId)) retry += 1;
    }
    return [{ ...topic, retry, bankName: bank.shortName, href: nextQuestionHref(topic.bank, topic.topic, { free: free(topic.bank), retry: true }) }];
  });

  // The newest questions by their latest reveal or result.
  const lastSeen = new Map<string, { bank: string; questionId: string; at: Date }>();
  for (const row of [...attempts, ...results]) {
    const key = resultKey(row.bank, row.questionId);
    const current = lastSeen.get(key);
    if (!current || row.at > current.at) lastSeen.set(key, { bank: row.bank, questionId: row.questionId, at: row.at });
  }
  const newest = [...lastSeen.values()].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, RECENT_PRACTICE);
  const recent = (await Promise.all(newest.map(async (item): Promise<RecentPractice | null> => {
    const bank = getBank(item.bank);
    if (!bank) return null;
    const questions = await loadIndexQuestions(bank.slug).catch(() => null);
    const question = questions?.find((entry) => entry.id === item.questionId);
    if (!questions || !question) return null;
    const result = latest.get(resultKey(item.bank, item.questionId));
    return {
      bank: item.bank,
      questionId: item.questionId,
      label: `${question.year} ${question.session} · P${question.paper} Q${question.number}`,
      topic: (await questionTopic(bank.slug, item.questionId)) ?? null,
      day: localDay(item.at, timeZone),
      href: oneQuestionHref(item.bank, item.questionId),
      ...(result ? { result: toQuestionResult(result) } : {}),
    };
  }))).filter((item): item is RecentPractice => Boolean(item));
  return { rightThisWeek, weak, recent };
}
