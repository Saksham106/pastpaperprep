import "server-only";
import { cache } from "react";
import type { BankSlug } from "@/lib/banks";
import { HELPER_NAME } from "@/lib/helper/config";
import { coverageGap, examMonthChoices, lastPractisedLine, milestones, nextQuestionHref, practiceSuggestions, WEEK_TARGET } from "@/lib/practice-progress";
import { bankContinue, loadPracticeSnapshot, practisedTopic } from "@/lib/practice-progress-server";
import type { PracticeStrip } from "@/lib/practice-slides";
import { createClient } from "@/lib/supabase/server";

/** One practice read per request, shared by the strip and the subject rows. */
const practiceSnapshot = cache(async (userId: string) => loadPracticeSnapshot(await createClient(), userId));

/**
 * The strip's practice data, or null for an account that hasn't practised yet. Any read failure is null too.
 * Continue follows the bank of the last actual reveal and counts only what the student can open there.
 */
export async function dashboardPractice(userId: string, includedBanks: readonly BankSlug[]): Promise<PracticeStrip | null> {
  try {
    const snapshot = await practiceSnapshot(userId);
    const last = snapshot?.summary.last;
    const recent = last && snapshot.summary.banks.find((bank) => bank.bank === last.bank);
    if (!snapshot || !recent) return null;
    const { summary, preferences } = snapshot;
    const resume = await bankContinue(recent.bank, recent.questionIds, includedBanks.includes(recent.bank as BankSlug));
    if (!resume) return null;
    const { target } = resume;
    const link = { route: target.route, free: resume.free };

    const gap = coverageGap(target.progress);
    const topicsDone = target.progress.filter((row) => row.done > 0).length;
    const suggestions = preferences.suggestionsOn ? practiceSuggestions({
      summary,
      helperName: HELPER_NAME,
      streaksOn: preferences.streaksOn,
      examPrompt: !preferences.available ? "unavailable" : preferences.examAnswered ? "answered" : "ask",
      examMonth: preferences.examMonth,
      topicName: target.topic,
      gap,
      gapHref: gap ? nextQuestionHref(resume.bank, gap.untouched.topic, link) : undefined,
      milestones: milestones(summary, { bankName: resume.name, done: topicsDone, total: target.progress.length }),
    }) : [];

    return {
      bank: resume.bank,
      bankName: resume.name,
      tone: resume.tone,
      topic: target.topic,
      done: target.done,
      total: target.total,
      free: resume.free,
      unseenLeft: target.unseenLeft,
      href: nextQuestionHref(resume.bank, target.topic, { ...link, review: !target.unseenLeft }),
      streak: preferences.streaksOn ? { weeks: summary.streak, thisWeek: summary.thisWeek, target: WEEK_TARGET } : null,
      suggestions,
      examChoices: examMonthChoices(summary.today),
    };
  } catch {
    return null;
  }
}

export type SubjectLine = { text: string; href?: string };

/**
 * "Your subjects" row lines for the given banks the student has practised: the topic last practised there and when
 * ("Last: Algebra · today"), and that topic for the row's Practise link. Banks not practised yet, or any read failure,
 * get no line and keep their years.
 */
export async function dashboardSubjectLines(userId: string, banks: readonly BankSlug[]): Promise<Record<string, SubjectLine>> {
  try {
    const snapshot = await practiceSnapshot(userId);
    if (!snapshot) return {};
    const { summary } = snapshot;
    const practised = summary.banks.filter((entry) => banks.includes(entry.bank as BankSlug));
    const lines = await Promise.all(practised.map(async (entry) => {
      // Same latest-event order as Continue, so the row and the pinned card name the same topic.
      const topic = await practisedTopic(entry.bank, entry.questionIds);
      const line: SubjectLine = { text: lastPractisedLine(topic, entry.lastDay, summary.today) };
      if (topic) line.href = nextQuestionHref(entry.bank, topic, { review: true });
      return [entry.bank, line] as const;
    }));
    return Object.fromEntries(lines);
  } catch {
    return {};
  }
}
