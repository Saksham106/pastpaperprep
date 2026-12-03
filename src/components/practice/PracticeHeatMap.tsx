"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import styles from "@/components/practice/progress.module.css";

/** Ranges the student can switch between. 1M is a calendar month view; the rest are week-column grids. */
export const HEAT_RANGES = [
  { id: "1m", label: "1M", weeks: 5 },
  { id: "3m", label: "3M", weeks: 13 },
  { id: "6m", label: "6M", weeks: 26 },
  { id: "1y", label: "1Y", weeks: 53 },
] as const;
export type HeatRange = (typeof HEAT_RANGES)[number]["id"];

/** Questions per day → colour step. Shown in the key, so the numbers are never a mystery. */
export const HEAT_LEVELS = [
  { min: 0, label: "0" },
  { min: 1, label: "1–3" },
  { min: 4, label: "4–7" },
  { min: 8, label: "8–14" },
  { min: 15, label: "15+" },
] as const;

export function heatLevel(count: number): number {
  let level = 0;
  HEAT_LEVELS.forEach((step, index) => { if (count >= step.min) level = index; });
  return level;
}

/** The shortest range that still shows everything the student has practised. */
export function defaultHeatRange(perDay: Record<string, number>, weekStarts: readonly string[]): HeatRange {
  const first = Object.keys(perDay).sort()[0];
  if (!first) return "1m";
  const weeksBack = weekStarts.length - weekStarts.findIndex((start) => addDays(start, 7) > first);
  return HEAT_RANGES.find((range) => weeksBack <= range.weeks)?.id ?? "1y";
}

// Local copy so this client component doesn't pull the taxonomy-backed progress module into the bundle.
const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const shortDate = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const monthName = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleString("en-GB", { month: "short", timeZone: "UTC" });
const describe = (count: number, day: string) => `${count === 0 ? "No" : count} question${count === 1 ? "" : "s"} on ${shortDate(day)}`;

export type PracticeHeatMapProps = {
  perDay: Record<string, number>;
  /** Week starts (Mondays), oldest first; the last is the current week. */
  weekStarts: readonly string[];
  today: string;
};

export function PracticeHeatMap({ perDay, weekStarts, today }: PracticeHeatMapProps) {
  const [range, setRange] = useState<HeatRange>(() => defaultHeatRange(perDay, weekStarts));
  const weeks = weekStarts.slice(-HEAT_RANGES.find((option) => option.id === range)!.weeks);
  const shown = weeks.flatMap((start) => Array.from({ length: 7 }, (_, i) => addDays(start, i))).filter((day) => day <= today);
  const practised = shown.reduce((sum, day) => sum + (perDay[day] ?? 0), 0);
  const activeDays = shown.filter((day) => (perDay[day] ?? 0) > 0).length;
  const scroller = useRef<HTMLDivElement>(null);
  // On narrow screens the 1Y grid scrolls sideways; open it at today, not a year ago.
  useEffect(() => { if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth; }, [range]);

  return (
    <div className={styles.heatPanel}>
      <div className={styles.heatToolbar}>
        <p className={styles.heatSummary}>{practised} {practised === 1 ? "question" : "questions"} on {activeDays} {activeDays === 1 ? "day" : "days"}</p>
        <div className={styles.heatRanges} role="group" aria-label="Time range">
          {HEAT_RANGES.map((option) => (
            <button key={option.id} type="button" aria-pressed={range === option.id} onClick={() => setRange(option.id)}>{option.label}</button>
          ))}
        </div>
      </div>

      {range === "1m" ? (
        <div className={styles.heatCalendar} role="img" aria-label={`${practised} ${practised === 1 ? "question" : "questions"} practised on ${activeDays} ${activeDays === 1 ? "day" : "days"}`}>
          {WEEKDAYS.map((name) => <span key={name} className={styles.heatCalendarHead}>{name.slice(0, 1)}<span className={styles.srOnly}>{name.slice(1)}</span></span>)}
          {weeks.flatMap((start) => Array.from({ length: 7 }, (_, i) => {
            const day = addDays(start, i);
            if (day > today) return <span key={day} className={styles.heatFuture} aria-hidden="true" />;
            const count = perDay[day] ?? 0;
            return (
              <span key={day} className={styles.heatDayCell} data-level={heatLevel(count)} data-today={day === today ? "" : undefined} title={describe(count, day)}>
                <b>{day.endsWith("-01") ? `1 ${monthName(day)}` : Number(day.slice(8))}</b>
                {count > 0 ? <small>{count}</small> : null}
              </span>
            );
          }))}
        </div>
      ) : (
        <div ref={scroller} className={styles.heatYear} style={{ "--cols": weeks.length } as CSSProperties}>
          <div className={styles.heatYearInner}>
          <div className={styles.heatMonths} aria-hidden="true">
            {weeks.map((start, column) => {
              const first = Array.from({ length: 7 }, (_, i) => addDays(start, i)).find((day) => day.endsWith("-01"));
              return first && column < weeks.length - 1 ? <span key={start} style={{ gridColumn: column + 2 }}>{monthName(first)}</span> : null;
            })}
          </div>
          <div className={styles.heatGrid} role="img" aria-label={`${practised} ${practised === 1 ? "question" : "questions"} practised on ${activeDays} ${activeDays === 1 ? "day" : "days"}`}>
            {["Mon", "Wed", "Fri"].map((name, index) => <span key={name} className={styles.heatDay} style={{ gridRow: index * 2 + 1 }}>{name}</span>)}
            {weeks.flatMap((start, column) => Array.from({ length: 7 }, (_, row) => {
              const day = addDays(start, row);
              if (day > today) return null;
              const count = perDay[day] ?? 0;
              return <i key={day} data-level={heatLevel(count)} data-today={day === today ? "" : undefined} style={{ gridColumn: column + 2, gridRow: row + 1 }} title={describe(count, day)} />;
            }))}
          </div>
          </div>
        </div>
      )}

      <p className={styles.heatKey}>
        <span>Questions a day</span>
        {HEAT_LEVELS.map((step, index) => <span key={step.label} className={styles.heatKeyStep}><i data-level={index} />{step.label}</span>)}
      </p>
    </div>
  );
}
