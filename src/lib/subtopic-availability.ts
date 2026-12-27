import { canonicalMathsLabel } from "@/lib/maths-picker";
import { filterQuestions, filterableSubtopics } from "@/lib/question-filter";
import type { QuestionFilters, UnifiedQuestion } from "@/lib/questions";

/**
 * Subtopics that no question matches once every other filter (years, papers, topics, levels…) is applied,
 * so the picker can grey them out and move them down instead of letting a student build an empty list.
 * One pass crosses off the labels each question is listed under (the filter's own rules, filterableSubtopics) and stops
 * once none are left: this runs on every filter click, and a filter per label froze the largest banks.
 */
export function emptySubtopics(
  questions: UnifiedQuestion[],
  filters: QuestionFilters,
  values: readonly string[],
  mainTopicOnly: boolean,
): Set<string> {
  if (!values.length) return new Set();
  const base = filterQuestions(questions, { ...filters, subtopics: [], search: undefined, sort: undefined, mainTopicOnly });
  const unmatched = new Set(values.map(canonicalMathsLabel));
  for (const question of base) {
    for (const label of filterableSubtopics(question)) unmatched.delete(label);
    if (!unmatched.size) break;
  }
  return new Set(values.filter((value) => unmatched.has(canonicalMathsLabel(value))));
}

/** "2017–2020" (or "2019") for the exam years carrying any of these subtopics; null when none do. */
export function subtopicYearSpan(questions: readonly UnifiedQuestion[], values: readonly string[]): string | null {
  if (!values.length) return null;
  const wanted = new Set(values);
  let min = Infinity;
  let max = -Infinity;
  for (const question of questions) {
    if (![...question.subtopics, ...question.skills].some((label) => wanted.has(label))) continue;
    min = Math.min(min, question.year);
    max = Math.max(max, question.year);
  }
  if (!Number.isFinite(min)) return null;
  return min === max ? String(min) : `${min}–${max}`;
}

/** Empty-but-selected values first keep their place; other empty values sink below the ones with questions. */
export function orderByAvailability(values: readonly string[], empty: ReadonlySet<string>, selected: readonly string[]): string[] {
  const sinks = (value: string) => empty.has(value) && !selected.includes(value);
  return [...values.filter((value) => !sinks(value)), ...values.filter(sinks)];
}
