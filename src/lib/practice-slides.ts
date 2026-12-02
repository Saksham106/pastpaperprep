import type { Announcement } from "@/lib/announcement-pick";
import type { BankSlug } from "@/lib/banks";
import type { CourseTone } from "@/components/CourseIcon";
import type { Suggestion } from "@/lib/practice-progress";

/**
 * The practice data the dashboard's "For you" strip shows as slides: a pinned "Continue" slide and at most one
 * Pepper tip. Built on the server (src/lib/dashboard-practice.ts), turned into slides in the browser. No AI.
 */
export type PracticeStrip = {
  bank: BankSlug;
  bankName: string;
  tone: CourseTone;
  topic: string | null;
  done: number;
  total: number;
  /** The bank isn't in their plan: counts and the link cover its free questions only. */
  free: boolean;
  /** False when everything they can open there is practised: the button reviews the topic instead. */
  unseenLeft: boolean;
  /** The topic's next unseen question (`unseen=1`), or the topic itself to review. */
  href: string;
  /** Null when streaks are turned off. */
  streak: { weeks: number; thisWeek: number; target: number } | null;
  /** Every tip that applies, most important first; the strip shows the first one not snoozed on this device. */
  suggestions: Suggestion[];
  examChoices: string[];
};

export const CONTINUE_SLIDE_ID = "practice-continue";

export function streakLabel(streak: PracticeStrip["streak"]): string {
  if (!streak) return "Your progress";
  return streak.weeks > 0 ? `${streak.weeks}-week streak` : `${streak.thisWeek} of ${streak.target} this week`;
}

/** "Continue · IB Math AA HL / Geometry and trigonometry / 69 of 134 practised", never dismissible. */
export function continueSlide(practice: PracticeStrip, today = new Date()): Announcement {
  return {
    id: CONTINUE_SLIDE_ID,
    kind: "practice",
    pinned: true,
    eyebrow: `Continue · ${practice.bankName}`,
    title: practice.topic ?? practice.bankName,
    body: practice.total > 0
      ? practice.unseenLeft
        ? `${practice.done} of ${practice.total}${practice.free ? " free" : ""} questions practised`
        : `All ${practice.total}${practice.free ? " free" : ""} questions practised`
      : undefined,
    progress: practice.total > 0 ? { done: practice.done, total: practice.total } : undefined,
    cta: { label: practice.unseenLeft ? "Next question" : "Review", href: practice.href },
    secondary: { label: streakLabel(practice.streak), href: "/progress" },
    tier: -2,
    date: today.toISOString().slice(0, 10),
    bank: practice.bank,
  };
}

/** One Pepper tip as a dismissible slide. Its button goes where the tip points, else back to practice. */
export function tipSlide(tip: Suggestion, practice: PracticeStrip, helperName: string, today = new Date()): Announcement {
  const toProgress = tip.kind === "milestone" || tip.kind === "exam_countdown";
  return {
    id: `tip:${tip.id}`,
    kind: "tip",
    tip: tip.kind,
    eyebrow: helperName,
    title: tip.text,
    cta: tip.action ?? (toProgress ? { label: "Your progress", href: "/progress" } : { label: "Practise now", href: practice.href }),
    ...(tip.kind === "exam_ask" ? { examChoices: practice.examChoices } : {}),
    tier: -1,
    date: today.toISOString().slice(0, 10),
  };
}
