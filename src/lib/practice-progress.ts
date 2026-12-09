import { isMainTopic, STATUS_TOPIC } from "@/lib/question-filter";
import { getTopicOptions } from "@/lib/taxonomy-router";
import { getMathsPickerTopics, isCleanMathsBank } from "@/lib/maths-picker";
import type { UnifiedQuestion } from "@/lib/questions";
import { matchesCourseRoute, routeConfigFor, type CourseRouteSelection } from "@/lib/course-route";

/**
 * Practice progress from plain rules over `attempts` (a revealed answer = "practised", never "correct").
 * Browser-safe: no server imports. No AI and no credits.
 */

/** A week counts towards the streak once this many questions are practised in it (Monday–Sunday, local time). */
export const WEEK_TARGET = 5;
/** Counted weeks in a row that earn one streak freeze, and how many can be held. */
export const FREEZE_EVERY = 4;
export const MAX_FREEZES = 2;
/** Weeks kept for the heat map (a little over a year, so the grid starts on a Monday). */
export const HEATMAP_WEEKS = 53;
/** A dismissed suggestion of one kind stays away this long. */
export const SUGGESTION_SNOOZE_DAYS = 7;
const DAY_MS = 86_400_000;

export type PracticeRow = { bank: string; questionId: string; at: Date };

export type PracticeSummary = {
  total: number;
  /** Questions practised per local day ("YYYY-MM-DD"), for the heat map window only. */
  perDay: Record<string, number>;
  /** All time: days with any practice, and the busiest day (earliest on a tie). */
  activeDays: number;
  bestDay: { day: string; count: number } | null;
  /** Oldest first; the last entry is the current week. */
  weeks: { start: string; count: number }[];
  /** Consecutive counted weeks ending last week (a frozen week keeps it going), plus this week once it counts. */
  streak: number;
  /** Streak freezes held now: one per FREEZE_EVERY counted weeks in a row, up to MAX_FREEZES. */
  freezes: number;
  /** Week starts a freeze covered (fewer than WEEK_TARGET questions, streak kept). */
  frozenWeeks: string[];
  best: number;
  /** The streak that ended before last week, when last week didn't count (for "new week, new streak"). */
  brokenStreak: number;
  thisWeek: number;
  today: string;
  /** 0 = Monday … 6 = Sunday, local. */
  weekday: number;
  daysSinceLast: number | null;
  last: { bank: string; questionId: string; day: string } | null;
  /**
   * Banks by most recent practice. `questionIds` lists each practised question once, ordered by its latest event (a
   * graded revisit moves it to the end), so the last one is where the student most recently was.
   */
  banks: { bank: string; count: number; lastDay: string; lastAt: number; questionIds: string[] }[];
  /** Local day each count milestone was reached. */
  reachedTotals: Record<number, string>;
  /** Week start when each streak length was first reached. */
  reachedStreaks: Record<number, string>;
};

export function validTimeZone(value: string | undefined | null): string {
  if (!value || value.length > 64) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return "UTC";
  }
}

const dayFormatters = new Map<string, Intl.DateTimeFormat>();
/** The local calendar day ("YYYY-MM-DD") of an instant in a time zone. */
export function localDay(at: Date, timeZone: string): string {
  let formatter = dayFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    dayFormatters.set(timeZone, formatter);
  }
  return formatter.format(at);
}

const toUtc = (day: string) => Date.parse(`${day}T00:00:00Z`);
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (day: string, days: number) => fromUtc(toUtc(day) + days * DAY_MS);
export const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
/** 0 = Monday … 6 = Sunday. */
export const weekdayOf = (day: string) => (new Date(toUtc(day)).getUTCDay() + 6) % 7;
export const weekStart = (day: string) => addDays(day, -weekdayOf(day));

/**
 * Rows are practice events: a question's first reveal, plus later results (Yes / Partly / No or a Pepper mark), so
 * going back to an old question counts. A question counts once in the all-time total and banks (its first event), and
 * once per day and per week for the heat map, this week and the streak.
 */
export function summarizePractice(rows: readonly PracticeRow[], { now = new Date(), timeZone = "UTC" }: { now?: Date; timeZone?: string } = {}): PracticeSummary {
  const zone = validTimeZone(timeZone);
  const today = localDay(now, zone);
  const thisWeekStart = weekStart(today);
  const firstWeek = addDays(thisWeekStart, -7 * (HEATMAP_WEEKS - 1));
  const sorted = [...rows].sort((a, b) => a.at.getTime() - b.at.getTime());

  const perDay: Record<string, number> = {};
  const allDays = new Map<string, number>();
  const perWeek = new Map<string, number>();
  const banks = new Map<string, Omit<PracticeSummary["banks"][number], "questionIds"> & { ids: Set<string> }>();
  const reachedTotals: Record<number, string> = {};
  let total = 0;
  let last: PracticeSummary["last"] = null;
  const seen = new Set<string>();
  for (const row of sorted) {
    const day = localDay(row.at, zone);
    if (day > today) continue;
    const key = `${row.bank}:${row.questionId}`;
    const week = weekStart(day);
    if (!seen.has(`${day}|${key}`)) {
      seen.add(`${day}|${key}`);
      if (day >= firstWeek) perDay[day] = (perDay[day] ?? 0) + 1;
      allDays.set(day, (allDays.get(day) ?? 0) + 1);
    }
    if (!seen.has(`${week}#${key}`)) {
      seen.add(`${week}#${key}`);
      perWeek.set(week, (perWeek.get(week) ?? 0) + 1);
    }
    // Recency follows every event, so a revisit makes that question (and its bank) the latest; totals count it once.
    const entry = banks.get(row.bank) ?? { bank: row.bank, count: 0, lastDay: day, lastAt: 0, ids: new Set<string>() };
    entry.lastDay = day;
    entry.lastAt = row.at.getTime();
    entry.ids.delete(row.questionId);
    entry.ids.add(row.questionId);
    last = { bank: row.bank, questionId: row.questionId, day };
    if (!seen.has(key)) {
      seen.add(key);
      total += 1;
      entry.count += 1;
      if (total === 100 || total === 500) reachedTotals[total] = day;
    }
    banks.set(row.bank, entry);
  }

  // Streaks over every week from the first practice to now (not only the heat-map window).
  const weekKeys = [...perWeek.keys()].sort();
  const reachedStreaks: Record<number, string> = {};
  let best = 0;
  let run = 0;
  // Freezes: earned by counted weeks in a row, spent automatically on a missed week while a streak is going.
  let freezes = 0;
  let towardsFreeze = 0;
  const frozenWeeks: string[] = [];
  if (weekKeys.length) {
    for (let week = weekKeys[0]; week < thisWeekStart; week = addDays(week, 7)) {
      if ((perWeek.get(week) ?? 0) >= WEEK_TARGET) {
        run += 1;
        towardsFreeze += 1;
        if (towardsFreeze >= FREEZE_EVERY) {
          towardsFreeze = 0;
          freezes = Math.min(MAX_FREEZES, freezes + 1);
        }
      } else if (run > 0 && freezes > 0) {
        freezes -= 1;
        frozenWeeks.push(week);
      } else {
        run = 0;
        towardsFreeze = 0;
      }
      if (run > best) best = run;
      if (run > 0) reachedStreaks[run] ??= week;
    }
  }
  // `run` is now the streak ending last week.
  const thisWeek = perWeek.get(thisWeekStart) ?? 0;
  const streak = run + (thisWeek >= WEEK_TARGET ? 1 : 0);
  if (streak > best) best = streak;
  if (streak > run) reachedStreaks[streak] ??= thisWeekStart;
  let brokenStreak = 0;
  if (run === 0 && weekKeys.length) {
    for (let week = addDays(thisWeekStart, -14); week >= weekKeys[0]; week = addDays(week, -7)) {
      if ((perWeek.get(week) ?? 0) < WEEK_TARGET) break;
      brokenStreak += 1;
    }
  }

  const weeks = Array.from({ length: HEATMAP_WEEKS }, (_, i) => {
    const start = addDays(firstWeek, 7 * i);
    return { start, count: perWeek.get(start) ?? 0 };
  });
  let bestDay: PracticeSummary["bestDay"] = null;
  for (const [day, count] of allDays) if (!bestDay || count > bestDay.count) bestDay = { day, count };
  return {
    total,
    perDay,
    activeDays: allDays.size,
    bestDay,
    weeks,
    streak,
    freezes,
    frozenWeeks,
    best,
    brokenStreak,
    thisWeek,
    today,
    weekday: weekdayOf(today),
    daysSinceLast: last ? daysBetween(last.day, today) : null,
    last,
    // By the exact time of each bank's latest reveal, so the bank practised last always leads.
    banks: [...banks.values()].sort((a, b) => b.lastAt - a.lastAt).map(({ ids, ...entry }) => ({ ...entry, questionIds: [...ids] })),
    reachedTotals,
    reachedStreaks,
  };
}

export type TopicProgress = { topic: string; done: number; total: number };
type TopicQuestion = Pick<UnifiedQuestion, "id" | "bankSlug" | "primaryTopic" | "secondaryTopics" | "subtopics">;

/** The bank's topic list in syllabus order, as the explorer shows it, without status labels ("Earlier syllabus"). */
export function progressTopics(questions: readonly UnifiedQuestion[]): string[] {
  if (!questions.length) return [];
  const bank = questions[0].bankSlug;
  const all = isCleanMathsBank(bank) ? getMathsPickerTopics(questions as UnifiedQuestion[]) : getTopicOptions(questions as UnifiedQuestion[]);
  return all.filter((topic) => !STATUS_TOPIC.test(topic));
}

/**
 * Practised / total per topic, counting a question under the topics it is mainly on: the same rule as the explorer's
 * default topic filter, so "12 / 120" matches what that filter lists.
 */
export function topicProgress(questions: readonly TopicQuestion[], topics: readonly string[], practised: ReadonlySet<string>): TopicProgress[] {
  return topics.map((topic) => {
    let total = 0;
    let done = 0;
    for (const question of questions) {
      if (!isMainTopic(question, topic)) continue;
      total += 1;
      if (practised.has(question.id)) done += 1;
    }
    return { topic, done, total };
  }).filter((row) => row.total > 0);
}

/** The first listed topic a question is mainly on. */
export function mainTopicOf(question: TopicQuestion | undefined, topics: readonly string[]): string | null {
  if (!question) return null;
  return topics.find((topic) => isMainTopic(question, topic)) ?? null;
}

/** Started in one topic, nothing yet in another: the most-practised topic and the largest untouched one. */
export function coverageGap(progress: readonly TopicProgress[]): { practised: TopicProgress; untouched: TopicProgress } | null {
  const practised = [...progress].sort((a, b) => b.done - a.done)[0];
  const untouched = progress.filter((row) => row.done === 0 && row.total >= 10).sort((a, b) => b.total - a.total)[0];
  if (!practised || !untouched || practised.done < 20) return null;
  return { practised, untouched };
}

/** Practice that looks like revision: two counted weeks in the last four, or 40+ questions in the last 14 days. */
export function looksLikeRevision(summary: Pick<PracticeSummary, "weeks" | "perDay" | "today">): boolean {
  const recentWeeks = summary.weeks.slice(-5, -1).filter((week) => week.count >= WEEK_TARGET).length;
  if (recentWeeks >= 2) return true;
  let fortnight = 0;
  for (let i = 0; i < 14; i += 1) fortnight += summary.perDay[addDays(summary.today, -i)] ?? 0;
  return fortnight >= 40;
}

export const EXAM_MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** Whole weeks from today until the first day of the exam month ("YYYY-MM"); null once that month has started. */
export function weeksToExams(examMonth: string | null, today: string): number | null {
  if (!examMonth || !EXAM_MONTH.test(examMonth)) return null;
  const days = daysBetween(today, `${examMonth}-01`);
  return days > 0 ? Math.max(1, Math.round(days / 7)) : null;
}

export const monthName = (examMonth: string) => new Date(`${examMonth}-01T00:00:00Z`).toLocaleString("en-GB", { month: "long", timeZone: "UTC" });
export const monthLabel = (examMonth: string) => new Date(`${examMonth}-01T00:00:00Z`).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** The months a student can pick: this month and the next 23. */
export function examMonthChoices(today: string): string[] {
  const [year, month] = today.split("-").map(Number);
  return Array.from({ length: 24 }, (_, i) => {
    const index = year * 12 + (month - 1) + i;
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
  });
}

export type MilestoneId = "questions-100" | "every-topic" | "streak-4" | "questions-500" | "streak-8";
export type Milestone = { id: MilestoneId; title: string; reached: boolean; detail: string; day?: string };

export function milestones(summary: Pick<PracticeSummary, "total" | "best" | "reachedTotals" | "reachedStreaks">, everyTopic: { bankName: string; done: number; total: number } | null): Milestone[] {
  const count = (target: 100 | 500): Milestone => ({
    id: `questions-${target}`,
    title: `${target} questions`,
    reached: summary.total >= target,
    detail: summary.total >= target ? "Practised" : `${summary.total} so far`,
    day: summary.reachedTotals[target],
  });
  const streak = (weeks: 4 | 8): Milestone => ({
    id: `streak-${weeks}`,
    title: `${weeks}-week streak`,
    reached: summary.best >= weeks,
    detail: summary.best >= weeks ? "Reached" : `Best so far: ${summary.best}`,
    day: summary.reachedStreaks[weeks],
  });
  const allTouched = Boolean(everyTopic && everyTopic.total > 0 && everyTopic.done === everyTopic.total);
  return [
    count(100),
    {
      id: "every-topic",
      title: "Every topic touched",
      reached: allTouched,
      detail: everyTopic ? `${everyTopic.done} of ${everyTopic.total} topics in ${everyTopic.bankName}` : "In any one bank",
    },
    streak(4),
    count(500),
    streak(8),
  ];
}

export type SuggestionKind = "streak_risk" | "exam_ask" | "coverage" | "milestone" | "exam_countdown" | "back" | "streak_reset";
export type Suggestion = {
  kind: SuggestionKind;
  /** Stable per message, for dismissals ("milestone:questions-100"). */
  id: string;
  text: string;
  action?: { label: string; href: string };
};

export type SuggestionContext = {
  summary: PracticeSummary;
  helperName: string;
  streaksOn: boolean;
  /** "ask" only when preferences can be stored and the question was never answered or dismissed. */
  examPrompt: "ask" | "answered" | "unavailable";
  examMonth: string | null;
  topicName: string | null;
  gap: ReturnType<typeof coverageGap>;
  gapHref?: string;
  milestones: readonly Milestone[];
};

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/**
 * Every message that applies now, most important first. The page shows only the first that isn't snoozed, so a
 * visit never gets more than one. Playful, never insulting; "practised", never "mastered".
 */
export function practiceSuggestions(context: SuggestionContext): Suggestion[] {
  const { summary, helperName, streaksOn } = context;
  const out: Suggestion[] = [];
  if (!summary.total) return out;
  // Friday to Sunday, a streak of two or more that this week hasn't kept yet.
  if (streaksOn && summary.weekday >= 4 && summary.thisWeek < WEEK_TARGET && summary.streak >= 2) {
    const left = WEEK_TARGET - summary.thisWeek;
    out.push({ kind: "streak_risk", id: "streak_risk", text: summary.freezes > 0
      ? `${left} more question${left === 1 ? "" : "s"} keeps your ${summary.streak}-week streak. If not, a freeze covers this week.`
      : `Your ${summary.streak}-week streak ends Sunday. ${left} more question${left === 1 ? "" : "s"} keeps it.` });
  }
  if (context.examPrompt === "ask" && !context.examMonth && looksLikeRevision(summary)) {
    out.push({ kind: "exam_ask", id: "exam_ask", text: "Revising for exams? When are they?" });
  }
  if (context.gap) {
    out.push({
      kind: "coverage",
      id: `coverage:${context.gap.untouched.topic}`,
      text: `${context.gap.practised.done} ${context.gap.practised.topic} done, none on ${context.gap.untouched.topic} yet.`,
      action: context.gapHref ? { label: "Try it", href: context.gapHref } : undefined,
    });
  }
  const fresh = context.milestones.filter((item) => item.reached && item.day && daysBetween(item.day, summary.today) <= 14 && (streaksOn || !item.id.startsWith("streak")));
  const milestone = fresh.at(-1);
  if (milestone) {
    const text = milestone.id.startsWith("streak") ? `${milestone.title}! ${helperName}'s impressed.` : `${milestone.title} practised. ${helperName}'s impressed.`;
    out.push({ kind: "milestone", id: `milestone:${milestone.id}`, text });
  }
  const weeks = weeksToExams(context.examMonth, summary.today);
  if (weeks !== null && weeks <= 16 && context.examMonth) {
    out.push({ kind: "exam_countdown", id: "exam_countdown", text: `${weeks} week${weeks === 1 ? "" : "s"} to your ${monthName(context.examMonth)} exams.` });
  }
  if (summary.daysSinceLast !== null && summary.daysSinceLast >= 4 && summary.last) {
    const since = summary.daysSinceLast < 7 ? `since ${DAY_NAMES[weekdayOf(summary.last.day)]}` : `in ${summary.daysSinceLast} days`;
    out.push({ kind: "back", id: "back", text: `${helperName} hasn't seen you ${since} 👀${context.topicName ? ` ${context.topicName} is where you left off.` : ""}` });
  }
  if (streaksOn && summary.streak === 0 && summary.brokenStreak >= 2) {
    out.push({ kind: "streak_reset", id: "streak_reset", text: `New week, new streak. ${WEEK_TARGET} questions starts it.` });
  }
  return out;
}

/** Dismissal times (ms) by suggestion kind, or by id for milestones. */
export type SuggestionDismissals = Readonly<Record<string, number>>;
export const dismissalKey = (item: Suggestion) => item.kind === "milestone" ? item.id : item.kind;

/** The first suggestion not snoozed or already seen. */
export function pickSuggestion(suggestions: readonly Suggestion[], dismissed: SuggestionDismissals, now = Date.now()): Suggestion | null {
  return suggestions.find((item) => {
    const at = dismissed[dismissalKey(item)];
    if (typeof at !== "number") return true;
    // A dismissed milestone is done; other kinds come back after the snooze.
    return item.kind !== "milestone" && now - at > SUGGESTION_SNOOZE_DAYS * DAY_MS;
  }) ?? null;
}

/** A paper counts as marked once at least 90% of its questions have a mark (disputed keys stay blank). */
export function isPaperMarked(stored: unknown): boolean {
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return false;
  const values = Object.values(stored as Record<string, unknown>);
  if (values.length < 2) return false;
  return values.filter((value) => typeof value === "number").length >= Math.ceil(values.length * 0.9);
}

/**
 * The explorer link for a topic: at its next unseen question, on the student's route, free questions only when the
 * bank isn't included in their plan. `review` drops the unseen filter (every question there is practised).
 */
export function nextQuestionHref(bank: string, topic: string | null, options: { route?: CourseRouteSelection | null; free?: boolean; review?: boolean; retry?: boolean } = {}): string {
  const params = new URLSearchParams();
  if (topic) params.set("topic", topic);
  if (options.route) params.set("route", options.route);
  if (options.free) params.set("free", "1");
  // retry: the "To retry" list (partly right or wrong), which are all practised already.
  if (options.retry) params.set("retry", "1");
  else if (!options.review) params.set("unseen", "1");
  return `/banks/${bank}?${params.toString()}`;
}

type PoolQuestion = TopicQuestion & Pick<UnifiedQuestion, "syllabusRoute">;
export type ContinueTarget = {
  topic: string | null;
  /** The route the link and counts use (Core/Extended, an A Level paper, a CBSE tab); null when the bank has none. */
  route: CourseRouteSelection | null;
  done: number;
  total: number;
  /** False when every playable question in the bank's route is practised: the link becomes "Review". */
  unseenLeft: boolean;
  /** Progress over the playable pool (the coverage tip uses this, so it never points at an empty list). */
  progress: TopicProgress[];
};

/** The route of the last practised question; a shared question ("both") falls back to the bank's default. */
function continueRoute(bank: string, last: PoolQuestion | undefined): CourseRouteSelection | null {
  const config = routeConfigFor(bank);
  if (!config) return null;
  const own = last?.syllabusRoute;
  if (own && own !== "both" && config.options.some((option) => option.id === own)) return own;
  return config.defaultSelection ?? (config.showAll ? "all" : config.options[0]?.id ?? null);
}

/**
 * Where "Continue" goes: the main topic of the last reveal, counted over the questions this student can actually
 * open (free questions on a bank outside their plan) on that question's route. When that topic has nothing unseen
 * left, the next topic in syllabus order that does; when none do, the last topic again, as a review. `practisedIds` is
 * in latest-event order (PracticeSummary banks), so a graded revisit of an older question counts as the last reveal.
 */
export function continueTarget(bank: string, questions: readonly PoolQuestion[], topics: readonly string[], practisedIds: readonly string[], canOpen: (id: string) => boolean): ContinueTarget {
  const byId = new Map(questions.map((question) => [question.id, question]));
  const lastId = practisedIds.findLast((id) => byId.has(id));
  const last = lastId ? byId.get(lastId) : undefined;
  const route = continueRoute(bank, last);
  const pool = questions.filter((question) => canOpen(question.id) && (!route || matchesCourseRoute(question.syllabusRoute, route)));
  const progress = topicProgress(pool, topics, new Set(practisedIds));
  const lastTopic = mainTopicOf(last, topics);
  const start = Math.max(0, progress.findIndex((row) => row.topic === lastTopic));
  const ordered = [...progress.slice(start), ...progress.slice(0, start)];
  const open = ordered.find((row) => row.done < row.total);
  const target = open ?? ordered[0];
  return { topic: target?.topic ?? null, route, done: target?.done ?? 0, total: target?.total ?? 0, unseenLeft: Boolean(open), progress };
}

/** How long ago a local day was, in the words a subject row uses ("today", "3 days ago", "2 weeks ago"). */
export function practisedAgo(day: string, today: string): string {
  const days = Math.max(0, daysBetween(day, today));
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 14) return "last week";
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  return `${Math.floor(days / 30)} months ago`;
}

/** A practised subject's row line: the topic last practised and when ("Last: Algebra · today"). */
export function lastPractisedLine(topic: string | null, day: string, today: string): string {
  const ago = practisedAgo(day, today);
  return topic ? `Last: ${topic} · ${ago}` : `Practised ${ago}`;
}
