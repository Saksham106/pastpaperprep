// Client-safe: assembles the cheat-sheet data from lessons and sheet-only lines. No katex here.
import { bookletLabels } from "./booklet-label";
import { isExtension, lessonPath, lessonsForTopic, topicPath, type Course } from "./course";
import type { FormulaTag, Level } from "./types";

export type SheetRow = {
  kind: "formula" | "fact" | "line";
  /** TeX for formula, inline text otherwise. */
  value: string;
  tag: FormulaTag;
  /** The formula booklet's name for a booklet formula ("Mutually exclusive events"), when it adds something. */
  label?: string;
  /** Set only for an extension-level row inside a base block (0580: an Extended formula in a Core lesson): hidden in the base view. */
  extension?: true;
};
export type SheetBlock = { key: string; /** Lesson item, absent for the method block. */ item?: string; title: string; href?: string; level: Level; rows: SheetRow[] };
export type SheetTopic = { n: number; name: string; href: string; blocks: SheetBlock[]; /** Every block is extension-level (AA: AHL): the topic heading is hidden in the base view. */ allAhl: boolean };

export const METHOD_TITLE = "Which method when";

/** One topic's blocks in syllabus order: lesson blocks first, then the sheet-only method blocks (base, then extension level). */
export function topicBlocks(course: Course, topic: Course["topics"][number]): SheetBlock[] {
  const labels = bookletLabels(course.items);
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
    const blockRows = allExtension ? unique.map(({ kind, value, tag, label }) => ({ kind, value, tag, ...(label ? { label } : {}) })) : unique;
    return [{ key: lesson.item, item: lesson.item, title: lesson.title, href: lessonPath(course, lesson), level, rows: blockRows }];
  });
  const lines = course.cheatSheets[topic.slug]?.lines ?? [];
  const methodBlocks = [course.levels.base, course.levels.extension].flatMap((level): SheetBlock[] => {
    const rows = lines.filter((line) => line.level === level).map((line): SheetRow => ({ kind: "line", value: line.text, tag: line.tag }));
    return rows.length ? [{ key: `${topic.slug}-method-${level}`, title: METHOD_TITLE, level, rows }] : [];
  });
  return [...lessonBlocks, ...methodBlocks];
}

/** The topic sheet, or the course sheet (the union of the topic sheets) when `topic` is omitted. */
export function sheetTopics(course: Course, topic?: Course["topics"][number]): SheetTopic[] {
  return (topic ? [topic] : course.topics)
    .map((entry) => ({ n: entry.n, name: entry.name, href: topicPath(course, entry.n), blocks: topicBlocks(course, entry), allAhl: false }))
    .filter((entry) => entry.blocks.length > 0)
    .map((entry) => ({ ...entry, allAhl: entry.blocks.every((block) => isExtension(course, block.level)) }));
}
