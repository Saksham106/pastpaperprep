import { matchPapers, parsePaperQuery, type PaperQuery } from "@/lib/past-paper-catalog";
import { matchesAllWords, normalizeSearchText, parseSearchQuery } from "@/lib/search-match";
import type { QualificationId } from "@/lib/qualifications";
import type { WholePaperSummary } from "@/lib/whole-paper-types";

/**
 * One search box for the whole site: subjects, topics and full past papers. The indexes are
 * static files written at build (scripts/generate-search-index.mts), so searching costs no
 * function time. Pure and client-safe.
 */
export const SEARCH_INDEX_PATH = "/search/index.json";
export const SEARCH_PAPERS_PATH = "/search/papers.json";
export const SEARCH_SUBJECTS_PATH = "/search/subjects.json";
export const SEARCH_INDEX_VERSION = 2;

export type SearchSubject = {
  bank: string;
  name: string;
  qualification: QualificationId;
  practiceHref: string;
  questionCount: number;
  papersHref: string | null;
  paperCount: number;
  /** Lower-case words the subject answers to: name parts, syllabus code and common short forms. */
  terms: string[];
};
/** A syllabus topic (parent null) or subtopic in one bank. */
export type SearchTopic = { bank: string; label: string; parent: string | null; href: string; count: number };
export type SearchIndex = { version: typeof SEARCH_INDEX_VERSION; subjects: SearchSubject[]; topics: SearchTopic[] };
export type SearchPaper = Pick<WholePaperSummary, "id" | "bankSlug" | "qualification" | "syllabusCode" | "year" | "session" | "sessionCode" | "component" | "paper" | "variant" | "route"> & {
  href: string;
  title: string;
  detail: string;
};
export type SearchPapers = { version: typeof SEARCH_INDEX_VERSION; papers: SearchPaper[] };

export type SearchResults = {
  /** What the query most looks like; the box shows that section first. */
  intent: "paper" | "topic" | "subject" | "none";
  papers: SearchPaper[];
  subjects: SearchSubject[];
  topics: SearchTopic[];
};

const SYNONYMS: Record<string, string[]> = {
  mathematics: ["maths", "math"],
  chemistry: ["chem"],
  physics: ["phys"],
  biology: ["bio"],
  economics: ["econ", "eco"],
  "co-ordinated": ["coordinated", "combined", "co"],
  computer: ["cs", "computing", "compsci"],
  sciences: ["science"],
  additional: ["add", "addmaths"],
  cambridge: ["igcse"],
  aa: ["analysis", "approaches"],
  ai: ["applications", "interpretation"],
};

const STOPWORDS = new Set(["and", "of", "the"]);

/** The words a subject answers to, for SearchSubject.terms. */
export function subjectTerms(...names: string[]): string[] {
  const words = names.flatMap(name => name.toLowerCase().replace(/[()&,]/g, " ").split(/\s+/)).filter(word => word && !STOPWORDS.has(word));
  // "Cambridge A Level" is not IGCSE, so it skips the cambridge -> igcse synonym and gains "alevel".
  const aLevel = names.some(name => /\ba level\b/i.test(name));
  const terms = words.flatMap(word => [word, ...(aLevel && word === "cambridge" ? [] : SYNONYMS[word] ?? [])]);
  // CBSE students write the class many ways: "class 10", "10th", "class x", "pyq".
  const cbseClass = names.some(name => /^cbse$/i.test(name)) ? names.join(" ").match(/\bclass (10|12)\b/i)?.[1] : undefined;
  const cbse = cbseClass ? [`${cbseClass}th`, cbseClass === "10" ? "x" : "xii", "pyq", "pyqs"] : [];
  return [...new Set([...terms, ...(aLevel ? ["alevel", "a-level"] : []), ...cbse])];
}

/** Words that describe a paper rather than a subject, so subject matching skips them. */
const PAPERISH = /^(?:\d{4}\/.*|\d{4}_.*|[msw]\d{2}|20\d{2}|\d{1,2}[ab]?|tz\d?|p\d[ab]?|paper|qp|ms|may|june?|nov(?:ember)?|oct(?:ober)?|feb(?:ruary)?|mar(?:ch)?|m\/j|o\/n|f\/m|(?:feb(?:ruary)?|may|oct(?:ober)?)\/(?:mar(?:ch)?|june?|nov(?:ember)?)|summer|winter|core|extended)$/;
// Spelled the way parsePaperQuery accepts them: "tz 1" is tz1 and "may / june" is may/june.
const words = (query: string) => query.toLowerCase().replace(/\btz\s+(\d)\b/g, "tz$1").replace(/\s*\/\s*/g, "/").replace(/[^a-z0-9/_.\-\s]/g, " ").split(/\s+/).filter(Boolean);
/** The parser's IB Paper 3 options, as the words students type for them. */
const optionWords = (option: string | undefined) => new Set(option ? [option, ...option.split("-")] : []);

/** Subjects whose terms cover every non-paper word in the query (prefix match), in index order. */
export function matchSubjects(subjects: readonly SearchSubject[], query: string, option?: string): SearchSubject[] {
  const skip = optionWords(option);
  const wanted = words(query).filter(word => !PAPERISH.test(word) && !STOPWORDS.has(word) && !skip.has(word));
  if (!wanted.length) return [];
  return subjects.filter(subject => wanted.every(word => subject.terms.some(term => term.startsWith(word))));
}

/**
 * Topics whose label starts with, then contains, the query; then labels with every word of it in any order ("moles"
 * finds "The mole and the Avogadro constant"); then, only when nothing matched yet, labels with the most of its words
 * ("mean median mode"). Biggest first within each group.
 */
export function matchTopics(topics: readonly SearchTopic[], query: string, limit = 6): SearchTopic[] {
  const text = query.trim().toLowerCase();
  if (text.length < 3) return [];
  const bySize = (a: SearchTopic, b: SearchTopic) => b.count - a.count;
  // The exact label first ("Programming" before "Programming concepts"), then longer labels, biggest first.
  const starts = topics.filter(t => t.label.toLowerCase().startsWith(text)).sort((a, b) => Number(b.label.toLowerCase() === text) - Number(a.label.toLowerCase() === text) || bySize(a, b));
  const contains = topics.filter(t => !t.label.toLowerCase().startsWith(text) && t.label.toLowerCase().includes(text)).sort(bySize);
  const phrase = new Set([...starts, ...contains]);
  const parsed = parseSearchQuery(text);
  const words = parsed && !parsed.paper ? parsed : null;
  const allWords = words ? topics.filter(t => !phrase.has(t) && matchesAllWords(normalizeSearchText(t.label), words)).sort(bySize) : [];
  const found = [...starts, ...contains, ...allWords];
  if (found.length || !words || words.words.length < 2) return found.slice(0, limit);
  const hits = (t: SearchTopic) => words.words.filter(word => matchesAllWords(normalizeSearchText(t.label), { words: [word] })).length;
  return topics.map(t => ({ t, n: hits(t) })).filter(({ n }) => n > 0)
    .sort((a, b) => b.n - a.n || bySize(a.t, b.t)).map(({ t }) => t).slice(0, limit);
}

/** Board and level words. They narrow which banks a subject word may match, but never pick a bank on their own:
 * "igcse history" names no subject we have, and "standard" in "Standard form" is a topic word, not Standard Level. */
const QUALIFIERS = new Set(["igcse", "cambridge", "ib", "alevel", "a-level", "cbse", "class", "10th", "12th", "hl", "sl", "higher", "standard", "level", "diploma", "international"]);
/** "Class 12" / "CBSE 10" is a CBSE class, not Cambridge paper component 12. */
const CBSE_CLASS = /\b(class|cbse)\s+(10|12)(?:th)?\b/gi;

/**
 * Splits a query into the subject it names and the topic words left over ("ib physics hl waves" -> IB Physics HL, rest
 * "waves"). Board and level words are hard constraints: a bank must answer to every one the query uses. At least one
 * subject or syllabus-code word must match, and the banks matching the most of them win. Null when nothing qualifies.
 */
export function resolveSubjectScope(subjects: readonly SearchSubject[], query: string, option?: string): { banks: SearchSubject[]; rest: string } | null {
  const skip = optionWords(option);
  // "A Level" / "AS level" is one board word.
  const wanted = words(query.toLowerCase().replace(/\b(?:a|as)[\s-]?levels?\b/g, "alevel").replace(CBSE_CLASS, "$1 $2th"))
    .filter(word => !PAPERISH.test(word) && !STOPWORDS.has(word) && !skip.has(word) && word !== "a");
  const covers = (s: SearchSubject, word: string) => s.terms.some(term => term.startsWith(word));
  const qualifiers = wanted.filter(word => QUALIFIERS.has(word));
  const subjectWords = wanted.filter(word => !QUALIFIERS.has(word));
  const scored = subjects.filter(s => qualifiers.every(word => covers(s, word)))
    .map(s => ({ s, n: subjectWords.filter(word => covers(s, word)).length }));
  const best = Math.max(0, ...scored.map(({ n }) => n));
  if (!best) return null;
  const banks = scored.filter(({ n }) => n === best).map(({ s }) => s);
  const rest = subjectWords.filter(word => !banks.some(s => covers(s, word)));
  return { banks, rest: rest.join(" ") };
}

/** A query names a paper when it has a paper code, or a year/session/paper detail on top of a subject. */
function paperQuery(query: string): PaperQuery | null {
  const parsed = parsePaperQuery(query.replace(/\btz\s+(\d)\b/gi, "tz$1").replace(CBSE_CLASS, "$1"));
  const detail = parsed.component || parsed.paper || parsed.year || parsed.session || parsed.tz;
  return detail ? parsed : null;
}

/** True when the query could name a paper, so the box should load the paper index. */
export const looksLikePaper = (query: string) => paperQuery(query) !== null;

/** Cambridge tier words; Shared papers belong to both tiers. */
const ROUTE = (query: string) => /\bcore\b/i.test(query) ? "Core" : /\bextended\b/i.test(query) ? "Extended" : null;

export function searchSite(index: SearchIndex, papers: SearchPapers | null, query: string): SearchResults {
  const text = query.trim();
  if (!text) return { intent: "none", papers: [], subjects: [], topics: [] };
  const parsed = paperQuery(text);
  const subjects = matchSubjects(index.subjects, text, parsed?.option);
  let paperHits: SearchPaper[] = [];
  if (parsed && papers) {
    // IGCSE codes pick their own subject; otherwise the words in the query must name one.
    const banks = new Set(parsed.code ? index.subjects.filter(s => s.terms.includes(parsed.code!)).map(s => s.bank) : subjects.map(s => s.bank));
    const route = ROUTE(text);
    if (banks.size) {
      const pool = papers.papers.filter(p => banks.has(p.bankSlug) && (!route || p.route === route || p.route === "Shared")) as unknown as WholePaperSummary[];
      paperHits = matchPapers(pool, parsed, 5) as unknown as SearchPaper[];
    }
  }
  // A named subject scopes the topic words: in-bank topics first, other banks' topics only as a weaker tail.
  // An exact topic name is the student's answer as typed; never reinterpret its words as a subject.
  const exactTopic = index.topics.some(t => t.label.toLowerCase() === text.toLowerCase());
  const scope = parsed || subjects.length || exactTopic ? null : resolveSubjectScope(index.subjects, text);
  const scoped = scope && scope.rest ? scope : null;
  let topics: SearchTopic[] = [];
  let inBank = false;
  if (!parsed) {
    if (scoped) {
      const banks = new Set(scoped.banks.map(s => s.bank));
      // A label the query ends with is the topic as typed, "(A Level)" and all; the longest such label wins.
      const lower = text.toLowerCase();
      const exact = index.topics.filter(t => banks.has(t.bank) && lower.endsWith(` ${t.label.toLowerCase()}`)).sort((a, b) => b.label.length - a.label.length).slice(0, 1);
      const local = [...new Set([...exact, ...matchTopics(index.topics.filter(t => banks.has(t.bank)), scoped.rest)])].slice(0, 6);
      inBank = local.length > 0;
      const rest = matchTopics(index.topics.filter(t => !banks.has(t.bank)), scoped.rest, 3);
      topics = [...local, ...rest].slice(0, 6);
    } else topics = matchTopics(index.topics, text);
  }
  const codeSubjects = parsed?.code ? index.subjects.filter(s => s.terms.includes(parsed.code!)) : [];
  const scopedSubjects = scoped ? scoped.banks : [];
  const subjectHits = [...new Map([...codeSubjects, ...subjects, ...scopedSubjects].map(s => [s.bank, s])).values()].slice(0, 5);
  const intent = paperHits.length ? "paper" : scoped ? (inBank ? "topic" : "subject") : topics.length && !subjectHits.length ? "topic" : subjectHits.length ? "subject" : topics.length ? "topic" : "none";
  return { intent, papers: paperHits, subjects: subjectHits, topics };
}

export function validSearchIndex(value: unknown): value is SearchIndex {
  const v = value as SearchIndex | null;
  return !!v && v.version === SEARCH_INDEX_VERSION && Array.isArray(v.subjects) && Array.isArray(v.topics);
}
export type SearchSubjects = { version: typeof SEARCH_INDEX_VERSION; subjects: SearchSubject[] };
export function validSearchSubjects(value: unknown): value is SearchSubjects {
  const v = value as SearchSubjects | null;
  return !!v && v.version === SEARCH_INDEX_VERSION && Array.isArray(v.subjects);
}
export function validSearchPapers(value: unknown): value is SearchPapers {
  const v = value as SearchPapers | null;
  return !!v && v.version === SEARCH_INDEX_VERSION && Array.isArray(v.papers);
}
