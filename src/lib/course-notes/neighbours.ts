// Client-safe: the lesson footer's previous/next links.

/** `option`: the lesson sits in an option topic of a grouped course (IB History), so "My options" can hide it. */
export type Neighbour = { item: string; title: string; href: string; level: string; topic?: number; option?: boolean };

/**
 * Previous and next lesson in the student's view. Extension lessons (AA: AHL) are skipped in the base view, and so is
 * any lesson `shown` rejects (an option the student doesn't study). The current lesson always stays in the list.
 */
export function prevNext<T extends { item: string; level: string }>(lessons: T[], item: string, baseLevel: string, extensionView: boolean, shown?: (lesson: T) => boolean) {
  const visible = lessons.filter((lesson) => lesson.item === item || ((extensionView || lesson.level === baseLevel) && (shown?.(lesson) ?? true)));
  const at = visible.findIndex((lesson) => lesson.item === item);
  return { prev: at > 0 ? visible[at - 1] : undefined, next: at >= 0 ? visible[at + 1] : undefined };
}

/**
 * The only lessons `prevNext` can pick for `item` in either view: its neighbours either side and the nearest base-level
 * lessons. With `topicOf` (a grouped course, whose footer also filters by the student's options) it keeps those nearest
 * lessons per topic, so any choice of options still finds its neighbours. A lesson page sends these instead of the whole course.
 */
export function footerLessons<T extends { item: string; level: string }>(lessons: T[], item: string, baseLevel: string, topicOf?: (lesson: T) => number): T[] {
  const at = lessons.findIndex((lesson) => lesson.item === item);
  if (at < 0) return [];
  const nearest = (from: number, step: 1 | -1, pass: (lesson: T) => boolean) => {
    for (let i = from; i >= 0 && i < lessons.length; i += step) if (pass(lessons[i])) return i;
    return -1;
  };
  const keep = new Set([at]);
  const topics: (number | undefined)[] = topicOf ? [...new Set(lessons.map(topicOf))] : [undefined];
  for (const topic of topics) {
    const inTopic = (lesson: T) => topic === undefined || topicOf!(lesson) === topic;
    for (const step of [-1, 1] as const) {
      keep.add(nearest(at + step, step, inTopic));
      keep.add(nearest(at + step, step, (lesson) => inTopic(lesson) && lesson.level === baseLevel));
    }
  }
  return lessons.filter((_, i) => keep.has(i));
}
