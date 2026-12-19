// Client-safe: the shape of src/content/notes/<course>/course.json. Adding a course is content plus this file.
import type { CourseLevels, PerView } from "./types";

/**
 * How lesson and topic pages build practice links and counts.
 * - `aa-items`: the AA overlay (item tags and taxonomy groups) through the ib-sl / ib-hl banks.
 * - `official-codes`: one bank whose questions carry official section codes as `officialCodeRefs`
 *   (`<refPrefix><code>`); a lesson practises `codes.base` in the base view and `codes.extension` in the
 *   extension view, where `{item}` is the lesson's item ("C{item}" for 1.1 is "C1.1").
 * - `bank-subtopics`: each item names one bank subtopic label (`practice` in the items file); a lesson practises it in
 *   the base level's bank in the base view and the extension level's bank in the extension view. Counts come from
 *   src/data/notes-practice/<course>.json (`npm run generate:notes-practice`). `routes` (IGCSE: one bank for both levels)
 *   names each level's Core / Extended route, so a level's links and counts open only that route's questions.
 */
export type PracticeConfig =
  | { kind: "aa-items" }
  | { kind: "official-codes"; source: "igcse-0580-section-retrieval-v3" | "igcse-0606-section-retrieval-v3"; refPrefix: string; codes: PerView<string> }
  | { kind: "bank-subtopics"; routes?: Record<string, "core" | "extended"> };

/** Words that differ per course. Everything else is built from `name` and the level labels. */
export type CourseCopy = {
  /** Course-home breadcrumb after "Notes", e.g. ["IB", "Maths AA"]. */
  crumbs: string[];
  /** The line under the course-home heading. */
  guide: string;
  /** The cheat sheet's last line. */
  sheetFooter: string;
  /** Exam board, for the command-terms description. */
  board: string;
  /** schema.org `educationalLevel` on lessons. */
  educationalLevel: string;
  /** Names the bank before its level label in a lesson's practise band: "AA" gives "in the AA SL bank". */
  bankPrefix: string;
  /** Where a level's questions live, with `{level}` for the level label: "in the {level} bank" or "in the 0580 {level} papers". */
  bankPhrase: string;
};

/** Lints in scripts/notes/validate-lesson.mjs a course can switch off (AA predates them; see `gate.exempt`). */
export type GateLint = "readingMinutes" | "duplicateCheatSheetFlags" | "numberSets";

/** A calculator model the course's calculator blocks give keystrokes for. */
export type CalculatorModel = { id: string; name: string };

/**
 * Optional course-home grouping for option courses (IB History: Paper 1 subjects, Paper 2 topics, Paper 3 regions).
 * A topic names its group with `group`; a group with `regions` splits its topics by region (topic `group` = a region id).
 * `pick` is how many units a student studies; `level` hides the group in the base view. Courses without groups keep the flat list.
 */
export type CourseGroup = { id: string; name: string; note?: string; pick?: number; level?: string; regions?: { id: string; name: string }[] };

export type CourseConfig = {
  slug: string;
  name: string;
  published: boolean;
  levels: CourseLevels;
  /** Bank slug per level label, e.g. { SL: "ib-sl", HL: "ib-hl" } or { Core: "igcse", Extended: "igcse" }. */
  banks: Record<string, string>;
  /** Repo-relative path of the syllabus items file (the generated index imports it). */
  items: string;
  practice: PracticeConfig;
  /**
   * Lesson gate inputs: the sidecar folder (repo-relative), the source-pack folder and the glossary plan (both
   * relative to ../research; no plan skips the glossary lints), and lints this course is exempt from. `physics` /
   * `chemistry` give check-math.py the science names (phys_data.py, chem_data.py) for a course whose edition does not
   * start "ib-physics" / "ib-chemistry".
   */
  gate: { sidecars: string; packs: string; glossaryPlan?: string; exempt?: GateLint[]; physics?: boolean; chemistry?: boolean };
  /** Calculator models, in tab order; every calculator block gives steps for exactly these ids. None: no calculator blocks. */
  calculators: CalculatorModel[];
  copy: CourseCopy;
  /** `label` is the syllabus's own name for the topic number where it has one ("Structure 1"); pages fall back to "Topic n". */
  topics: { n: number; slug: string; name: string; label?: string; group?: string; core?: boolean }[];
  /** Course-home groups (see CourseGroup); `core` topics (exam skills) always show, the rest are the student's options. */
  groups?: CourseGroup[];
};
