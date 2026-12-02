import { EXAM_MONTH, examMonthChoices, localDay } from "@/lib/practice-progress";

export type PreferenceUpdate = {
  exam_month?: string | null;
  exam_prompt_answered_at?: string;
  streaks_enabled?: boolean;
  suggestions_enabled?: boolean;
};
const KEYS = new Set(["examMonth", "examPrompt", "streaks", "suggestions"]);

/**
 * Parses the one change a request may make. Every key is allowlisted; anything else, or a wrong type, is a 400.
 * examMonth: "YYYY-MM" within the next two years, or null to clear. examPrompt: "dismissed" (never ask again).
 */
export function parsePreferenceUpdate(body: unknown, now = new Date()): PreferenceUpdate | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const input = body as Record<string, unknown>;
  const keys = Object.keys(input);
  if (!keys.length || keys.some((key) => !KEYS.has(key))) return null;
  const update: PreferenceUpdate = {};
  if ("examMonth" in input) {
    const month = input.examMonth;
    if (month === null) update.exam_month = null;
    else if (typeof month === "string" && EXAM_MONTH.test(month) && examMonthChoices(localDay(now, "UTC")).includes(month)) update.exam_month = `${month}-01`;
    else return null;
    update.exam_prompt_answered_at = now.toISOString();
  }
  if ("examPrompt" in input) {
    if (input.examPrompt !== "dismissed") return null;
    update.exam_prompt_answered_at = now.toISOString();
  }
  for (const [key, column] of [["streaks", "streaks_enabled"], ["suggestions", "suggestions_enabled"]] as const) {
    if (!(key in input)) continue;
    if (typeof input[key] !== "boolean") return null;
    update[column] = input[key] as boolean;
  }
  return update;
}
