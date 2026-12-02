import { HELPER_NAME } from "@/lib/helper/config";
import { coverageGap, examMonthChoices, milestones, nextQuestionHref, practiceSuggestions, WEEK_TARGET } from "@/lib/practice-progress";
import { bankProgress, loadPracticeSnapshot } from "@/lib/practice-progress-server";
import { createClient } from "@/lib/supabase/server";
import { PracticeContinueRow, type PracticeContinueRowProps } from "@/components/practice/PracticeContinueRow";
import { PracticeTimeZone } from "@/components/practice/PracticeTimeZone";

/** The row's data, or null for an account that hasn't practised yet. Any read failure is null too. */
export async function dashboardPracticeProps(userId: string): Promise<PracticeContinueRowProps | null> {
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
      userId,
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

/**
 * Streams into the dashboard after the page shell: nothing for an account that hasn't practised yet, otherwise the
 * one "continue" row. A read failure hides the row rather than breaking the dashboard.
 */
export async function DashboardPractice({ userId }: { userId: string }) {
  const props = await dashboardPracticeProps(userId);
  return props ? <PracticeContinueRow {...props} /> : <PracticeTimeZone />;
}
