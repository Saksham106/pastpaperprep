"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, X } from "@phosphor-icons/react/dist/ssr";
import { HelperFace } from "@/components/helper/HelperFace";
import { PAGE_NAVIGATION } from "@/components/PageTransition";
import type { CourseTone } from "@/components/CourseIcon";
import { trackProductEvent } from "@/lib/product-analytics";
import { dismissalKey, monthLabel, pickSuggestion, type Suggestion } from "@/lib/practice-progress";
import { readDismissals, savePreference, trackSuggestion, usePracticeTimeZone, writeDismissal } from "@/components/practice/practice-client";
import styles from "./practice.module.css";

export type PracticeContinueRowProps = {
  userId: string;
  bank: string;
  bankName: string;
  tone: CourseTone;
  topic: string | null;
  done: number;
  total: number;
  href: string;
  /** Null when streaks are turned off. */
  streak: { weeks: number; thisWeek: number; target: number } | null;
  suggestions: Suggestion[];
  examChoices: string[];
};

/**
 * The dashboard's one practice line: where you left off and the next unseen question, a quiet streak link to
 * /progress, and at most one Pepper suggestion. No AI; Pepper only presents it.
 */
export function PracticeContinueRow({ userId, bank, bankName, tone, topic, done, total, href, streak, suggestions, examChoices }: PracticeContinueRowProps) {
  usePracticeTimeZone();
  // The first suggestion renders on the server; once dismissals are read, a snoozed one gives way to the next.
  const [suggestion, setSuggestion] = useState<Suggestion | null>(suggestions[0] ?? null);
  const [examMonth, setExamMonth] = useState(examChoices.slice(1).find((month) => month.endsWith("-05")) ?? examChoices[0] ?? "");
  const [savedMonth, setSavedMonth] = useState<string | null>(null);
  const shown = useRef<string | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads this device's dismissals once after hydration
    setSuggestion(pickSuggestion(suggestions, readDismissals(userId)));
  }, [suggestions, userId]);
  useEffect(() => {
    if (!suggestion || shown.current === suggestion.id) return;
    shown.current = suggestion.id;
    trackSuggestion("shown", suggestion, bank);
  }, [suggestion, bank]);

  function dismiss(item: Suggestion) {
    writeDismissal(userId, dismissalKey(item));
    trackSuggestion("dismissed", item, bank);
    if (item.kind === "exam_ask") {
      void savePreference({ examPrompt: "dismissed" });
      trackProductEvent("practice_exam_prompt_dismissed", {});
    }
    setSuggestion(null);
  }
  async function saveExam(item: Suggestion) {
    if (!examMonth) return;
    trackSuggestion("accepted", item, bank);
    if (await savePreference({ examMonth })) {
      writeDismissal(userId, dismissalKey(item));
      trackProductEvent("practice_exam_month_set", { monthsAway: Math.max(0, examChoices.indexOf(examMonth)) });
      setSavedMonth(examMonth);
    }
  }

  const percent = total > 0 ? Math.max(done > 0 ? 2 : 0, Math.round((100 * done) / total)) : 0;
  return (
    <section className={styles.row} data-subject-tone={tone} aria-label="Continue practising">
      <div className={styles.main}>
        <div className={styles.where}>
          <p className={styles.eyebrow}>Continue · {bankName}</p>
          <p className={styles.topic}><strong>{topic ?? bankName}</strong>{total > 0 && <span> · {done} of {total} practised</span>}</p>
        </div>
        {total > 0 && <span className={styles.bar} aria-hidden="true"><i style={{ width: `${percent}%` }} /></span>}
        <Link transitionTypes={PAGE_NAVIGATION} className="button primary" href={href} onClick={() => trackProductEvent("practice_continue_click", { bank })}>Next question <ArrowRight weight="bold" aria-hidden="true" /></Link>
        <Link transitionTypes={PAGE_NAVIGATION} className={styles.streak} href="/progress" onClick={() => trackProductEvent("progress_page_open", { entry: "dashboard" })}>
          {streak ? streak.weeks > 0 ? `${streak.weeks}-week streak` : `${streak.thisWeek} of ${streak.target} this week` : "Your progress"}
        </Link>
      </div>
      {suggestion && (
        <div className={styles.say} role="status">
          <HelperFace size={24} />
          {suggestion.kind === "exam_ask" ? savedMonth ? <span>Saved: {monthLabel(savedMonth)}. Change it any time in your progress.</span> : (
            <span className={styles.exam}>
              <span>{suggestion.text}</span>
              <select aria-label="Exam month" value={examMonth} onChange={(event) => setExamMonth(event.target.value)}>
                {examChoices.map((month) => <option key={month} value={month}>{monthLabel(month)}</option>)}
              </select>
              <button type="button" className={styles.small} onClick={() => void saveExam(suggestion)}>Save</button>
            </span>
          ) : <span>{suggestion.text}</span>}
          {suggestion.action && <Link transitionTypes={PAGE_NAVIGATION} className={styles.small} href={suggestion.action.href} onClick={() => trackSuggestion("accepted", suggestion, bank)}>{suggestion.action.label}</Link>}
          {!savedMonth && <button type="button" className={styles.dismiss} aria-label={suggestion.kind === "exam_ask" ? "Not now" : "Dismiss"} title={suggestion.kind === "exam_ask" ? "Not now" : "Dismiss"} onClick={() => dismiss(suggestion)}><X aria-hidden="true" /></button>}
        </div>
      )}
    </section>
  );
}

/** Holds the row's height while it streams in, so the course cards below don't jump. */
export function PracticeRowSkeleton() {
  return <div className={`${styles.row} ${styles.skeleton}`} aria-hidden="true" />;
}
