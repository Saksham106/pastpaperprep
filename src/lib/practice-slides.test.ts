import { describe, expect, it } from "vitest";
import { continueSlide, streakLabel, tipSlide, type PracticeStrip } from "@/lib/practice-slides";

const practice: PracticeStrip = {
  bank: "ib-hl", bankName: "IB Math AA HL", tone: "math", topic: "Calculus", done: 46, total: 225, free: false, unseenLeft: true, href: "/banks/ib-hl?topic=Calculus&unseen=1",
  streak: { weeks: 4, thisWeek: 2, target: 5 }, suggestions: [], examChoices: ["2026-12", "2027-01"],
};

describe("practice slides", () => {
  it("builds a pinned Continue slide that leads the strip", () => {
    expect(continueSlide(practice)).toMatchObject({
      kind: "practice", pinned: true, eyebrow: "Continue · IB Math AA HL", title: "Calculus", body: "46 of 225 questions practised",
      progress: { done: 46, total: 225 }, cta: { label: "Next question", href: practice.href }, secondary: { label: "4-week streak", href: "/progress" },
    });
    expect(continueSlide(practice).tier).toBeLessThan(0);
    expect(continueSlide({ ...practice, topic: null, total: 0 })).toMatchObject({ title: "IB Math AA HL", body: undefined, progress: undefined });
  });

  it("labels the streak link, or just 'Your progress' when streaks are off", () => {
    expect(streakLabel({ weeks: 0, thisWeek: 2, target: 5 })).toBe("2 of 5 this week");
    expect(streakLabel(null)).toBe("Your progress");
  });

  it("turns a tip into a dismissible slide whose button goes where the tip points", () => {
    expect(tipSlide({ kind: "coverage", id: "coverage:Probability", text: "x", action: { label: "Try it", href: "/t" } }, practice, "Pepper"))
      .toMatchObject({ kind: "tip", tip: "coverage", eyebrow: "Pepper", cta: { label: "Try it", href: "/t" } });
    expect(tipSlide({ kind: "streak_risk", id: "streak_risk", text: "x" }, practice, "Pepper").cta).toEqual({ label: "Practise now", href: practice.href });
    expect(tipSlide({ kind: "milestone", id: "milestone:questions-100", text: "x" }, practice, "Pepper").cta).toEqual({ label: "Your progress", href: "/progress" });
    expect(tipSlide({ kind: "exam_ask", id: "exam_ask", text: "x" }, practice, "Pepper").examChoices).toEqual(practice.examChoices);
    expect(tipSlide({ kind: "back", id: "back", text: "x" }, practice, "Pepper").pinned).toBeUndefined();
  });
});
