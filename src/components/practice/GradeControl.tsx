"use client";

import { useEffect, useRef } from "react";
import { CheckCircle } from "@phosphor-icons/react";
import { GRADE_LABELS, GRADE_QUESTION, GRADES, RESULT_SAVED_EVENT, resultBadge, type Grade, type QuestionResult, type ResultSavedDetail } from "@/lib/practice-results";
import styles from "./grade.module.css";

/** "Did you get it right?" Yes / Partly / No, under a revealed answer. Optional; tap another to change, the same one to clear. */
export function GradeControl({ result, pending, onGrade }: { result?: QuestionResult; pending?: boolean; onGrade: (grade: Grade) => void }) {
  const pepper = result?.source === "pepper" && result.available ? result : null;
  return <div className={styles.row} role="group" aria-label={GRADE_QUESTION}>
    <span className={styles.ask}>{pepper ? `${resultBadge(pepper).replace(" · Pepper", "")} from Pepper. ${GRADE_QUESTION}` : GRADE_QUESTION}</span>
    {GRADES.map((grade) => <button
      key={grade}
      type="button"
      className={`${styles.pill} ${styles[grade]}${result?.grade === grade ? ` ${styles.on}` : ""}`}
      aria-pressed={result?.grade === grade}
      title={result?.grade === grade ? (result.source === "pepper" ? "From Pepper's marking" : "Tap again to clear") : undefined}
      disabled={pending}
      onClick={() => onGrade(grade)}
    ><i aria-hidden="true" />{GRADE_LABELS[grade].button}</button>)}
  </div>;
}

/** The card header's badge: the latest result, or plain "Practised" when revealed but not graded. */
export function ResultBadge({ result, attempted }: { result?: QuestionResult; attempted: boolean }) {
  if (result) return <span className={`${styles.badge} ${styles[result.grade]}`} title={GRADE_LABELS[result.grade].badge}>{resultBadge(result)}</span>;
  if (!attempted) return null;
  return <span className="study-state" title="Practised"><CheckCircle weight="fill" aria-hidden="true" /><span className="action-label">Practised</span></span>;
}

/** Calls back when Pepper saves a mark for a question in this bank (from its panel's stream). */
export function useResultSaved(bank: string | undefined, onSaved: (questionId: string, result: QuestionResult) => void) {
  const callback = useRef(onSaved);
  useEffect(() => { callback.current = onSaved; });
  useEffect(() => {
    if (!bank) return undefined;
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<ResultSavedDetail>).detail;
      if (detail?.bank === bank && typeof detail.questionId === "string") callback.current(detail.questionId, detail.result);
    };
    window.addEventListener(RESULT_SAVED_EVENT, listener);
    return () => window.removeEventListener(RESULT_SAVED_EVENT, listener);
  }, [bank]);
}
