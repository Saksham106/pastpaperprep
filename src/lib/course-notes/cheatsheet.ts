// Client-safe: assembles the cheat-sheet data from lessons and sheet-only lines. No katex here.
import { bookletLabels } from "./booklet-label";
import { isExtension, lessonPath, lessonsForTopic, topicPath, type Course } from "./course";
import type { CheckBlock, FormulaTag, Level } from "./types";

export type SheetRow = {
  kind: "formula" | "fact" | "line";
  /** TeX for formula, inline text otherwise. */
  value: string;
  tag: FormulaTag;
  /** The formula booklet's name for a booklet formula ("Mutually exclusive events"), when it adds something. */
  label?: string;
  /** Set only for an extension-level row inside a base block (0580: an Extended formula in a Core lesson): hidden in the base view. */
  extension?: true;
  /** Kept on the short sheet in the extension view (AA: HL); the full sheet shows every row. */
  short?: true;
  /** Kept on the short sheet in the base view (AA: SL), picked from the rows that view shows. */
  shortBase?: true;
};
export type SheetBlock = {
  key: string;
  /** Lesson item, absent for the method and booklet blocks. */
  item?: string;
  title: string;
  href?: string;
  level: Level;
  rows: SheetRow[];
  /** "full": only on the full sheet (Which method when). "short": only on the short sheet (the formula-booklet pointer). Absent: both. */
  only?: "full" | "short";
  /** Lesson blocks only: the lesson's first figure (base-level), its first common mistake and exam tip, and its first
   * multiple-choice check (Test me). The course-wide sheet leaves out the figure and check to keep the page light. */
  figure?: { id: string; alt: string };
  watch?: string;
  tip?: string;
  check?: CheckBlock;
};
export type SheetTopic = { n: number; name: string; href: string; blocks: SheetBlock[]; /** Every block is extension-level (AA: AHL): the topic heading is hidden in the base view. */ allAhl: boolean };

export const METHOD_TITLE = "Which method when";
export const BOOKLET_TITLE = "In the formula booklet";
/** Short sheet: at most this many rows per lesson. */
export const SHORT_ROWS_PER_LESSON = 2;
/** Short sheet: a row longer than this many words ranks after the shorter ones. */
const LONG_ROW_WORDS = 30;
// A row that states a condition, exception or trap is worth more on a one-page sheet than a plain statement.
const CONDITION = /\b(only|if|when|unless|not|never|always|must|except|provided|assum\w*|where|for all|constant|ignore\w*)\b|\\neq|\\ne\b|≠|[<>]|\\[lg]eq?\b/i;

const words = (text: string) => text.replace(/\$[^$]*\$/g, " x ").split(/\s+/).filter(Boolean).length;

/**
 * The rows a lesson keeps on the short sheet: its `learn` rows (booklet rows become the topic's pointer line), formulas
 * first, then rows with a condition or trap word, then the rest, longer rows last; capped at SHORT_ROWS_PER_LESSON.
 * `seen` dedupes across the topic, so a formula repeated in a later lesson is kept once. `baseView` picks only from
 * the rows the base view shows (not extension rows), so a base lesson never loses all its rows there.
 */
export function shortRowIndexes(rows: readonly SheetRow[], seen: Set<string> = new Set(), baseView = false): Set<number> {
  const rank = (row: SheetRow) => (row.kind === "formula" ? 0 : CONDITION.test(row.value) ? 1 : 2) + (words(row.value) > LONG_ROW_WORDS ? 3 : 0);
  const picked = rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => row.tag === "learn" && row.kind !== "line" && !(baseView && row.extension))
    .filter(({ row }) => !seen.has(row.value.replace(/\s+/g, "")))
    .sort((a, b) => rank(a.row) - rank(b.row) || a.index - b.index)
    .slice(0, SHORT_ROWS_PER_LESSON);
  for (const { row } of picked) seen.add(row.value.replace(/\s+/g, ""));
  return new Set(picked.map(({ index }) => index));
}

/** Quick checks must fit a panel: a short prompt and short options. */
const CHECK_PROMPT_MAX = 160;
const CHECK_OPTION_MAX = 60;

/** A lesson's panel extras: first base-level figure, first mistake and exam tip, first short multiple-choice check. */
function lessonExtras(course: Course, lesson: Course["lessons"][number]): Pick<SheetBlock, "figure" | "watch" | "tip" | "check"> {
  const base = (level: Level | undefined) => level === undefined || !isExtension(course, level) || isExtension(course, lesson.level);
  let figure: SheetBlock["figure"];
  let check: CheckBlock | undefined;
  for (const section of lesson.sections) {
    if (!base(section.level)) continue;
    for (const block of section.blocks) {
      if (!figure && block.type === "figure" && base(block.level) && course.figures[block.id]) figure = { id: block.id, alt: block.alt };
      if (!check && block.type === "check" && base(block.level) && block.options?.length && block.prompt.length <= CHECK_PROMPT_MAX && block.options.every((option) => option.text.length <= CHECK_OPTION_MAX)) check = block;
    }
  }
  return {
    ...(figure ? { figure } : {}),
    ...(lesson.mistakes[0] ? { watch: lesson.mistakes[0] } : {}),
    ...(lesson.examTips[0] ? { tip: lesson.examTips[0] } : {}),
    ...(check ? { check } : {}),
  };
}

/** "Element: one kind of atom. Compound: …" → one part per "Term: meaning" sentence; text without a lead is one part. */
const LEAD = /^([A-Z][A-Za-z0-9 ()'\u2019\-]{0,38}):\s+([\s\S]+)$/;
const LEAD_SPLIT = /(?<=\.)\s+(?=[A-Z][A-Za-z0-9 ()'\u2019\-]{0,38}:\s)/;
export type FactPart = { lead?: string; text: string };
export function factParts(text: string): FactPart[] {
  // Split on a copy with maths, term links and lesson links blanked out, so a split never lands inside one.
  const masked = text.replace(/\$[^$]*\$|\[\[[^\]]*\]\]|\{\{[^}]*\}\}|`[^`]*`/g, (span) => "_".repeat(span.length));
  const parts: FactPart[] = [];
  let from = 0;
  for (const match of masked.matchAll(new RegExp(LEAD_SPLIT, "g"))) {
    parts.push(leadPart(text.slice(from, match.index)));
    from = match.index + match[0].length;
  }
  parts.push(leadPart(text.slice(from)));
  return parts;
}
function leadPart(part: string): FactPart {
  const match = LEAD.exec(part);
  return match ? { lead: match[1], text: match[2] } : { text: part };
}

/** Test me: the first few words of a fact without a lead stay visible as the cue; null when no safe split exists. */
const CUE_WORDS = 4;
export function factCue(text: string): { cue: string; rest: string } | null {
  const words = text.split(" ");
  if (words.length <= CUE_WORDS + 2) return null;
  const cue = words.slice(0, CUE_WORDS).join(" ");
  if (/[$[{`]/.test(cue)) return null;
  return { cue, rest: words.slice(CUE_WORDS).join(" ") };
}

/** Words inside `\text{}` beyond this make a display-style fraction wider than a sheet column. */
const WORDY_TEXT = 24;

/** Display style (full-size fractions) reads better, unless the formula spells out long words: those stay inline-sized to fit a column. */
export function sheetTex(tex: string): string {
  const words = [...tex.matchAll(/\\text\{([^}]*)\}/g)].map((match) => match[1]).join(" ");
  return words.length > WORDY_TEXT ? tex : `\\displaystyle ${tex}`;
}

/** Test me: a formula splits at its one top-level "=" into a visible left side and a hidden right side; null when it can't. */
export function splitFormula(tex: string): { lhs: string; rhs: string } | null {
  if (/\\(ce|pu|begin|text)\b|\\left|\\right|&|\\\\/.test(tex)) return null;
  let depth = 0;
  let at = -1;
  for (let i = 0; i < tex.length; i++) {
    const ch = tex[i];
    if (ch === "{") depth++;
    else if (ch === "}") depth--;
    else if (ch === "=" && depth === 0 && tex[i - 1] !== "\\") {
      if (at >= 0) return null;
      at = i;
    }
  }
  if (at <= 0) return null;
  const lhs = tex.slice(0, at).trim();
  const rhs = tex.slice(at + 1).trim();
  return lhs && rhs ? { lhs, rhs } : null;
}

/** One topic's blocks in syllabus order: lesson blocks first, then the short sheet's booklet pointer, then the full sheet's method blocks (base, then extension level). */
export function topicBlocks(course: Course, topic: Course["topics"][number]): SheetBlock[] {
  const labels = bookletLabels(course.items);
  const shortSeen = new Set<string>();
  const shortSeenBase = new Set<string>();
  // Booklet rows leave the short sheet; the topic's pointer names what they were, per level.
  const bookletNames: Record<"base" | "extension", string[]> = { base: [], extension: [] };
  const lessonBlocks = lessonsForTopic(course, topic.n).flatMap((lesson): SheetBlock[] => {
    // A row's level is its block's, else its section's, else the lesson's.
    const ext = (level: Level | undefined) => !isExtension(course, lesson.level) && level !== undefined && isExtension(course, level);
    const rows = lesson.sections.flatMap((section) =>
      section.blocks.flatMap((block): SheetRow[] => {
        const extension = ext("level" in block ? (block.level ?? section.level) : section.level) ? { extension: true as const } : {};
        if (block.type === "formula" && block.cheatSheet) {
          const label = block.tag === "booklet" && block.bookletId ? labels.get(block.bookletId) : undefined;
          return [{ kind: "formula", value: block.tex, tag: block.tag, ...(label ? { label } : {}), ...extension }];
        }
        if (block.type === "fact" && block.cheatSheet) return [{ kind: "fact", value: block.text, tag: block.tag, ...extension }];
        return [];
      }),
    );
    // A formula or fact flagged in the body and again in the takeaways is shown once (style guide §4).
    const seen = new Set<string>();
    const unique = rows.filter((row) => {
      const key = `${row.kind}:${row.value.replace(/\s+/g, "")}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (!unique.length) return [];
    // A base lesson whose sheet rows are all extension-level shows as an extension block (hidden in the base view).
    const allExtension = unique.every((row) => row.extension);
    const level = allExtension ? course.levels.extension : lesson.level;
    const plainRows: SheetRow[] = allExtension ? unique.map(({ kind, value, tag, label }) => ({ kind, value, tag, ...(label ? { label } : {}) })) : unique;
    const keep = shortRowIndexes(plainRows, shortSeen);
    // An extension-level block is hidden in the base view, so it needs no base pick.
    const keepBase = isExtension(course, level) ? new Set<number>() : shortRowIndexes(plainRows, shortSeenBase, true);
    const blockRows = plainRows.map((row, index) => ({
      ...row,
      ...(keep.has(index) ? { short: true as const } : {}),
      ...(keepBase.has(index) ? { shortBase: true as const } : {}),
    }));
    for (const row of plainRows) {
      if (row.tag !== "booklet") continue;
      const bucket = isExtension(course, level) || row.extension ? bookletNames.extension : bookletNames.base;
      const name = row.label ?? lesson.title;
      if (!bucket.includes(name)) bucket.push(name);
    }
    const extras = lessonExtras(course, lesson);
    return [{ key: lesson.item, item: lesson.item, title: lesson.title, href: lessonPath(course, lesson), level, rows: blockRows, ...extras }];
  });
  const bookletBlocks = (["base", "extension"] as const).flatMap((view): SheetBlock[] => {
    const names = bookletNames[view];
    if (!names.length) return [];
    const value = `${names.join("; ")}.`;
    return [{ key: `${topic.slug}-booklet-${view}`, title: BOOKLET_TITLE, level: course.levels[view], rows: [{ kind: "line", value, tag: "booklet", short: true, shortBase: true }], only: "short" }];
  });
  const lines = course.cheatSheets[topic.slug]?.lines ?? [];
  const methodBlocks = [course.levels.base, course.levels.extension].flatMap((level): SheetBlock[] => {
    const rows = lines.filter((line) => line.level === level).map((line): SheetRow => ({ kind: "line", value: line.text, tag: line.tag }));
    return rows.length ? [{ key: `${topic.slug}-method-${level}`, title: METHOD_TITLE, level, rows, only: "full" as const }] : [];
  });
  return [...lessonBlocks, ...bookletBlocks, ...methodBlocks];
}

/** The topic sheet, or the course sheet (the union of the topic sheets) when `topic` is omitted. */
export function sheetTopics(course: Course, topic?: Course["topics"][number]): SheetTopic[] {
  return (topic ? [topic] : course.topics)
    .map((entry) => ({ n: entry.n, name: entry.name, href: topicPath(course, entry.n), blocks: topicBlocks(course, entry), allAhl: false }))
    .filter((entry) => entry.blocks.length > 0)
    .map((entry) => ({ ...entry, allAhl: entry.blocks.every((block) => isExtension(course, block.level)) }));
}
