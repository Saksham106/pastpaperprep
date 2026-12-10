// Keys of the bank page's question → lesson link map (notesLinksForBank). Client-safe: the explorer looks links up with it.

/**
 * A label's link for one syllabus route ("core"), when it differs from the label's own link. One bank holds both IGCSE
 * levels, and a label's first lesson can be Extended-only (0620's mole label: 3.3.1), which a Core question must not open.
 */
export const routedNotesKey = (route: string, label: string): string => `route:${route}|${label}`;

type LinkedQuestion = { officialItems?: string[]; subtopics?: string[]; officialCodeRefs?: string[]; syllabusRoute?: string };

/** A question's lesson link: its item tags, then its route's link for a subtopic, then the subtopic's, then its official code refs. */
export function notesLinkFor<T>(links: Record<string, T> | undefined, question: LinkedQuestion): T | undefined {
  if (!links) return undefined;
  for (const item of question.officialItems ?? []) if (links[item]) return links[item];
  const route = question.syllabusRoute;
  if (route) for (const name of question.subtopics ?? []) if (links[routedNotesKey(route, name)]) return links[routedNotesKey(route, name)];
  for (const name of question.subtopics ?? []) if (links[name]) return links[name];
  for (const ref of question.officialCodeRefs ?? []) if (links[ref]) return links[ref];
  return undefined;
}
