"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { CORE_GRADES, ibDiplomaResult, type CoreGrade, type IbLevel, type IbSubject } from "@/lib/grade-calculator/ib";
import { calculatorSeries, igcseGrade, type CalculatorSeries } from "@/lib/grade-calculator/igcse";
import type { SubjectThresholds } from "@/lib/grade-thresholds";
import { trackProductEvent } from "@/lib/product-analytics";

/** One chunk per subject, fetched when the IGCSE tab needs it, so the page itself carries no threshold tables. */
const THRESHOLD_LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
  "igcse-maths-0580": () => import("@/data/grade-thresholds/igcse-maths-0580.json"),
  "igcse-additional-maths-0606": () => import("@/data/grade-thresholds/igcse-additional-maths-0606.json"),
  "igcse-biology-0610": () => import("@/data/grade-thresholds/igcse-biology-0610.json"),
  "igcse-chemistry-0620": () => import("@/data/grade-thresholds/igcse-chemistry-0620.json"),
  "igcse-physics-0625": () => import("@/data/grade-thresholds/igcse-physics-0625.json"),
  "igcse-coordinated-sciences-0654": () => import("@/data/grade-thresholds/igcse-coordinated-sciences-0654.json"),
  "igcse-economics-0455": () => import("@/data/grade-thresholds/igcse-economics-0455.json"),
};

export type CalculatorSubjectLink = { slug: string; name: string; practiceHref?: string };
type Tab = "ib" | "igcse";

const STARTING_SUBJECTS: IbSubject[] = [
  { level: "HL", grade: 6 }, { level: "HL", grade: 5 }, { level: "HL", grade: 5 },
  { level: "SL", grade: 6 }, { level: "SL", grade: 6 }, { level: "SL", grade: 5 },
];

let usedThisVisit = false;
function trackUse(tool: Tab) {
  if (usedThisVisit) return;
  usedThisVisit = true;
  trackProductEvent("grade_calculator_used", { tool });
}

export function GradeCalculator({ subjects }: { subjects: readonly CalculatorSubjectLink[] }) {
  const [tab, setTab] = useState<Tab>("ib");
  // The IGCSE panel loads on first open, then stays mounted so its marks survive switching tabs.
  const [igcseOpened, setIgcseOpened] = useState(false);
  const openTab = (next: Tab) => {
    setTab(next);
    if (next === "igcse") setIgcseOpened(true);
  };
  const [igcseSubject, setIgcseSubject] = useState(subjects[0]?.slug ?? "");
  useEffect(() => {
    // #igcse or #igcse/<subject-slug> opens the IGCSE tab (linked from the grade-threshold pages).
    const [hashTab, slug] = window.location.hash.slice(1).split("/");
    if (hashTab !== "igcse") return;
    queueMicrotask(() => {
      openTab("igcse");
      if (slug && subjects.some((subject) => subject.slug === slug)) setIgcseSubject(slug);
    });
  }, [subjects]);
  return (
    <div className="grade-calc">
      <div className="grade-calc-tabs" role="tablist" aria-label="Calculator">
        <button type="button" role="tab" id="grade-calc-tab-ib" aria-controls="grade-calc-ib" aria-selected={tab === "ib"} onClick={() => openTab("ib")}>IB Diploma points</button>
        <button type="button" role="tab" id="grade-calc-tab-igcse" aria-controls="grade-calc-igcse" aria-selected={tab === "igcse"} onClick={() => openTab("igcse")}>IGCSE grade from marks</button>
      </div>
      <div role="tabpanel" id="grade-calc-ib" aria-labelledby="grade-calc-tab-ib" hidden={tab !== "ib"}><IbCalculator /></div>
      <div role="tabpanel" id="grade-calc-igcse" aria-labelledby="grade-calc-tab-igcse" hidden={tab !== "igcse"}>
        {igcseOpened ? <IgcseCalculator subjects={subjects} subject={igcseSubject} onSubject={setIgcseSubject} /> : null}
      </div>
    </div>
  );
}

function IbCalculator() {
  const [rows, setRows] = useState<IbSubject[]>(STARTING_SUBJECTS);
  const [ee, setEe] = useState<CoreGrade>("B");
  const [tok, setTok] = useState<CoreGrade>("C");
  const [cas, setCas] = useState(true);
  const result = ibDiplomaResult({ subjects: rows, ee, tok, cas });
  const update = (index: number, change: Partial<IbSubject>) => {
    trackUse("ib");
    setRows((current) => current.map((row, at) => (at === index ? { ...row, ...change } : row)));
  };
  return (
    <div className="grade-calc-grid">
      <div className="grade-calc-card">
        <table className="grade-calc-table">
          <caption className="sr-only">Your six subjects</caption>
          <thead><tr><th scope="col">Subject</th><th scope="col">Level</th><th scope="col">Grade</th></tr></thead>
          <tbody>{rows.map((row, index) => (
            <tr key={index}>
              <th scope="row">Group {index + 1}</th>
              <td>
                <select aria-label={`Subject ${index + 1} level`} value={row.level} onChange={(event) => update(index, { level: event.target.value as IbLevel })}>
                  <option value="HL">HL</option><option value="SL">SL</option>
                </select>
              </td>
              <td>
                <div className="grade-calc-segments" role="radiogroup" aria-label={`Subject ${index + 1} grade`}>
                  {[1, 2, 3, 4, 5, 6, 7].map((grade) => (
                    <button type="button" role="radio" aria-checked={row.grade === grade} key={grade} onClick={() => update(index, { grade })}>{grade}</button>
                  ))}
                </div>
              </td>
            </tr>
          ))}</tbody>
        </table>
        <div className="grade-calc-core">
          <label>Extended Essay <select value={ee} onChange={(event) => { trackUse("ib"); setEe(event.target.value as CoreGrade); }}>{CORE_GRADES.map((grade) => <option key={grade}>{grade}</option>)}</select></label>
          <label>TOK <select value={tok} onChange={(event) => { trackUse("ib"); setTok(event.target.value as CoreGrade); }}>{CORE_GRADES.map((grade) => <option key={grade}>{grade}</option>)}</select></label>
          <label className="grade-calc-check"><input type="checkbox" checked={cas} onChange={(event) => { trackUse("ib"); setCas(event.target.checked); }} /> CAS complete</label>
        </div>
      </div>
      <aside className="grade-calc-card grade-calc-result" aria-live="polite">
        <p className="eyebrow">Your total</p>
        <p className="grade-calc-big">{result.total}<small> / 45</small></p>
        <p className="grade-calc-muted">{result.subjectPoints} subject points + {result.bonus} bonus</p>
        <p className={`grade-calc-pill ${result.awarded ? "is-pass" : "is-fail"}`}>{result.awarded ? "Diploma awarded" : "Diploma not awarded"}</p>
        <ul className="grade-calc-checks">
          {result.checks.map((check) => <li key={check.id} className={check.ok ? "is-ok" : "is-no"}><span aria-hidden="true">{check.ok ? "✓" : "✕"}</span>{check.label}{check.ok ? "" : " (not met)"}</li>)}
        </ul>
        <Link className="button primary" href="/past-papers/ib">Free IB past papers</Link>
      </aside>
    </div>
  );
}

function IgcseCalculator({ subjects, subject, onSubject }: { subjects: readonly CalculatorSubjectLink[]; subject: string; onSubject: (slug: string) => void }) {
  const [loaded, setLoaded] = useState<{ slug: string; series: CalculatorSeries[] } | null>(null);
  const [seriesCode, setSeriesCode] = useState("");
  const [optionId, setOptionId] = useState("");
  // Keyed by subject, series and paper: a mark belongs to one sitting of one paper.
  const [marks, setMarks] = useState<Record<string, string>>({});
  const request = useRef(0);
  useEffect(() => {
    const ticket = ++request.current;
    void THRESHOLD_LOADERS[subject]?.().then((module) => {
      if (ticket !== request.current) return;
      const series = calculatorSeries(module.default as SubjectThresholds);
      setLoaded({ slug: subject, series });
      setSeriesCode(series[0]?.code ?? "");
      setOptionId(series[0]?.options[0]?.id ?? "");
    });
  }, [subject]);
  const series = loaded?.slug === subject ? loaded.series : null;
  const current = series?.find((entry) => entry.code === seriesCode) ?? series?.[0];
  const option = current?.options.find((entry) => entry.id === optionId) ?? current?.options[0];
  const markKey = (paperCode: string) => `${subject}|${current?.code ?? ""}|${paperCode}`;
  const entries = useMemo(() => option?.papers.map((paper) => {
    const raw = (marks[`${subject}|${current?.code ?? ""}|${paper.code}`] ?? "").trim();
    const value = Number(raw);
    const valid = raw !== "" && Number.isInteger(value) && value >= 0 && value <= paper.maxMark;
    return { paper, raw, value, valid };
  }) ?? [], [option, marks, subject, current]);
  const invalid = entries.filter(({ raw, valid }) => raw !== "" && !valid);
  const complete = entries.length > 0 && entries.every(({ valid }) => valid);
  const result = option && complete ? igcseGrade(option, entries.map(({ value }) => value)) : null;
  const meta = subjects.find((entry) => entry.slug === subject);
  return (
    <div className="grade-calc-grid">
      <div className="grade-calc-card">
        <div className="grade-calc-pickers">
          <label>Subject <select value={subject} onChange={(event) => onSubject(event.target.value)}>{subjects.map((entry) => <option key={entry.slug} value={entry.slug}>{entry.name}</option>)}</select></label>
          <label>Series <select value={current?.code ?? ""} disabled={!series} onChange={(event) => {
            const next = series?.find((entry) => entry.code === event.target.value);
            setSeriesCode(event.target.value);
            // Keep the same papers when the new series has them.
            if (next && !next.options.some((entry) => entry.id === option?.id)) setOptionId(next.options[0]?.id ?? "");
          }}>{series?.map((entry) => <option key={entry.code} value={entry.code}>{entry.series}</option>)}</select></label>
          <label>Papers you sat <select value={option?.id ?? ""} disabled={!series} onChange={(event) => setOptionId(event.target.value)}>{current?.options.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select></label>
        </div>
        {option ? (
          <table className="grade-calc-table">
            <caption className="sr-only">Your mark on each paper</caption>
            <thead><tr><th scope="col">Paper</th><th scope="col">Your mark</th><th scope="col">Out of</th>{option.papers[0].weight !== null ? <th scope="col">Weight</th> : null}</tr></thead>
            <tbody>{option.papers.map((paper) => (
              <tr key={paper.code}>
                <th scope="row">{paper.label}</th>
                <td><input type="number" inputMode="numeric" min={0} max={paper.maxMark} aria-label={`Mark on paper ${paper.code}`} aria-invalid={invalid.some((entry) => entry.paper.code === paper.code) || undefined} value={marks[markKey(paper.code)] ?? ""} onChange={(event) => {
                  trackUse("igcse");
                  const key = markKey(paper.code), value = event.target.value;
                  setMarks((currentMarks) => ({ ...currentMarks, [key]: value }));
                }} /></td>
                <td>{paper.maxMark}</td>
                {paper.weight !== null ? <td>{Math.round(paper.weight * 100)}%</td> : null}
              </tr>
            ))}</tbody>
          </table>
        ) : <p className="grade-calc-muted">Loading thresholds…</p>}
        {invalid.length ? <p className="grade-calc-error" role="alert">{invalid.map(({ paper }) => `Paper ${paper.code} is marked out of ${paper.maxMark}: enter a whole number from 0 to ${paper.maxMark}.`).join(" ")}</p> : null}
        {current ? <p className="grade-calc-muted">Thresholds from Cambridge&apos;s {current.series} grade threshold table (<a href={current.sourceUrl} rel="noreferrer">PDF</a>). {option?.papers[0].weight !== null ? "Cambridge weights each paper before adding them up." : "These papers are added up without weighting."}</p> : null}
      </div>
      <aside className="grade-calc-card grade-calc-result" aria-live="polite">
        <p className="eyebrow">Your grade</p>
        <p className="grade-calc-big">{result ? result.grade : "–"}</p>
        {result ? <p className="grade-calc-muted">{result.total} / {result.maxMark}{option?.papers[0].weight !== null ? " weighted" : ""} · {result.next ? `${result.next.marksShort} short of ${result.next.grade}` : "top grade"}</p> : <p className="grade-calc-muted">{invalid.length ? "Fix the marks to see your grade." : "Enter a mark for every paper."}</p>}
        {option ? <ul className="grade-calc-thresholds">{option.grades.map(({ grade, min }) => <li key={grade} className={result?.grade === grade ? "is-current" : undefined}><span>{grade}</span>{min}</li>)}</ul> : null}
        <Link className="button primary" href={meta?.practiceHref ?? `/grade-thresholds/${subject}`}>{meta?.practiceHref ? `Practise ${meta.name} papers` : "All thresholds"}</Link>
      </aside>
    </div>
  );
}
