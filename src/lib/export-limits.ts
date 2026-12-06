export const MAX_PDF_QUESTIONS = 50;
/** PDF questions per rolling 7 UTC days (today and the six before), enforced in SQL. */
export const MAX_WEEKLY_PDF_QUESTIONS = 2000;
export const MAX_DAILY_SIGNED_ASSETS = 5000;
/** At or above this many questions, the student confirms before a PDF is built. */
export const LARGE_PDF_QUESTIONS = 30;

export function validPdfQuestionCount(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= MAX_PDF_QUESTIONS;
}

/** A denial from the daily signed-asset budget, not the weekly question allowance. */
export const DAILY_DOWNLOAD_LIMIT_MESSAGE = "Daily download limit reached. Try again tomorrow.";

const PDF_LIMIT_DAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** The message for a denied PDF export. `availableOn` is the UTC date (YYYY-MM-DD) it fits again, if known. */
export function pdfWeeklyLimitMessage(availableOn?: string | null): string {
  const limit = `You've reached the limit of ${MAX_WEEKLY_PDF_QUESTIONS.toLocaleString("en-GB")} worksheet questions in 7 days.`;
  const day = typeof availableOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(availableOn) ? new Date(`${availableOn}T00:00:00Z`) : null;
  return day && !Number.isNaN(day.getTime())
    ? `${limit} You can export this worksheet on ${PDF_LIMIT_DAY.format(day)}.`
    : `${limit} Try again in a few days.`;
}
