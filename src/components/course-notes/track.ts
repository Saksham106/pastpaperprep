import { trackProductEvent } from "@/lib/product-analytics";
import { searchQuery } from "@/lib/search-analytics";

/**
 * One typed helper per course-notes event. Every property is an id, a boolean or a value from a fixed set:
 * never free text, a query, or a URL.
 */
export type NotesContext = {
  /** Syllabus item number, e.g. "5.16". Absent on course-home and topic pages. */
  lesson?: string;
  /** The level as the course labels it: "SL" / "HL" for AA, "Core" / "Extended" for 0580. */
  level: string;
  /** Course slug. Absent for IB Maths AA, whose events predate a second course. */
  course?: string;
};

export type ReportIssue = "maths_error" | "unclear" | "typo" | "broken" | "other";

export const trackLessonView = (ctx: NotesContext) => trackProductEvent("notes_lesson_view", { ...ctx });

export const trackExampleStep = (ctx: NotesContext, example: string, step: number | "all") =>
  trackProductEvent("notes_example_step", { ...ctx, example, step });

/** `attempt` counts this check's distinct answers on the page (1 = first try). */
export const trackCheckAnswer = (ctx: NotesContext, check: string, correct: boolean, attempt: number) =>
  trackProductEvent("notes_check_answer", { ...ctx, check, correct, attempt });

export const trackGlossaryOpen = (ctx: NotesContext, term: string) =>
  trackProductEvent("notes_glossary_open", { ...ctx, term });

/** `bank` is the bank slug the link opens (AA: ib-sl / ib-hl). */
export const trackPracticeClick = (ctx: NotesContext, bank: string, group: string) =>
  trackProductEvent("notes_practice_click", { ...ctx, bank, group });

export const trackUnderstood = (ctx: NotesContext) => trackProductEvent("notes_understood", { ...ctx });

/** `ctx.level` is the new level. */
export const trackLevelSwitch = (ctx: NotesContext) => trackProductEvent("notes_level_switch", { ...ctx });

/** Whether anything matched, and the query (trimmed, lower-cased, capped) so we can see what students look for. */
export const trackSearch = (ctx: NotesContext, found: boolean, query: string) => trackProductEvent("notes_search", { ...ctx, found, query: searchQuery(query) });

export const trackReport = (ctx: NotesContext, issue: ReportIssue) => trackProductEvent("notes_report", { ...ctx, issue });

/** `topic` is a topic slug, or "course" for the whole course. */
/** Test me on a cheat sheet: "start" when the student switches it on, "got_it" when they tick a lesson panel. */
export const trackCheatsheetTest = (ctx: NotesContext, topic: string, action: "start" | "got_it") =>
  trackProductEvent("notes_cheatsheet_test", { topic, action, level: ctx.level, ...(ctx.course ? { course: ctx.course } : {}) });

export const trackCheatsheetPrint = (ctx: NotesContext, topic: string, mode?: "short" | "full") =>
  trackProductEvent("notes_cheatsheet_print", { topic, level: ctx.level, ...(mode ? { mode } : {}), ...(ctx.course ? { course: ctx.course } : {}) });
