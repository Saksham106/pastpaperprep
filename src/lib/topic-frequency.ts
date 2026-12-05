// Client-safe: how often a topic comes up in the latest complete papers, in plain words.
import { filterQuestions, STATUS_TOPIC } from "@/lib/question-filter";
import type { UnifiedQuestion } from "@/lib/questions";

/** The papers frequency is measured on: per paper number, the latest complete sittings' question ids, newest first. */
export type FrequencyPaper = { paper: string; from: string; to: string; sittings: string[][] };
export type TopicFrequencyData = { papers: FrequencyPaper[] };

/** One paper number's result for one topic: sittings it appeared in, of `total`, and its median marks when it did. */
export type PaperFrequency = { paper: string; appeared: number; total: number; marks: number | null; from: string; to: string };

/** A topic or a subtopic, as the bank filter names it. */
export type FrequencyLabel = { topic: string } | { subtopic: string };

/** Fewer complete papers than this and a paper number says nothing. */
export const MIN_FREQUENCY_PAPERS = 4;
/** The window: at most this many latest complete papers of each number. */
export const FREQUENCY_WINDOW = 12;

/** The single topic or subtopic the filters pick, or null when there are none, several, or a status label. */
export function frequencyLabel(filters: { topics?: readonly string[]; subtopics?: readonly string[] }): FrequencyLabel | null {
  const topics = filters.topics ?? [];
  const subtopics = filters.subtopics ?? [];
  if (subtopics.length === 1) return { subtopic: subtopics[0] };
  if (!subtopics.length && topics.length === 1 && !STATUS_TOPIC.test(topics[0])) return { topic: topics[0] };
  return null;
}

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : null;
};

/**
 * How often the label came up on each paper number, measured with the bank's own filter so a topic counts exactly
 * the questions a student sees when they pick it. Topics count questions mainly on that topic; marks are the median
 * of the label's total marks per paper it appeared in. A paper number is left out unless every one of its questions is
 * in `questions`: a missing row would read as the topic not being there (a bank page still loading its full index).
 */
export function measureFrequency(data: TopicFrequencyData, questions: readonly UnifiedQuestion[], label: FrequencyLabel, papers?: readonly string[]): PaperFrequency[] {
  const byId = new Map(questions.map((question) => [question.id, question]));
  const filters = "topic" in label ? { topics: [label.topic], mainTopicOnly: true } : { subtopics: [label.subtopic] };
  const covered = (entry: FrequencyPaper) => entry.sittings.every((ids) => ids.every((id) => byId.has(id)));
  return data.papers.filter((entry) => (!papers || papers.includes(entry.paper)) && covered(entry)).map((entry) => {
    const marks = entry.sittings.flatMap((ids) => {
      const rows = ids.flatMap((id) => { const question = byId.get(id); return question ? [question] : []; });
      const matched = filterQuestions(rows, filters);
      return matched.length ? [matched.reduce((sum, question) => sum + (question.marks ?? 0), 0)] : [];
    });
    return { paper: entry.paper, appeared: marks.length, total: entry.sittings.length, marks: median(marks), from: entry.from, to: entry.to };
  });
}

export type FrequencyBand = "every" | "almost" | "most" | "some" | "rarely";
const BAND_ORDER: readonly FrequencyBand[] = ["every", "almost", "most", "some", "rarely"];

/** 12 of 12 every · 10–11 almost every · 6–9 most · 3–5 some · 0–2 rarely (as shares, for shorter windows). */
export function frequencyBand(appeared: number, total: number): FrequencyBand {
  const share = total > 0 ? appeared / total : 0;
  return appeared === total && total > 0 ? "every" : share >= 0.8 ? "almost" : share >= 0.5 ? "most" : share >= 0.25 ? "some" : "rarely";
}

const BAND_WORDS: Record<FrequencyBand, string> = { every: "every paper", almost: "almost every paper", most: "most papers", some: "some papers", rarely: "rarely" };
/** "every paper", "most papers", "rarely": for lists that already name the paper. */
export const bandWords = (band: FrequencyBand) => BAND_WORDS[band];

const paperName = (paper: string) => `Paper ${paper.toUpperCase()}`;
const andList = (items: readonly string[], joiner = "and") => items.length > 1 ? `${items.slice(0, -1).join(", ")} ${joiner} ${items.at(-1)}` : items[0] ?? "";
const markWord = (marks: number) => `${marks} ${marks === 1 ? "mark" : "marks"}`;

function bandPhrase(band: FrequencyBand, papers: readonly string[]): string {
  const names = papers.map(paperName);
  if (band === "every") return `every ${andList(names)}`;
  if (band === "almost") return `almost every ${andList(names)}`;
  return `${band} ${andList(names.map((name) => `${name}s`))}`;
}

export type FrequencySentence = { lead: string; marks: string | null; detail: string };

/**
 * The plain sentence for the papers in view: "On almost every paper." then "About 6 marks on Paper 2 and 16 on Paper 4."
 * Bands are words; marks are one typical number, shown for up to two papers. `detail` holds the exact counts (hover).
 * Null when no paper in view has enough complete papers.
 */
export function frequencySentence(rows: readonly PaperFrequency[]): FrequencySentence | null {
  const shown = rows.filter((row) => row.total >= MIN_FREQUENCY_PAPERS);
  if (!shown.length) return null;
  const bands = shown.map((row) => ({ row, band: frequencyBand(row.appeared, row.total) }));
  const detail = shown.map((row) => `${paperName(row.paper)}: ${row.appeared} of the last ${row.total} (${row.from} to ${row.to})`).join(" · ");
  const rare = bands.filter((item) => item.band === "rarely").map((item) => item.row.paper);
  const common = bands.filter((item) => item.band !== "rarely");
  if (!common.length) return { lead: `Rarely on ${andList(rare.map(paperName), "or")}.`, marks: null, detail };
  let lead: string;
  const lowest = BAND_ORDER[Math.max(...common.map((item) => BAND_ORDER.indexOf(item.band)))];
  // Papers that agree, or are all at least "almost every", read as one band: the lower one.
  if (shown.length > 1 && !rare.length && (new Set(common.map((item) => item.band)).size === 1 || lowest === "almost")) {
    lead = `On ${bandWords(lowest)}.`;
  } else {
    const groups = BAND_ORDER.filter((band) => band !== "rarely").flatMap((band) => {
      const papers = common.filter((item) => item.band === band).map((item) => item.row.paper);
      return papers.length ? [bandPhrase(band, papers)] : [];
    });
    lead = `On ${andList(groups)}${rare.length ? `, rarely on ${andList(rare.map(paperName), "or")}` : ""}.`;
  }
  const withMarks = common.map((item) => item.row).filter((row): row is PaperFrequency & { marks: number } => row.marks !== null && row.marks > 0);
  let marks: string | null = null;
  if (withMarks.length === 1 && common.length === 1) marks = `Usually about ${markWord(withMarks[0].marks)}.`;
  else if (withMarks.length === 2 && common.length === 2) marks = withMarks[0].marks === withMarks[1].marks
    ? `About ${markWord(withMarks[0].marks)} each time.`
    : `About ${markWord(withMarks[0].marks)} on ${paperName(withMarks[0].paper)} and ${withMarks[1].marks} on ${paperName(withMarks[1].paper)}.`;
  return { lead, marks, detail };
}

/** "1a" → "1": the paper filter and routes name IB's Papers 1A and 1B as Paper 1. */
export const paperNumber = (paper: string) => paper.match(/^\d+/)?.[0] ?? paper;

/**
 * Which papers are in view: the ticked components ("P1A"), else the ticked papers, else the route's papers, else all.
 * A ticked Paper 1 covers Papers 1A and 1B.
 */
export function papersInView(data: TopicFrequencyData, ticked: readonly string[] | undefined, routePapers: readonly number[] | undefined, components?: readonly string[]): string[] {
  const all = data.papers.map((entry) => entry.paper);
  const parts = (components ?? []).map((component) => component.replace(/^P/i, "").toLowerCase()).filter((part) => all.includes(part));
  if (parts.length) return all.filter((paper) => parts.includes(paper));
  if (ticked?.length) return all.filter((paper) => ticked.includes(paperNumber(paper)));
  if (routePapers?.length) return all.filter((paper) => routePapers.map(String).includes(paperNumber(paper)));
  return all;
}

/** One paper number's band for a public page, with its route label where the bank has routes. */
export type PaperBand = { paper: string; route: string; band: FrequencyBand; appeared: number; total: number; marks: number | null };
/** "Paper 4 (Extended)", with the route only where the bank splits papers into routes. */
export const paperHeading = (row: Pick<PaperBand, "paper" | "route">) => `Paper ${row.paper.toUpperCase()}${row.route ? ` (${row.route})` : ""}`;
