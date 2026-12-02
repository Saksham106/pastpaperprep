import "server-only";
import { HELPER_NAME } from "@/lib/helper/config";
import { coverageGap, examMonthChoices, milestones, nextQuestionHref, practiceSuggestions, WEEK_TARGET } from "@/lib/practice-progress";
import { bankProgress, loadPracticeSnapshot } from "@/lib/practice-progress-server";
import type { PracticeStrip } from "@/lib/practice-slides";
import { createClient } from "@/lib/supabase/server";

/** The strip's practice data, or null for an account that hasn't practised yet. Any read failure is null too. */
export async function dashboardPractice(userId: string): Promise<PracticeStrip | null> {
  try {
    const supabase = await createClient();
    const snapshot = await loadPracticeSnapshot(supabase, userId);
    const recent = snapshot?.summary.banks[0];
    if (!snapshot || !recent) return null;
    const { summary, preferences } = snapshot;
    const progress = await bankProgress(recent.bank, recent.questionIds);
    if (!progress) return null;

    const topicRow = progress.topics.find((row) => row.topic === progress.lastTopic);
    const gap = coverageGap(progress.topics);
    const topicsDone = progress.topics.filter((row) => row.done > 0).length;
    const suggestions = preferences.suggestionsOn ? practiceSuggestions({
      summary,
      helperName: HELPER_NAME,
      streaksOn: preferences.streaksOn,
      examPrompt: !preferences.available ? "unavailable" : preferences.examAnswered ? "answered" : "ask",
      examMonth: preferences.examMonth,
      topicName: progress.lastTopic,
      gap,
      gapHref: gap ? nextQuestionHref(progress.bank, gap.untouched.topic) : undefined,
      milestones: milestones(summary, { bankName: progress.name, done: topicsDone, total: progress.topics.length }),
    }) : [];

    return {
      bank: progress.bank,
      bankName: progress.name,
      tone: progress.tone,
      topic: progress.lastTopic,
      done: topicRow?.done ?? progress.practised,
      total: topicRow?.total ?? progress.questionCount,
      href: nextQuestionHref(progress.bank, progress.lastTopic),
      streak: preferences.streaksOn ? { weeks: summary.streak, thisWeek: summary.thisWeek, target: WEEK_TARGET } : null,
      suggestions,
      examChoices: examMonthChoices(summary.today),
    };
  } catch {
    return null;
  }
}
