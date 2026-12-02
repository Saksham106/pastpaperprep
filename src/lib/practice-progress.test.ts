import { describe, expect, it } from "vitest";
import {
  coverageGap, examMonthChoices, isPaperMarked, localDay, looksLikeRevision, milestones, nextQuestionHref, pickSuggestion,
  practiceSuggestions, summarizePractice, topicProgress, validTimeZone, weeksToExams, WEEK_TARGET, type PracticeRow,
  type SuggestionContext,
} from "@/lib/practice-progress";

// Tuesday 1 December 2026, 10:00 UTC.
const NOW = new Date("2026-12-01T10:00:00Z");
const at = (iso: string) => new Date(iso);
const rows = (day: string, count: number, bank = "ib-hl", prefix = day): PracticeRow[] =>
  Array.from({ length: count }, (_, i) => ({ bank, questionId: `${prefix}-q${i}`, at: at(`${day}T12:00:00Z`) }));

describe("summarizePractice", () => {
  it("counts a week once it reaches the target and keeps the streak alive into an unfinished week", () => {
    const summary = summarizePractice([
      ...rows("2026-11-09", WEEK_TARGET), // week of 9 Nov
      ...rows("2026-11-17", WEEK_TARGET), // week of 16 Nov
      ...rows("2026-11-27", WEEK_TARGET + 2), // week of 23 Nov
      ...rows("2026-12-01", 2), // this week, not yet counted
    ], { now: NOW });
    expect(summary.streak).toBe(3);
    expect(summary.best).toBe(3);
    expect(summary.thisWeek).toBe(2);
    expect(summary.total).toBe(WEEK_TARGET * 3 + 2 + 2);
    expect(summary.weeks.at(-1)).toEqual({ start: "2026-11-30", count: 2 });
    expect(summary.daysSinceLast).toBe(0);
  });

  it("adds this week once it counts, and a short week breaks the streak", () => {
    const summary = summarizePractice([
      ...rows("2026-11-02", WEEK_TARGET),
      ...rows("2026-11-10", WEEK_TARGET - 1), // breaks
      ...rows("2026-11-24", WEEK_TARGET),
      ...rows("2026-11-30", WEEK_TARGET),
    ], { now: NOW });
    expect(summary.streak).toBe(2);
    expect(summary.best).toBe(2);
    expect(summary.reachedStreaks[2]).toBe("2026-11-30");
  });

  it("remembers a streak that ended last week for the fresh-start message", () => {
    const summary = summarizePractice([...rows("2026-11-04", 6), ...rows("2026-11-11", 6), ...rows("2026-11-18", 6)], { now: NOW });
    expect(summary.streak).toBe(0);
    expect(summary.brokenStreak).toBe(3);
    expect(summary.best).toBe(3);
  });

  it("uses the student's own time zone for days and week boundaries", () => {
    // Sunday 29 Nov 20:00 UTC is already Monday 30 Nov in Kolkata.
    const late = [{ bank: "ib-hl", questionId: "a", at: at("2026-11-29T20:00:00Z") }];
    expect(summarizePractice(late, { now: NOW, timeZone: "UTC" }).thisWeek).toBe(0);
    expect(summarizePractice(late, { now: NOW, timeZone: "Asia/Kolkata" }).thisWeek).toBe(1);
    expect(localDay(at("2026-11-29T20:00:00Z"), "Asia/Kolkata")).toBe("2026-11-30");
    expect(validTimeZone("Not/AZone")).toBe("UTC");
    expect(validTimeZone(undefined)).toBe("UTC");
  });

  it("orders banks by most recent practice and keeps the last question", () => {
    const summary = summarizePractice([...rows("2026-11-20", 3, "ib-chemistry-hl"), ...rows("2026-11-26", 2, "ib-hl")], { now: NOW });
    expect(summary.banks.map((bank) => bank.bank)).toEqual(["ib-hl", "ib-chemistry-hl"]);
    expect(summary.last).toMatchObject({ bank: "ib-hl", day: "2026-11-26" });
    expect(summary.daysSinceLast).toBe(5);
  });

  it("records the day 100 questions was reached", () => {
    const summary = summarizePractice([...rows("2026-10-01", 60), ...rows("2026-10-05", 60)], { now: NOW });
    expect(summary.reachedTotals[100]).toBe("2026-10-05");
  });

  it("is empty without practice", () => {
    const summary = summarizePractice([], { now: NOW });
    expect(summary).toMatchObject({ total: 0, streak: 0, best: 0, last: null, daysSinceLast: null });
  });
});

const q = (id: string, primaryTopic: string, secondaryTopics: string[] = []) => ({ id, bankSlug: "ib-hl" as const, primaryTopic, secondaryTopics, subtopics: [] });

describe("topic progress", () => {
  const questions = [q("1", "Calculus"), q("2", "Calculus", ["Functions"]), q("3", "Functions"), q("4", "Algebra")];
  it("counts each question under the topic it is mainly on, like the explorer's default filter", () => {
    expect(topicProgress(questions, ["Algebra", "Functions", "Calculus", "Empty"], new Set(["2", "4"]))).toEqual([
      { topic: "Algebra", done: 1, total: 1 },
      { topic: "Functions", done: 0, total: 1 },
      { topic: "Calculus", done: 1, total: 2 },
    ]);
  });

  it("finds a coverage gap only with real practice and a sizeable untouched topic", () => {
    expect(coverageGap([{ topic: "A", done: 25, total: 100 }, { topic: "B", done: 0, total: 40 }, { topic: "C", done: 0, total: 5 }]))
      .toEqual({ practised: { topic: "A", done: 25, total: 100 }, untouched: { topic: "B", done: 0, total: 40 } });
    expect(coverageGap([{ topic: "A", done: 5, total: 100 }, { topic: "B", done: 0, total: 40 }])).toBeNull();
  });
});

function context(overrides: Partial<SuggestionContext> = {}, summaryRows: PracticeRow[] = rows("2026-11-30", 3), now = NOW): SuggestionContext {
  const summary = summarizePractice(summaryRows, { now });
  return {
    summary, helperName: "Pepper", streaksOn: true, examPrompt: "ask", examMonth: null, topicName: "Calculus",
    gap: null, milestones: milestones(summary, null), ...overrides,
  };
}

describe("suggestions", () => {
  const streakRows = [...rows("2026-11-04", 5), ...rows("2026-11-11", 5), ...rows("2026-11-18", 5), ...rows("2026-11-25", 5)];
  const friday = new Date("2026-12-04T09:00:00Z");

  it("warns about a streak only from Friday, before this week counts", () => {
    expect(practiceSuggestions(context({}, streakRows, NOW))[0]?.kind).not.toBe("streak_risk");
    const risk = practiceSuggestions(context({}, streakRows, friday))[0];
    expect(risk).toMatchObject({ kind: "streak_risk", text: "Your 4-week streak ends Sunday. One topic is all it takes." });
    expect(practiceSuggestions(context({ streaksOn: false }, streakRows, friday)).some((item) => item.kind === "streak_risk")).toBe(false);
  });

  it("asks the exam month only when practice looks like revision and it can be stored", () => {
    expect(practiceSuggestions(context({}, streakRows)).some((item) => item.kind === "exam_ask")).toBe(true);
    expect(practiceSuggestions(context({}, rows("2026-11-30", 3))).some((item) => item.kind === "exam_ask")).toBe(false);
    expect(practiceSuggestions(context({ examPrompt: "answered" }, streakRows)).some((item) => item.kind === "exam_ask")).toBe(false);
    expect(practiceSuggestions(context({ examPrompt: "unavailable" }, streakRows)).some((item) => item.kind === "exam_ask")).toBe(false);
    expect(looksLikeRevision(summarizePractice(rows("2026-11-28", 41), { now: NOW }))).toBe(true);
  });

  it("counts down to the exam month and says hello after a gap", () => {
    const list = practiceSuggestions(context({ examPrompt: "answered", examMonth: "2027-01" }, rows("2026-11-24", 3)));
    expect(list.map((item) => item.text)).toEqual([
      "4 weeks to your January exams.",
      "Pepper hasn't seen you in 7 days 👀 Calculus is where you left off.",
    ]);
    expect(practiceSuggestions(context({ examPrompt: "answered", topicName: null }, rows("2026-11-26", 3)))[0].text).toBe("Pepper hasn't seen you since Thursday 👀");
  });

  it("never uses mastery, grade or weakness words", () => {
    const all = [
      ...practiceSuggestions(context({ gap: { practised: { topic: "Algebra", done: 40, total: 100 }, untouched: { topic: "Probability", done: 0, total: 50 } }, gapHref: "/x" }, streakRows, friday)),
      ...practiceSuggestions(context({ examPrompt: "answered", examMonth: "2027-02" }, [...rows("2026-11-08", 5), ...rows("2026-11-15", 5)])),
    ];
    expect(all.length).toBeGreaterThan(2);
    for (const item of all) expect(item.text).not.toMatch(/master|grade|weak|fail|lazy|correct/i);
  });

  it("shows one suggestion, skipping snoozed kinds for a week and dismissed milestones for good", () => {
    const list = [
      { kind: "streak_risk" as const, id: "streak_risk", text: "a" },
      { kind: "milestone" as const, id: "milestone:questions-100", text: "b" },
      { kind: "back" as const, id: "back", text: "c" },
    ];
    const now = Date.parse("2026-12-01T00:00:00Z");
    expect(pickSuggestion(list, {}, now)?.id).toBe("streak_risk");
    expect(pickSuggestion(list, { streak_risk: now - 86_400_000 }, now)?.id).toBe("milestone:questions-100");
    expect(pickSuggestion(list, { streak_risk: now - 86_400_000, "milestone:questions-100": now - 30 * 86_400_000 }, now)?.id).toBe("back");
    expect(pickSuggestion(list, { streak_risk: now - 8 * 86_400_000 }, now)?.id).toBe("streak_risk");
  });
});

describe("helpers", () => {
  it("counts whole weeks to the exam month and stops once it starts", () => {
    expect(weeksToExams("2027-05", "2026-12-01")).toBe(22);
    expect(weeksToExams("2026-12", "2026-12-01")).toBeNull();
    expect(weeksToExams("bad", "2026-12-01")).toBeNull();
    expect(examMonthChoices("2026-12-01").slice(0, 3)).toEqual(["2026-12", "2027-01", "2027-02"]);
    expect(examMonthChoices("2026-12-01")).toHaveLength(24);
  });

  it("treats a paper as marked once nearly every question has a mark", () => {
    expect(isPaperMarked({ q1: 1, q2: 0, q3: 2 })).toBe(true);
    expect(isPaperMarked({ q1: 1, q2: null, q3: 2 })).toBe(false);
    expect(isPaperMarked(Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`q${i}`, i === 0 ? null : 1])))).toBe(true);
    expect(isPaperMarked(null)).toBe(false);
    expect(isPaperMarked([1, 2])).toBe(false);
  });

  it("links a topic to its unseen questions", () => {
    expect(nextQuestionHref("ib-hl", "Statistics and probability")).toBe("/banks/ib-hl?topic=Statistics+and+probability&unseen=1");
  });
});
