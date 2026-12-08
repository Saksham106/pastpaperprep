import { describe, expect, it } from "vitest";
import {
  gradeFromMarks, latestResults, needsRetry, parseResultRow, resultBadge, resultScore, rightRate, summarizePracticeWeek, weakTopics,
  type PracticeResultRow,
} from "@/lib/practice-results";

const row = (questionId: string, grade: PracticeResultRow["grade"], at: string, extra: Partial<PracticeResultRow> = {}): PracticeResultRow => ({
  bank: "igcse", questionId, topic: "Vectors", source: "self", grade, marksEarned: null, marksAvailable: null, at: new Date(at), ...extra,
});
const pepper = (questionId: string, earned: number, available: number, at: string, extra: Partial<PracticeResultRow> = {}) =>
  row(questionId, gradeFromMarks(earned, available), at, { source: "pepper", marksEarned: earned, marksAvailable: available, ...extra });

describe("grades", () => {
  it("turns Pepper marks into a grade: full = right, none = wrong, else partly", () => {
    expect(gradeFromMarks(5, 5)).toBe("got");
    expect(gradeFromMarks(0, 5)).toBe("missed");
    expect(gradeFromMarks(2.5, 5)).toBe("partly");
  });

  it("scores right 1, partly ½, wrong 0, and Pepper as marks ÷ total", () => {
    expect(resultScore(row("a", "got", "2026-12-01T10:00:00Z"))).toBe(1);
    expect(resultScore(row("a", "partly", "2026-12-01T10:00:00Z"))).toBe(0.5);
    expect(resultScore(row("a", "missed", "2026-12-01T10:00:00Z"))).toBe(0);
    expect(resultScore(pepper("a", 3, 4, "2026-12-01T10:00:00Z"))).toBe(0.75);
  });

  it("labels the badge with Pepper's marks or the grade", () => {
    expect(resultBadge({ grade: "partly", source: "pepper", earned: 3, available: 5 })).toBe("3 / 5 · Pepper");
    expect(resultBadge({ grade: "partly", source: "pepper", earned: 2.5, available: 5 })).toBe("2.5 / 5 · Pepper");
    expect(resultBadge({ grade: "missed", source: "self" })).toBe("Wrong");
    expect(resultBadge({ grade: "got", source: "self" })).toBe("Right");
  });

  it("needs a retry only when the latest result isn't right", () => {
    expect(needsRetry({ grade: "partly" })).toBe(true);
    expect(needsRetry({ grade: "missed" })).toBe(true);
    expect(needsRetry({ grade: "got" })).toBe(false);
    expect(needsRetry(undefined)).toBe(false);
  });
});

describe("latestResults", () => {
  it("keeps the newest result per question, self or Pepper", () => {
    const latest = latestResults([
      row("q1", "missed", "2026-12-01T10:00:00Z"),
      pepper("q1", 5, 5, "2026-12-02T10:00:00Z"),
      row("q2", "got", "2026-12-03T10:00:00Z"),
      row("q2", "partly", "2026-12-01T10:00:00Z"),
    ]);
    expect(latest.get("igcse:q1")?.grade).toBe("got");
    expect(latest.get("igcse:q1")?.source).toBe("pepper");
    expect(latest.get("igcse:q2")?.grade).toBe("got");
  });
});

describe("weakTopics", () => {
  const at = "2026-12-01T10:00:00Z";
  it("lists topics under 70% with enough graded, weakest first, with how many to retry", () => {
    const rows = [
      row("v1", "missed", at), row("v2", "partly", at), row("v3", "got", at),
      row("a1", "got", at, { topic: "Algebra" }), row("a2", "got", at, { topic: "Algebra" }), row("a3", "partly", at, { topic: "Algebra" }), row("a4", "got", at, { topic: "Algebra" }),
      row("m1", "missed", at, { topic: "Moles" }), row("m2", "missed", at, { topic: "Moles" }),
    ];
    expect(weakTopics(rows)).toEqual([{ bank: "igcse", topic: "Vectors", graded: 3, right: 1, score: 0.5, retry: 2 }]);
    // Algebra scores 3.5 / 4 = 88%, so it isn't weak.
    expect(weakTopics(rows, { minGraded: 2 }).map((topic) => topic.topic)).toEqual(["Moles", "Vectors"]);
  });

  it("shows Pepper's total when every graded question was marked by Pepper", () => {
    const rows = [pepper("p1", 2, 5, at), pepper("p2", 1, 4, at), pepper("p3", 0, 3, at)];
    expect(weakTopics(rows)[0]).toMatchObject({ topic: "Vectors", right: 0, retry: 3, pepper: { earned: 3, available: 12 } });
  });

  it("skips rows with no topic", () => {
    expect(weakTopics([row("x", "missed", at, { topic: null }), row("y", "missed", at, { topic: null }), row("z", "missed", at, { topic: null })])).toEqual([]);
  });
});

describe("rightRate", () => {
  it("is null with nothing graded", () => {
    expect(rightRate([])).toBeNull();
    expect(rightRate([row("a", "got", "2026-12-01T10:00:00Z"), row("b", "partly", "2026-12-01T10:00:00Z")])).toEqual({ rate: 0.75, graded: 2 });
  });
});

describe("summarizePracticeWeek", () => {
  it("summarises one local week per bank: practised, grades, Pepper marks and weak topics", () => {
    const results = [
      row("q1", "missed", "2026-11-30T09:00:00Z"),
      row("q1", "got", "2026-12-02T09:00:00Z"), // retried the same week: the latest counts
      row("q2", "partly", "2026-12-01T09:00:00Z"),
      row("q3", "missed", "2026-12-01T09:00:00Z"),
      pepper("q4", 3, 6, "2026-12-03T09:00:00Z", { topic: "Algebra" }),
      row("old", "missed", "2026-11-20T09:00:00Z"), // last week: left out
      row("c1", "got", "2026-12-04T09:00:00Z", { bank: "igcse-chemistry-0620", topic: "Moles" }),
    ];
    const attempts = [
      { bank: "igcse", questionId: "q1", at: new Date("2026-11-30T08:00:00Z") },
      { bank: "igcse", questionId: "q2", at: new Date("2026-12-01T08:00:00Z") },
      { bank: "igcse", questionId: "q9", at: new Date("2026-12-06T08:00:00Z") },
      { bank: "igcse", questionId: "before", at: new Date("2026-11-29T08:00:00Z") },
    ];
    const week = summarizePracticeWeek(results, attempts, { weekStart: "2026-11-30", timeZone: "UTC" });
    expect(week[0]).toEqual({
      bank: "igcse", practised: 3, graded: 4, got: 1, partly: 2, missed: 1,
      pepper: { earned: 3, available: 6 },
      weakTopics: [{ bank: "igcse", topic: "Vectors", graded: 3, right: 1, score: 0.5, retry: 2 }],
    });
    expect(week[1]).toMatchObject({ bank: "igcse-chemistry-0620", practised: 0, graded: 1, got: 1, weakTopics: [] });
  });

  it("follows the student's time zone for the week's edges", () => {
    // 23:30 UTC on Sunday is already Monday in Kolkata.
    const results = [row("q1", "got", "2026-11-29T23:30:00Z")];
    expect(summarizePracticeWeek(results, [], { weekStart: "2026-11-30", timeZone: "Asia/Kolkata" })[0]?.graded).toBe(1);
    expect(summarizePracticeWeek(results, [], { weekStart: "2026-11-30", timeZone: "UTC" })).toEqual([]);
  });
});

describe("parseResultRow", () => {
  it("reads table rows and drops malformed ones", () => {
    expect(parseResultRow({ bank_slug: "igcse", question_id: "q1", topic: "Vectors", source: "pepper", grade: "partly", marks_earned: "2.5", marks_available: 5, created_at: "2026-12-01T10:00:00Z" }))
      .toEqual({ bank: "igcse", questionId: "q1", topic: "Vectors", source: "pepper", grade: "partly", marksEarned: 2.5, marksAvailable: 5, at: new Date("2026-12-01T10:00:00Z"), stamp: "2026-12-01T10:00:00Z" });
    expect(parseResultRow({ bank_slug: "igcse", question_id: "q1", source: "self", grade: "maybe", created_at: "2026-12-01T10:00:00Z" })).toBeNull();
    expect(parseResultRow({ bank_slug: "igcse", question_id: "q1", source: "self", grade: "got", created_at: "nope" })).toBeNull();
  });
});
