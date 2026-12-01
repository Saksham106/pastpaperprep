// Client-safe: which lessons the bank's "Revise this topic" card shows for the current filters.
import type { NotesCard, NotesCardLesson } from "@/lib/course-notes/group-lessons";

export type NotesCardView = { kind: "subtopic" | "topic"; key: string; lessons: NotesCardLesson[]; more: boolean; moreHref?: string };

const MAX_LESSONS = 3;

/**
 * One to three subtopics picked: their lessons from the label map, or (no label match, as for 0580 sections) the
 * shown questions' lessons ranked by how many questions link each, keeping those linked by at least a tenth of them.
 * One topic and no subtopic: the topic's first lessons in syllabus order, with its notes page. Null when nothing fits.
 */
export function notesCardView(card: NotesCard | undefined, filters: { topics?: string[]; subtopics?: string[] }, shownHrefs: (string | undefined)[]): NotesCardView | null {
  if (!card) return null;
  const subtopics = filters.subtopics ?? [];
  const topics = filters.topics ?? [];
  const key = (kind: string) => `${kind}:${[...topics, ...subtopics].join("|")}`;
  const view = (kind: NotesCardView["kind"], picked: number[], moreHref?: string): NotesCardView | null =>
    picked.length ? { kind, key: key(kind), lessons: picked.slice(0, MAX_LESSONS).map((i) => card.lessons[i]), more: picked.length > MAX_LESSONS, moreHref } : null;
  if (!subtopics.length && topics.length === 1) {
    const topic = card.topics[topics[0]];
    return topic ? view("topic", topic.lessons, topic.href) : null;
  }
  if (subtopics.length < 1 || subtopics.length > 3) return null;
  let picked = [...new Set(subtopics.flatMap((label) => card.subtopics[label] ?? []))].sort((a, b) => a - b);
  if (!picked.length) {
    const byHref = new Map(card.lessons.map((lesson, i) => [lesson.href, i]));
    const counts = new Map<number, number>();
    let total = 0;
    for (const href of shownHrefs) {
      const i = href === undefined ? undefined : byHref.get(href);
      if (i === undefined) continue;
      total += 1;
      counts.set(i, (counts.get(i) ?? 0) + 1);
    }
    picked = [...counts].filter(([, n]) => n >= total / 10).sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([i]) => i);
  }
  return view("subtopic", picked);
}

/** The card lesson behind a question's notes link, for the reading time on the answer's revise strip. */
export function notesCardLesson(card: NotesCard | undefined, href: string | undefined): NotesCardLesson | undefined {
  return href ? card?.lessons.find((lesson) => lesson.href === href) : undefined;
}
