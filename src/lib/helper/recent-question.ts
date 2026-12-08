// Browser-only: the question the student last worked on in a bank (revealed its answer, opened its explanation or asked
// Pepper about it). The site chat sends it along on that bank's page, so "question 3" or "can I say..." means the one on
// their screen. Kept for this tab only and for a while, so an old question never answers for a new one.

const KEY = "ppp:pepper-recent";
/** Older than this, it's no longer "the question on their screen". */
export const RECENT_QUESTION_MAX_AGE_MS = 30 * 60 * 1000;
const ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/;

export type RecentQuestion = { bank: string; questionId: string };

export function rememberRecentQuestion(bank: string, questionId: string, now = Date.now()): void {
  if (!ID.test(bank) || !ID.test(questionId)) return;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ bank, questionId, at: now }));
  } catch {
    // Private mode or full storage: Pepper just won't know which question is open.
  }
}

/** The recent question when the student is on its bank's page, else null. */
export function recentQuestionFor(pathname: string, now = Date.now()): RecentQuestion | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as { bank?: unknown; questionId?: unknown; at?: unknown };
    if (typeof value.bank !== "string" || typeof value.questionId !== "string" || typeof value.at !== "number") return null;
    if (!ID.test(value.bank) || !ID.test(value.questionId) || now - value.at > RECENT_QUESTION_MAX_AGE_MS || value.at > now + 60_000) return null;
    const bankPath = `/banks/${value.bank}`;
    if (pathname !== bankPath && !pathname.startsWith(`${bankPath}/`)) return null;
    return { bank: value.bank, questionId: value.questionId };
  } catch {
    return null;
  }
}

/** Most question cards read from the screen. */
const MAX_VISIBLE = 8;

/**
 * The bank questions on the student's screen, top first: cards whose box overlaps the window by at least a fifth of
 * the window's height (or that fit in it whole). The server only uses them for "this question" with nothing open.
 */
export function visibleQuestionIds(root: ParentNode = document, viewport = typeof window === "undefined" ? 0 : window.innerHeight): string[] {
  if (!viewport) return [];
  const ids: string[] = [];
  for (const card of root.querySelectorAll<HTMLElement>("article[data-question-id]")) {
    const id = card.dataset.questionId ?? "";
    if (!ID.test(id) || ids.includes(id)) continue;
    const box = card.getBoundingClientRect();
    const overlap = Math.min(box.bottom, viewport) - Math.max(box.top, 0);
    if (overlap > 0 && (overlap >= viewport / 5 || overlap >= box.height - 1)) ids.push(id);
    if (ids.length >= MAX_VISIBLE) break;
  }
  return ids;
}
