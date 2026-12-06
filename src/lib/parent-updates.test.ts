import { describe, expect, it } from "vitest";
import { buildConfirmEmail, buildWeeklyEmail, dueWeek, parentUpdatesMode, summariseWeek, weekGradesFrom } from "@/lib/parent-updates";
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
    expect(summary.banks).toEqual([{ name: expect.any(String), count: 2 }, { name: expect.any(String), count: 1 }]);
    expect(summary.streak).toBe(0);
    expect(summariseWeek(rows, { weekStart: "2026-11-30", timeZone: "Asia/Kolkata", now, streaksOn: false }).streak).toBeNull();
  });

  it("shows only rows with data, escapes the name, and carries one-click unsubscribe headers", () => {
    const email = buildWeeklyEmail({
      to: "p@example.com", name: "Al<ex", weekStart: "2026-11-30",
      summary: { practised: 34, banks: [{ name: "IB Maths AA HL", count: 34 }], streak: 4, grades: null },
      unsubscribeUrl: "https://pastpaperprep.com/parent-updates/stop/t", oneClickUrl: "https://pastpaperprep.com/api/parent-updates/unsubscribe?t=t",
    });
    expect(email.subject).toBe("Al<ex's week: 34 questions practised");
    expect(email.html).toContain("Al&lt;ex");
    expect(email.html).not.toContain("Al<ex");
    expect(email.text).toContain("30 Nov – 6 Dec");
    expect(email.text).toContain("34 questions practised · 4 weeks in a row");
    expect(email.html).toContain('<meta name="viewport"');
    expect(email.text).not.toContain("Self-marked");
    expect(email.text).not.toContain("Pepper");
    expect(email.headers).toEqual({ "List-Unsubscribe": "<https://pastpaperprep.com/api/parent-updates/unsubscribe?t=t>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });

    const graded = buildWeeklyEmail({
      to: "p@example.com", name: "Alex", weekStart: "2026-11-30",
      summary: { practised: 10, banks: [], streak: null, grades: { got: 5, partly: 3, missed: 2, pepperEarned: 22, pepperAvailable: 30, weakTopics: ["Vectors", "Probability", "Calculus", "Extra"] } },
      unsubscribeUrl: "u", oneClickUrl: "o",
    });
    expect(graded.text).toContain("73% AI-marked score");
    expect(graded.text).toContain("How Alex marked their answers: 5 right, 3 partly, 2 missed");
    expect(graded.text).toContain("Topics to work on: Vectors, Probability, Calculus");
    expect(graded.text).not.toContain("in a row");

    const quiet = buildWeeklyEmail({ to: "p@example.com", name: "Alex", weekStart: "2026-11-30", summary: { practised: 0, banks: [], streak: null, grades: null }, unsubscribeUrl: "u", oneClickUrl: "o" });
    expect(quiet.subject).toBe("Alex's week");
    expect(quiet.text).toContain("Alex didn't practise on PastPaperPrep this week.");
  });

  it("asks the parent to confirm, and never includes the student's email", () => {
    const email = buildConfirmEmail({ to: "p@example.com", name: "Alex", confirmUrl: "https://pastpaperprep.com/parent-updates/confirm/x" });
    expect(email.subject).toBe("Alex wants to send you weekly practice updates");
    expect(email.text).toContain("Nothing is sent unless you confirm");
    expect(email.text).not.toContain("p@example.com");
    expect(email.html).toContain("Yes, send me updates");
  });

  it("adds up a week's grades across banks, keeping three topics", () => {
    const bank = (got: number, partly: number, missed: number, earned: number, available: number, topics: string[]) => ({
      bank: "b", practised: 0, graded: got + partly + missed, got, partly, missed, pepper: { earned, available },
      weakTopics: topics.map((topic) => ({ bank: "b", topic, graded: 2, right: 0, score: 0, retry: 2 })),
    });
    expect(weekGradesFrom([bank(3, 1, 1, 4, 10, ["Vectors", "Probability"]), bank(2, 0, 1, 0, 0, ["Vectors", "Calculus", "Extra"])]))
      .toEqual({ got: 5, partly: 1, missed: 2, pepperEarned: 4, pepperAvailable: 10, weakTopics: ["Vectors", "Probability", "Calculus"] });
    expect(weekGradesFrom([])).toBeNull();
    expect(weekGradesFrom([bank(0, 0, 0, 0, 0, [])])).toBeNull();
  });
});
