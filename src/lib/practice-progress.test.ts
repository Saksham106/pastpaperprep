import { describe, expect, it } from "vitest";
import {
  continueTarget, coverageGap, lastPractisedLine, practisedAgo, examMonthChoices, isPaperMarked, localDay, looksLikeRevision, milestones, nextQuestionHref, pickSuggestion,
  practiceSuggestions, summarizePractice, topicProgress, validTimeZone, weeksToExams, WEEK_TARGET, MAX_FREEZES, type PracticeRow,
  type SuggestionContext,
} from "@/lib/practice-progress";

// Tuesday 1 December 2026, 10:00 UTC.
const NOW = new Date("2026-12-01T10:00:00Z");
const at = (iso: string) => new Date(iso);
const rows = (day: string, count: number, bank = "ib-hl", prefix = day): PracticeRow[] =>
  Array.from({ length: count }, (_, i) => ({ bank, questionId: `${prefix}-q${i}`, at: at(`${day}T12:00:00Z`) }));

describe("summarizePractice", () => {
  it("counts active days and the best day over all practice, not only the heat-map window", () => {
    const summary = summarizePractice([...rows("2024-03-05", 9, "ib-hl", "old"), ...rows("2026-11-20", 3), ...rows("2026-11-27", 3, "ib-hl", "b")], { now: NOW });
    expect(summary.activeDays).toBe(3);
    expect(summary.bestDay).toEqual({ day: "2024-03-05", count: 9 });
    expect(summary.perDay["2024-03-05"]).toBeUndefined();
    expect(summarizePractice([], { now: NOW }).bestDay).toBeNull();
  });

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

  it("earns a freeze every 4 counted weeks and spends it on a missed week, keeping the streak", () => {
    const summary = summarizePractice([
      ...rows("2026-10-06", WEEK_TARGET), ...rows("2026-10-13", WEEK_TARGET), ...rows("2026-10-20", WEEK_TARGET), ...rows("2026-10-27", WEEK_TARGET),
      ...rows("2026-11-03", 1), // missed: the freeze covers it
      ...rows("2026-11-10", WEEK_TARGET), ...rows("2026-11-17", WEEK_TARGET), ...rows("2026-11-24", WEEK_TARGET),
    ], { now: NOW });
    expect(summary.streak).toBe(7);
    expect(summary.frozenWeeks).toEqual(["2026-11-02"]);
    expect(summary.freezes).toBe(0);
  });

  it("covers last week with a freeze, and a second missed week without one breaks the streak", () => {
    const four = [...rows("2026-10-27", WEEK_TARGET), ...rows("2026-11-03", WEEK_TARGET), ...rows("2026-11-10", WEEK_TARGET), ...rows("2026-11-17", WEEK_TARGET)];
    const kept = summarizePractice(four, { now: NOW });
    expect(kept.streak).toBe(4);
    expect(kept.frozenWeeks).toEqual(["2026-11-23"]);
    const broken = summarizePractice([...rows("2026-10-20", WEEK_TARGET), ...rows("2026-10-27", WEEK_TARGET), ...rows("2026-11-03", WEEK_TARGET), ...rows("2026-11-10", WEEK_TARGET)], { now: NOW });
    expect(broken.frozenWeeks).toEqual(["2026-11-16"]);
    expect(broken.streak).toBe(0);
    expect(broken.best).toBe(4);
  });

  it("holds at most two freezes and never spends one without a streak", () => {
    const twelve = Array.from({ length: 12 }, (_, i) => rows(new Date(Date.UTC(2026, 8, 1 + i * 7)).toISOString().slice(0, 10), WEEK_TARGET, "ib-hl", `w${i}`)).flat();
    expect(summarizePractice(twelve, { now: new Date("2026-11-24T10:00:00Z") }).freezes).toBe(MAX_FREEZES);
    expect(summarizePractice([...rows("2026-11-03", 1), ...rows("2026-11-17", 1)], { now: NOW }).frozenWeeks).toEqual([]);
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

  it("leads with the bank revealed last, even when an earlier bank had more reveals that day", () => {
    const summary = summarizePractice([
      ...Array.from({ length: 3 }, (_, i) => ({ bank: "ib-hl", questionId: `m${i}`, at: at(`2026-11-30T09:0${i}:00Z`) })),
      { bank: "igcse", questionId: "n1", at: at("2026-11-30T15:00:00Z") },
    ], { now: NOW });
    expect(summary.banks.map((bank) => bank.bank)).toEqual(["igcse", "ib-hl"]);
    expect(summary.last?.bank).toBe("igcse");
  });

  it("records the day 100 questions was reached", () => {
    const summary = summarizePractice([...rows("2026-10-01", 60), ...rows("2026-10-05", 60)], { now: NOW });
    expect(summary.reachedTotals[100]).toBe("2026-10-05");
  });

  it("counts going back to an old question this week, once per question per week, without adding to the total", () => {
    const first = rows("2026-08-26", WEEK_TARGET, "igcse", "old"); // first reveals months ago
    const revisits = [
      ...first.map((row) => ({ ...row, at: at("2026-11-30T09:00:00Z") })), // graded again on Monday
      ...first.map((row) => ({ ...row, at: at("2026-12-01T09:00:00Z") })), // and again on Tuesday
    ];
    const summary = summarizePractice([...first, ...revisits], { now: NOW });
    expect(summary.thisWeek).toBe(WEEK_TARGET);
    expect(summary.streak).toBe(1);
    expect(summary.total).toBe(WEEK_TARGET);
    expect(summary.banks).toEqual([expect.objectContaining({ bank: "igcse", count: WEEK_TARGET })]);
    expect(summary.perDay).toMatchObject({ "2026-11-30": WEEK_TARGET, "2026-12-01": WEEK_TARGET });
    // A first reveal and a grade on the same question in the same week count once.
    expect(summarizePractice([...rows("2026-12-01", 2), ...rows("2026-12-01", 2)], { now: NOW }).thisWeek).toBe(2);
  });

  it("treats a revisit as the latest practice: Continue and the bank order follow it", () => {
    const summary = summarizePractice([
      { bank: "ib-hl", questionId: "old-1", at: at("2026-09-01T09:00:00Z") }, // first reveal months ago
      { bank: "igcse", questionId: "chem-1", at: at("2026-11-29T09:00:00Z") }, // something else on Sunday
      { bank: "ib-hl", questionId: "old-1", at: at("2026-12-01T08:00:00Z") }, // the old question graded again today
    ], { now: NOW });
    expect(summary.last).toEqual({ bank: "ib-hl", questionId: "old-1", day: "2026-12-01" });
    expect(summary.daysSinceLast).toBe(0);
    expect(summary.banks.map((bank) => [bank.bank, bank.count, bank.lastDay])).toEqual([["ib-hl", 1, "2026-12-01"], ["igcse", 1, "2026-11-29"]]);
    expect(summary.total).toBe(2);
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
    // Four counted weeks earn a freeze, so the reminder says it would cover the week.
    expect(risk).toMatchObject({ kind: "streak_risk", text: "5 more questions keeps your 4-week streak. If not, a freeze covers this week." });
    const three = practiceSuggestions(context({}, streakRows.slice(5), friday))[0];
    expect(three).toMatchObject({ kind: "streak_risk", text: "Your 3-week streak ends Sunday. 5 more questions keeps it." });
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

const pq = (id: string, primaryTopic: string, syllabusRoute: "" | "core" | "extended" | "both" = "") => ({ id, bankSlug: "igcse" as const, primaryTopic, secondaryTopics: [], subtopics: [], syllabusRoute });

describe("continueTarget", () => {
  const topics = ["Algebra", "Calculus", "Statistics"];
  const bank = [pq("a1", "Algebra"), pq("a2", "Algebra"), pq("c1", "Calculus"), pq("c2", "Calculus"), pq("c3", "Calculus"), pq("s1", "Statistics")];
  const all = () => true;

  it("continues the last topic, counted over what the student can open", () => {
    const free = (id: string) => id !== "c3";
    expect(continueTarget("ib-hl", bank, topics, ["a1", "c1"], free)).toMatchObject({ topic: "Calculus", done: 1, total: 2, unseenLeft: true, route: null });
  });

  it("moves to the next playable topic when the last one is finished", () => {
    expect(continueTarget("ib-hl", bank, topics, ["c1", "c2", "c3"], all)).toMatchObject({ topic: "Statistics", done: 0, total: 1, unseenLeft: true });
    // A free student who has done every free Calculus question goes on to free questions elsewhere, not an empty list.
    expect(continueTarget("ib-hl", bank, topics, ["c1"], (id) => id === "c1" || id === "a2")).toMatchObject({ topic: "Algebra", done: 0, total: 1 });
  });

  it("offers a review when everything playable is practised", () => {
    expect(continueTarget("ib-hl", bank, topics, ["a1", "a2", "s1", "c1", "c2", "c3"], all)).toMatchObject({ topic: "Calculus", done: 3, total: 3, unseenLeft: false });
  });

  it("continues where the latest event was: Calculus, Functions, then a graded Calculus revisit", () => {
    const fq = [pq("c1", "Calculus"), pq("c2", "Calculus"), pq("f1", "Functions"), pq("f2", "Functions")];
    const at = (iso: string) => new Date(iso);
    const summary = summarizePractice([
      { bank: "ib-hl", questionId: "c1", at: at("2026-12-01T09:00:00Z") },
      { bank: "ib-hl", questionId: "f1", at: at("2026-12-01T09:10:00Z") },
      // practice_results row: a Yes / Partly / No on the first Calculus question.
      { bank: "ib-hl", questionId: "c1", at: at("2026-12-01T09:20:00Z") },
    ], { now: at("2026-12-01T12:00:00Z") });
    const [entry] = summary.banks;
    expect(entry.questionIds).toEqual(["f1", "c1"]);
    expect(summary.last?.questionId).toBe("c1");
    expect(continueTarget("ib-hl", fq, ["Calculus", "Functions"], entry.questionIds, all)).toMatchObject({ topic: "Calculus", done: 1, total: 2, unseenLeft: true });
  });

  it("keeps the last question's route (Core/Extended) for the counts and the link", () => {
    const routed = [pq("e1", "Algebra", "extended"), pq("e2", "Algebra", "extended"), pq("k1", "Algebra", "core"), pq("b1", "Algebra", "both")];
    expect(continueTarget("igcse", routed, ["Algebra"], ["e1"], all)).toMatchObject({ route: "extended", done: 1, total: 3 });
    expect(continueTarget("igcse", routed, ["Algebra"], ["k1"], all)).toMatchObject({ route: "core", done: 1, total: 2 });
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

  it("links a topic to its unseen questions, on the student's route and free questions where needed", () => {
    expect(nextQuestionHref("ib-hl", "Statistics and probability")).toBe("/banks/ib-hl?topic=Statistics+and+probability&unseen=1");
    expect(nextQuestionHref("igcse", "Algebra", { route: "core", free: true })).toBe("/banks/igcse?topic=Algebra&route=core&free=1&unseen=1");
    expect(nextQuestionHref("igcse", "Algebra", { review: true })).toBe("/banks/igcse?topic=Algebra");
  });
});

describe("subject row line", () => {
  it("says how long ago in plain words", () => {
    expect(practisedAgo("2026-12-01", "2026-12-01")).toBe("today");
    expect(practisedAgo("2026-11-30", "2026-12-01")).toBe("yesterday");
    expect(practisedAgo("2026-11-26", "2026-12-01")).toBe("5 days ago");
    expect(practisedAgo("2026-11-21", "2026-12-01")).toBe("last week");
    expect(practisedAgo("2026-11-01", "2026-12-01")).toBe("4 weeks ago");
    expect(practisedAgo("2026-08-01", "2026-12-01")).toBe("4 months ago");
  });

  it("names the last topic, or just the time without one", () => {
    expect(lastPractisedLine("Algebra", "2026-12-01", "2026-12-01")).toBe("Last: Algebra · today");
    expect(lastPractisedLine(null, "2026-11-30", "2026-12-01")).toBe("Practised yesterday");
  });

  it("remembers the latest question per bank, revisits included", () => {
    const at = (iso: string) => new Date(iso);
    const summary = summarizePractice([
      { bank: "igcse", questionId: "q1", at: at("2026-11-28T10:00:00Z") },
      { bank: "igcse", questionId: "q2", at: at("2026-11-29T10:00:00Z") },
      { bank: "igcse", questionId: "q1", at: at("2026-11-30T10:00:00Z") },
    ], { now: at("2026-12-01T10:00:00Z") });
    expect(summary.banks[0]).toMatchObject({ questionIds: ["q2", "q1"], count: 2, lastDay: "2026-11-30" });
  });
});
