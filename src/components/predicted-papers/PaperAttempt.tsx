"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { createPersistedStore } from "@/components/course-notes/persisted-store";
import { PaperAttemptTimer } from "@/components/PaperAttemptTimer";
import { attemptKey, parseAttempt, partKey, scoreBand, summarise, type Attempt, type AttemptStage } from "@/lib/predicted-papers/attempt";
import type { BundledPaper, BundledQuestion } from "@/lib/predicted-papers/catalog";
import { trackProductEvent } from "@/lib/product-analytics";
import { PaperText } from "./PaperText";
import styles from "./predicted-papers.module.css";

type Props = {
  subject: string;
  slug: string;
  bankSlug: string;
  sha: string;
  free: boolean;
  paper: BundledPaper;
};

/** "b(ii)" → "(b)(ii)", "a" → "(a)", "" → "". */
export const partLabel = (label: string) => label.replace(/^([a-z])\(([ivx]+)\)$/, "($1)($2)").replace(/^([a-z]|[ivx]+)$/, "($1)");

/** IB papers have Section A (short response) and Section B (the last three, extended response); Cambridge papers have none. */
export function paperSections(paper: BundledPaper): { title: string | null; questions: BundledQuestion[] }[] {
  const qs = paper.questions;
  if (paper.meta.board !== "ib" || qs.length <= 3) return [{ title: null, questions: qs }];
  return [{ title: "Section A", questions: qs.slice(0, -3) }, { title: "Section B", questions: qs.slice(-3) }];
}

const stores = new Map<string, ReturnType<typeof createPersistedStore>>();
const storeFor = (key: string) => {
  let store = stores.get(key);
  if (!store) { store = createPersistedStore(key, `${key}:change`); stores.set(key, store); }
  return store;
};
const serverSnapshot = () => null;

/** The attempt lives in this browser only; the server and first render see a fresh one. */
function useAttempt(subject: string, slug: string, sha: string) {
  const store = storeFor(attemptKey(subject, slug));
  const raw = useSyncExternalStore(store.subscribe, store.read, serverSnapshot);
  const attempt = useMemo(() => parseAttempt(raw, sha), [raw, sha]);
  const setAttempt = useCallback((next: Attempt) => store.write(JSON.stringify(next)), [store]);
  return [attempt, setAttempt] as const;
}

export function PaperAttempt({ subject, slug, bankSlug, sha, free, paper }: Props) {
  const [attempt, setAttempt] = useAttempt(subject, slug, sha);
  const summary = useMemo(() => summarise(paper, attempt), [paper, attempt]);
  const analytics = useMemo(() => ({ bank: bankSlug, paper: paper.meta.paper, set: paper.meta.set, access: free ? "free" : "paid" }), [bankSlug, paper, free]);
  useEffect(() => { trackProductEvent("predicted_paper_open", analytics); }, [analytics]);

  const setStage = (stage: AttemptStage) => {
    if (stage === "marking" && attempt.stage === "sitting") trackProductEvent("predicted_paper_mark_open", analytics);
    if (stage === "results") trackProductEvent("predicted_paper_complete", { ...analytics, score_band: scoreBand(summary.scored, summary.max), questions_marked: summary.questionsMarked });
    setAttempt({ ...attempt, stage });
    window.scrollTo({ top: 0 });
  };
  const marking = attempt.stage !== "sitting";

  return (
    <div className={styles.attempt} data-stage={attempt.stage}>
      <div className={styles.bar} data-bar>
        {/* One sticky bar. Sitting: the timer (marking stops it; Start again mounts a fresh one; no analyticsBank, so it
            is not counted as a past-paper timer start). Marking: the running score in its place. */}
        {attempt.stage === "sitting" ? <PaperAttemptTimer durationMinutes={paper.meta.durationMinutes} /> : attempt.stage === "marking" ? <Progress summary={summary} /> : <span />}
        <div className={styles.barActions}>
          <button type="button" className={`button secondary ${styles.printButton}`} onClick={() => window.print()}>Print or save PDF</button>
          {attempt.stage === "sitting" && <button type="button" className="button primary" onClick={() => setStage("marking")}>Mark my paper</button>}
          {attempt.stage === "marking" && <button type="button" className="button primary" onClick={() => setStage("results")}>See my results</button>}
          {attempt.stage === "results" && <button type="button" className="button secondary" onClick={() => setStage("marking")}>Back to marking</button>}
        </div>
      </div>

      {attempt.stage === "results" ? (
        <Results summary={summary} bankSlug={bankSlug} onRestart={() => setAttempt({ sha, stage: "sitting", answers: {}, marks: {} })} />
      ) : (
        <>
          <p className={styles.lead}>
            {marking
              ? "Mark each part with the mark scheme. Your total updates as you go."
              : "Answer on screen or on paper. When you finish, mark each question with the mark scheme and see a worked solution."}
          </p>
          {paperSections(paper).map((section) => {
            const list = (
              <ol className={styles.questions}>
                {section.questions.map((q) => (
                  <Question
                    key={q.number}
                    question={q}
                    marking={marking}
                    attempt={attempt}
                    onAnswer={(key, value) => setAttempt({ ...attempt, answers: { ...attempt.answers, [key]: value } })}
                    onMark={(key, value) => setAttempt({ ...attempt, marks: { ...attempt.marks, [key]: value } })}
                  />
                ))}
              </ol>
            );
            if (!section.title) return <div key="all">{list}</div>;
            const id = `section-${section.title.slice(-1).toLowerCase()}`;
            return <section key={id} aria-labelledby={id}><h2 id={id} className={styles.sectionTitle}>{section.title}</h2>{list}</section>;
          })}
          {marking && <button type="button" className="button primary" onClick={() => setStage("results")}>See my results</button>}
        </>
      )}
    </div>
  );
}

function Question({ question: q, marking, attempt, onAnswer, onMark }: {
  question: BundledQuestion;
  marking: boolean;
  attempt: Attempt;
  onAnswer: (key: string, value: string) => void;
  onMark: (key: string, value: number) => void;
}) {
  return (
    <li className={styles.question} id={`q${q.number}`}>
      <div className={styles.questionHead}>
        <span className={styles.number}>{q.number}</span>
        <span className={styles.questionMarks}>{q.marks} {q.marks === 1 ? "mark" : "marks"}</span>
      </div>
      <PaperText text={q.stem} className={styles.text} />
      {q.diagramSvg && <div className={styles.diagram} role="img" aria-label={`Diagram for question ${q.number}`} dangerouslySetInnerHTML={{ __html: q.diagramSvg }} />}
      {q.parts.map((part) => {
        const key = partKey(q.number, part.label);
        const rows = q.markScheme.filter((row) => row.part === part.label);
        const given = attempt.marks[key];
        return (
          <div key={key} className={styles.part}>
            <div className={styles.partBody}>
              {part.label && <span className={styles.partLabel}>{partLabel(part.label)}</span>}
              <PaperText text={part.text} className={styles.text} />
              <span className={styles.partMarks}>[{part.marks}]</span>
            </div>
            {!marking ? (
              <label className={styles.answer}>
                <span className={styles.visuallyHidden}>Your answer to question {q.number}{part.label ? ` part ${partLabel(part.label)}` : ""}</span>
                <textarea rows={1} placeholder="Your answer (optional)" value={attempt.answers[key] ?? ""} onChange={(e) => onAnswer(key, e.target.value)} />
              </label>
            ) : (
              <div className={styles.marking}>
                {attempt.answers[key] && <p className={styles.yourAnswer}><span>Your answer:</span> {attempt.answers[key]}</p>}
                <table className={styles.scheme}>
                  <thead><tr><th scope="col">Answer</th><th scope="col">Marks</th><th scope="col">Guidance</th></tr></thead>
                  <tbody>
                    {rows.map((row, i) => (
                      <tr key={i}>
                        <td><PaperText text={row.answer} /></td>
                        <td className={styles.schemeMarks}>{row.marks}</td>
                        <td><PaperText text={row.guidance} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <fieldset className={styles.markPicker}>
                  <legend>Your mark{part.label ? ` for ${partLabel(part.label)}` : ""}</legend>
                  {Array.from({ length: part.marks + 1 }, (_, m) => (
                    <button key={m} type="button" aria-pressed={given === m} className={given === m ? styles.picked : undefined} onClick={() => onMark(key, m)}>{m}</button>
                  ))}
                </fieldset>
              </div>
            )}
          </div>
        );
      })}
      {marking && (
        <details className={styles.worked}>
          <summary>Worked solution</summary>
          <PaperText text={q.workedSolution} className={styles.text} />
        </details>
      )}
    </li>
  );
}

function Progress({ summary }: { summary: ReturnType<typeof summarise> }) {
  return (
    <div className={styles.progress} role="status">
      <strong>{summary.scored}</strong> / {summary.max} so far<span className={styles.progressDetail}> · marked {summary.questionsMarked} of {summary.questions} questions</span>
    </div>
  );
}

function Results({ summary, bankSlug, onRestart }: { summary: ReturnType<typeof summarise>; bankSlug: string; onRestart: () => void }) {
  const weak = summary.topics.filter((t) => t.available > 0 && t.scored / t.available < 0.7);
  return (
    <section className={styles.results} aria-labelledby="results-title">
      <h2 id="results-title">Your result</h2>
      <p className={styles.total}><strong>{summary.scored}</strong> / {summary.max}</p>
      {summary.questionsMarked < summary.questions && <p className={styles.muted}>You marked {summary.questionsMarked} of {summary.questions} questions. Unmarked parts count as 0.</p>}
      {summary.topics.length > 0 && (
        <table className={styles.topicTable}>
          <thead><tr><th scope="col">Topic</th><th scope="col">Marks</th></tr></thead>
          <tbody>{summary.topics.map((t) => <tr key={t.topic}><td>{t.topic}</td><td>{t.scored} / {t.available}</td></tr>)}</tbody>
        </table>
      )}
      {weak.length > 0 && (
        <>
          <h3>Practise where you dropped marks</h3>
          <ul className={styles.links}>
            {weak.map((t) => <li key={t.topic}><Link href={`/banks/${bankSlug}?topic=${encodeURIComponent(t.topic)}`}>{t.topic} questions</Link></li>)}
          </ul>
        </>
      )}
      <button type="button" className="button secondary" onClick={onRestart}>Start again</button>
    </section>
  );
}
