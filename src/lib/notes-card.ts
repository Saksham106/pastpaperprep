// Client-safe: which lessons the bank's "Revise this topic" card shows for the current filters.
import type { NotesCard, NotesCardLesson } from "@/lib/course-notes/group-lessons";

export type NotesCardView = { kind: "subtopic" | "topic"; key: string; lessons: NotesCardLesson[]; more: boolean; moreHref?: string };

/** A question on screen: its notes link (if any) and its subtopic labels. */
export type NotesCardQuestion = { href?: string; subtopics?: readonly string[] };

const MAX_LESSONS = 3;

/** The shown questions' lessons by how many of them link each, out of all of them; keeps those linked by at least a tenth. */
function rankShown(card: NotesCard, questions: readonly NotesCardQuestion[], eligible: (i: number) => boolean): number[] {
  const byHref = new Map(card.lessons.map((lesson, i) => [lesson.href, i]));
  const counts = new Map<number, number>();
  for (const question of questions) {
    const i = question.href === undefined ? undefined : byHref.get(question.href);
    if (i !== undefined && eligible(i)) counts.set(i, (counts.get(i) ?? 0) + 1);
  }
  return [...counts].filter(([, n]) => n >= questions.length / 10).sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([i]) => i);
}

/** Take from each list in turn, so every selection is represented before any gets a second lesson. */
function interleave(lists: number[][]): number[] {
  const out: number[] = [];
  for (let round = 0; lists.some((list) => round < list.length); round += 1) {
    for (const list of lists) if (round < list.length && !out.includes(list[round])) out.push(list[round]);
  }
  return out;
}

/**
 * One to three subtopics picked: each one's lessons on its own (from the label map, or, with no label match as for 0580
 * sections, the questions on screen with that subtopic ranked by how many link each lesson), then taken in turn.
 * One topic and no subtopic: the topic's first lessons in syllabus order, with its notes page.
 * A Core view never gets an Extended-only lesson. Null when nothing fits.
 */
export function notesCardView(card: NotesCard | undefined, filters: { topics?: string[]; subtopics?: string[] }, shown: readonly NotesCardQuestion[], route = "all"): NotesCardView | null {
  if (!card) return null;
  const subtopics = filters.subtopics ?? [];
  const topics = filters.topics ?? [];
  const eligible = (i: number) => route !== "core" || !card.lessons[i].extension;
  const key = (kind: string) => `${kind}:${route}:${[...topics, ...subtopics].join("|")}`;
  const view = (kind: NotesCardView["kind"], picked: number[], moreHref?: string): NotesCardView | null =>
    picked.length ? { kind, key: key(kind), lessons: picked.slice(0, MAX_LESSONS).map((i) => card.lessons[i]), more: picked.length > MAX_LESSONS, moreHref } : null;
  if (!subtopics.length && topics.length === 1) {
    const topic = card.topics[topics[0]];
    return topic ? view("topic", topic.lessons.filter(eligible), topic.href) : null;
  }
  if (subtopics.length < 1 || subtopics.length > 3) return null;
  const perSelection = subtopics.map((label) => {
    const direct = (card.subtopics[label] ?? []).filter(eligible);
    return direct.length ? direct : rankShown(card, shown.filter((question) => question.subtopics?.includes(label)), eligible);
  });
  return view("subtopic", interleave(perSelection));
}

/** The card lesson behind a question's notes link, for the reading time on the answer's revise strip. */
export function notesCardLesson(card: NotesCard | undefined, href: string | undefined): NotesCardLesson | undefined {
  return href ? card?.lessons.find((lesson) => lesson.href === href) : undefined;
}
