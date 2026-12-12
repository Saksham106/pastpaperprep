/**
 * Word matching for the bank's question search (server corpus and the local fallback).
 *
 * Students type topic names and paper numbers, not exact phrases: "compound and simple interest", "break even",
 * "paper 2", "p1b". Before 2026-12, the whole query had to appear as one exact substring, so 47% of bank searches
 * found nothing (ux-review 2026-12-10). Now every meaningful word must appear somewhere (any order, hyphens as
 * spaces, a trailing plural "s" optional), and "paper 2" / "p1b" / "p22" pick the paper instead of matching text.
 */

/** Words that carry no topic meaning in a search for questions. */
const STOP_WORDS = new Set(["a", "an", "and", "the", "of", "on", "in", "for", "to", "with", "about", "or", "&", "question", "questions", "q", "qs", "qn", "problem", "problems", "topic", "topics", "practice", "practise", "past"]);

/** setCode: a slash-delimited set code ("55/1/1", CBSE), matched against the question's component, "55/1" as a prefix. */
export type PaperIntent = { paper?: number; component?: string; setCode?: string };
export type SearchQuery = { words: string[]; paper?: PaperIntent };

/** Lower case, dashes / underscores / slashes as spaces, single spaces. */
export function normalizeSearchText(text: string): string {
  return text.toLocaleLowerCase().replace(/[‐-―\-_/]+/g, " ").replace(/\s+/g, " ");
}

/**
 * The words to find and the paper asked for, or null for a query with nothing to match on. A paper is "paper 2" /
 * "p2" (paper 2), "p1b" / "paper 1b" (IB component P1B) or "paper 22" / "p22" (a Cambridge component).
 */
export function parseSearchQuery(query: string): SearchQuery | null {
  let raw = query.toLocaleLowerCase();
  let paper: PaperIntent | undefined;
  // A set code ("55/1/1") is one token: split at the slashes it would match unrelated numbers anywhere (2026-12-12
  // review: "55/1/1" went from 101 to 1,271 CBSE Physics matches). A Cambridge "0620/22" keeps just its component.
  const setCode = /(?:^|\s)(\d{1,4}(?:\/\d{1,3}){1,3})(?=\s|$)/.exec(raw);
  if (setCode) {
    const parts = setCode[1].split("/");
    paper = parts[0].length === 4 ? { component: parts[1] } : { setCode: setCode[1] };
    raw = `${raw.slice(0, setCode.index)} ${raw.slice(setCode.index + setCode[0].length)}`;
  }
  let text = normalizeSearchText(raw).trim();
  const named = paper ? null : /(?:^|\s)(?:paper|p)\s?(\d{1,2})([ab])?(?=\s|$)/.exec(text);
  if (named) {
    const [, digits, part] = named;
    paper = part ? { component: `p${digits}${part}` } : digits.length === 2 ? { component: digits } : { paper: Number(digits) };
    text = `${text.slice(0, named.index)} ${text.slice(named.index + named[0].length)}`.trim();
  }
  const words = text.split(" ").filter((word) => word && !STOP_WORDS.has(word));
  if (!words.length && !paper) return null;
  return { words, ...(paper ? { paper } : {}) };
}

function hasWord(text: string, word: string): boolean {
  if (text.includes(word)) return true;
  return word.length > 3 && word.endsWith("s") && text.includes(word.slice(0, -1));
}

/** Every word appears in the (normalized) text. */
export function matchesAllWords(normalizedText: string, query: SearchQuery): boolean {
  return query.words.every((word) => hasWord(normalizedText, word));
}

/** The question is on the paper asked for (always true when none was). */
export function matchesPaper(question: { paper?: number | string | null; component?: string | null }, query: SearchQuery): boolean {
  const intent = query.paper;
  if (!intent) return true;
  if (intent.paper !== undefined) return Number(question.paper) === intent.paper;
  if (intent.setCode) {
    const code = (question.component ?? "").toLocaleLowerCase();
    return code === intent.setCode || code.startsWith(`${intent.setCode}/`);
  }
  const component = (question.component ?? "").toLocaleLowerCase();
  return component === intent.component || component === intent.component?.replace(/^p/, "");
}
