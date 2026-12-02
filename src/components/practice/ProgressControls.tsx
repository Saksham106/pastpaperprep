"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { trackProductEvent } from "@/lib/product-analytics";
import { isPaperMarked, monthLabel } from "@/lib/practice-progress";
import { savePreference, usePracticeTimeZone } from "@/components/practice/practice-client";
import styles from "./progress.module.css";

/** Page-view event and the time-zone cookie. */
export function ProgressView({ practised }: { practised: boolean }) {
  usePracticeTimeZone();
  useEffect(() => { trackProductEvent("progress_page_view", { practised }); }, [practised]);
  return null;
}

/** The exam month: shown, changed or cleared here. Month only. */
export function ProgressExamMonth({ month, weeks, choices, available }: { month: string | null; weeks: number | null; choices: string[]; available: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(month ?? choices.slice(1).find((choice) => choice.endsWith("-05")) ?? choices[0]);
  const [error, setError] = useState(false);
  async function save(next: string | null) {
    setError(false);
    if (!(await savePreference({ examMonth: next }))) { setError(true); return; }
    trackProductEvent("practice_exam_month_set", { monthsAway: next ? Math.max(0, choices.indexOf(next)) : -1 });
    setEditing(false);
    router.refresh();
  }
  return (
    <div>
      <span className={styles.label}>Exams</span>
      {editing ? (
        <span className={styles.examEdit}>
          <select aria-label="Exam month" value={value} onChange={(event) => setValue(event.target.value)}>
            {choices.map((choice) => <option key={choice} value={choice}>{monthLabel(choice)}</option>)}
          </select>
          <button type="button" onClick={() => void save(value)}>Save</button>
          {month && <button type="button" className={styles.textButton} onClick={() => void save(null)}>Clear</button>}
        </span>
      ) : <strong>{month ? monthLabel(month) : "Not set"}</strong>}
      <span>
        {error ? "Couldn't save. Try again." : month && weeks ? `${weeks} week${weeks === 1 ? "" : "s"} to go` : month ? "This month" : "Month only"}
        {available && !editing && <> · <button type="button" className={styles.textButton} onClick={() => setEditing(true)}>{month ? "Change" : "Add"}</button></>}
      </span>
    </div>
  );
}

/** "First full paper marked": paper self-marks live on this device only, so this milestone is read here. */
export function ProgressMilestonePaper() {
  const [marked, setMarked] = useState<boolean | null>(null);
  useEffect(() => {
    let found = false;
    try {
      for (let i = 0; i < window.localStorage.length && !found; i += 1) {
        const key = window.localStorage.key(i);
        if (!key?.startsWith("pastpaperprep:marks:")) continue;
        try { found = isPaperMarked(JSON.parse(window.localStorage.getItem(key) ?? "null")); } catch { /* skip corrupt entries */ }
      }
    } catch { /* storage unavailable */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- device storage is only readable after hydration
    setMarked(found);
  }, []);
  return (
    <li data-reached={marked || undefined}>
      <strong>First full paper marked</strong>
      <span>{marked ? "On this device" : "Mark a whole past paper"}</span>
    </li>
  );
}

export function ProgressSwitches({ streaksOn, suggestionsOn, available }: { streaksOn: boolean; suggestionsOn: boolean; available: boolean }) {
  const router = useRouter();
  const [state, setState] = useState({ streaks: streaksOn, suggestions: suggestionsOn });
  const [error, setError] = useState(false);
  if (!available) return null;
  async function toggle(key: "streaks" | "suggestions") {
    const next = !state[key];
    setState((current) => ({ ...current, [key]: next }));
    setError(false);
    const ok = await savePreference(key === "streaks" ? { streaks: next } : { suggestions: next });
    if (!ok) { setState((current) => ({ ...current, [key]: !next })); setError(true); return; }
    trackProductEvent(key === "streaks" ? "practice_streaks_muted" : "practice_suggestions_muted", { on: next });
    router.refresh();
  }
  return (
    <fieldset className={styles.switches}>
      <legend className="sr-only">Show on the dashboard</legend>
      <label><input type="checkbox" checked={state.streaks} onChange={() => void toggle("streaks")} /> Weekly streak</label>
      <label><input type="checkbox" checked={state.suggestions} onChange={() => void toggle("suggestions")} /> Pepper&apos;s suggestions</label>
      {error && <span role="alert">Couldn&apos;t save. Try again.</span>}
    </fieldset>
  );
}
