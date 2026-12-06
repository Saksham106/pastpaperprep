import { describe, expect, it } from "vitest";
import { buildConfirmEmail, buildWeeklyEmail, dueWeek, parentUpdatesMode, summariseWeek, weekGradesFrom, weekVerdict } from "@/lib/parent-updates";
import type { PracticeRow } from "@/lib/practice-progress";

const at = (iso: string, bank = "ib-hl", questionId = iso): PracticeRow => ({ bank, questionId, at: new Date(iso) });

describe("weekly parent update rules", () => {
  it("is off unless set", () => {
    expect(parentUpdatesMode(undefined)).toBe("off");
    expect(parentUpdatesMode("yes")).toBe("off");
    expect(parentUpdatesMode("dry_run")).toBe("dry_run");
    expect(parentUpdatesMode("send")).toBe("send");
  });

  it("is due on the student's local Monday and covers the week just ended", () => {
    // Monday 7 Dec 2026, 07:13 UTC.
    const morning = new Date("2026-12-07T07:13:00Z");
    expect(dueWeek(morning, "Asia/Kolkata")).toEqual({ due: true, weekStart: "2026-11-30", weekEnd: "2026-12-06" });
    expect(dueWeek(morning, "America/Los_Angeles").due).toBe(false);
    expect(dueWeek(new Date("2026-12-07T19:13:00Z"), "America/Los_Angeles")).toEqual({ due: true, weekStart: "2026-11-30", weekEnd: "2026-12-06" });
    expect(dueWeek(new Date("2026-12-07T19:13:00Z"), "Asia/Tokyo"), "Tuesday morning in Tokyo can still retry").toEqual({ due: true, weekStart: "2026-11-30", weekEnd: "2026-12-06" });
    expect(dueWeek(new Date("2026-12-09T07:13:00Z"), "Asia/Tokyo").due).toBe(false);
    expect(dueWeek(morning, "Not/AZone")).toEqual({ due: true, weekStart: "2026-11-30", weekEnd: "2026-12-06" });
  });

  it("counts the week's questions per subject in the student's zone, and hides the streak when it's off", () => {
    const rows = [
      at("2026-11-29T20:00:00Z"), // Mon 30 Nov 01:30 in Kolkata: inside
      at("2026-12-01T10:00:00Z", "ib-physics-hl"),
      at("2026-12-02T10:00:00Z"),
      at("2026-12-06T19:00:00Z"), // Mon 7 Dec 00:30 in Kolkata: outside
      at("2026-12-02T10:00:00Z", "not-a-bank"),
    ];
    const now = new Date("2026-12-07T07:13:00Z");
    const summary = summariseWeek(rows, { weekStart: "2026-11-30", timeZone: "Asia/Kolkata", now, streaksOn: true });
    expect(summary.practised).toBe(3);
    expect(summary.days).toBe(3);
    expect(summary.banks).toEqual([{ name: expect.any(String), count: 2 }, { name: expect.any(String), count: 1 }]);
    expect(summary.streak).toBe(0);
    expect(summariseWeek(rows, { weekStart: "2026-11-30", timeZone: "Asia/Kolkata", now, streaksOn: false }).streak).toBeNull();
  });

  it("says how much they practised, how it went in one line, and carries one-click unsubscribe headers", () => {
    const email = buildWeeklyEmail({
      to: "p@example.com", name: "Al<ex", weekStart: "2026-11-30",
      summary: { practised: 34, days: 4, banks: [{ name: "IB Math AA HL", count: 34 }], streak: 4, grades: null },
      unsubscribeUrl: "https://pastpaperprep.com/parent-updates/stop/t", oneClickUrl: "https://pastpaperprep.com/api/parent-updates/unsubscribe?t=t",
    });
    expect(email.subject).toBe("Al<ex's week: 34 questions practised");
    expect(email.html).toContain("Al&lt;ex");
    expect(email.html).not.toContain("Al<ex");
    expect(email.html).toContain('<meta name="viewport"');
    expect(email.text).toContain("30 Nov – 6 Dec");
    expect(email.text).toContain("Al<ex practised on 4 days this week and answered 34 questions. That's 4 weeks in a row.");
    expect(email.text).toContain("IB Math AA HL: 34 questions");
    expect(email.text).not.toContain("Based on their scores");
    expect(email.headers).toEqual({ "List-Unsubscribe": "<https://pastpaperprep.com/api/parent-updates/unsubscribe?t=t>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });

    const graded = buildWeeklyEmail({
      to: "p@example.com", name: "Alex", weekStart: "2026-11-30",
      summary: { practised: 10, days: 1, banks: [], streak: 1, grades: { got: 7, partly: 2, missed: 1, questions: [] } },
      unsubscribeUrl: "u", oneClickUrl: "o",
    });
    expect(graded.text).toContain("Alex practised on 1 day this week and answered 10 questions.");
    expect(graded.text).not.toContain("in a row");
    expect(graded.text).toContain("Based on their scores, we think Alex did well this week.");
    expect(graded.text).not.toMatch(/\d+ right|%/);

    const quiet = buildWeeklyEmail({ to: "p@example.com", name: "Alex", weekStart: "2026-11-30", summary: { practised: 0, days: 0, banks: [], streak: null, grades: { got: 0, partly: 0, missed: 5, questions: [] } }, unsubscribeUrl: "u", oneClickUrl: "o" });
    expect(quiet.subject).toBe("Alex's week");
    expect(quiet.text).toContain("Alex didn't practise on PastPaperPrep this week.");
    expect(quiet.text).not.toContain("tough");
  });

  it("gives one kind line on how the week went, only with enough answers marked", () => {
    expect(weekVerdict("Alex", { got: 2, partly: 0, missed: 0, questions: [] })).toBeNull();
    expect(weekVerdict("Alex", null)).toBeNull();
    expect(weekVerdict("Alex", { got: 5, partly: 2, missed: 1, questions: [] })?.tone).toBe("good");
    expect(weekVerdict("Alex", { got: 2, partly: 2, missed: 2, questions: [] })?.tone).toBe("steady");
    expect(weekVerdict("Alex", { got: 0, partly: 1, missed: 4, questions: [] })).toEqual({ tone: "hard", line: "Alex took on some tough questions this week. Going back over them is the best next step." });
  });

  it("asks the parent to confirm, and never includes the student's email", () => {
    const email = buildConfirmEmail({ to: "p@example.com", name: "Alex", confirmUrl: "https://pastpaperprep.com/parent-updates/confirm/x" });
    expect(email.subject).toBe("Alex wants to send you weekly practice updates");
    expect(email.text).toContain("Nothing is sent unless you confirm");
    expect(email.text).not.toContain("p@example.com");
    expect(email.html).toContain("Yes, send me updates");
  });

  it("takes this week's latest result per question, self or Pepper alike, in the student's zone", () => {
    const row = (questionId: string, grade: "got" | "partly" | "missed", at: string, source: "self" | "pepper" = "self") =>
      ({ bank: "ib-hl", questionId, topic: null, source, grade, marksEarned: source === "pepper" ? 2 : null, marksAvailable: source === "pepper" ? 5 : null, at: new Date(at) });
    const grades = weekGradesFrom([
      row("q1", "missed", "2026-12-01T09:00:00Z"),
      row("q1", "got", "2026-12-03T09:00:00Z"), // latest wins
      row("q2", "partly", "2026-12-02T09:00:00Z", "pepper"),
      row("q3", "got", "2026-11-29T20:00:00Z"), // Mon 30 Nov in Kolkata: inside
      row("q4", "got", "2026-12-06T19:00:00Z"), // Mon 7 Dec in Kolkata: outside
    ], { weekStart: "2026-11-30", timeZone: "Asia/Kolkata" });
    expect(grades).toMatchObject({ got: 2, partly: 1, missed: 0 });
    expect(grades?.questions.map((question) => question.questionId).sort()).toEqual(["q1", "q2", "q3"]);
    expect(weekGradesFrom([], { weekStart: "2026-11-30", timeZone: "UTC" })).toBeNull();
  });

  it("counts a question graded this week once, even with a first attempt the same week", () => {
    const rows = [{ bank: "ib-hl", questionId: "q1", at: new Date("2026-12-01T10:00:00Z") }];
    const grades = { got: 1, partly: 0, missed: 0, questions: [{ bank: "ib-hl", questionId: "q1", day: "2026-12-02" }, { bank: "ib-hl", questionId: "old", day: "2026-12-04" }] };
    const summary = summariseWeek(rows, { weekStart: "2026-11-30", timeZone: "UTC", now: new Date("2026-12-07T07:00:00Z"), streaksOn: false, grades });
    expect(summary).toMatchObject({ practised: 2, days: 2, banks: [{ name: "IB Math AA HL", count: 2 }] });
  });
});
