// Maps bank questions to written lessons ("Learn this topic", the explanation's "Revise" link, paper reports,
// the syllabus page). Server-side: loads the courses. Every link is gated by its course's visibility.
import { COURSES, isCourseVisible, lessonPath, lessonsForTopic, type Course } from "./course";
import { GROUPS } from "./groups";
import { compareItems } from "./items";
import type { PracticeLevel } from "./practice";
import { itemPracticeLabels, subtopicPracticeFile } from "./subtopic-practice";
import { routedNotesKey } from "./notes-link-key";
import type { Lesson, ViewLevel } from "./types";

export type LessonLink = { href: string; label: string };

const BANK_LEVELS: Record<string, PracticeLevel> = { "ib-sl": "SL", "ib-hl": "HL" };

/** First written lesson among the group's items, in syllabus order, at that level (SL sees only SL items). Null when none, or the course is hidden. */
export function lessonForGroup(course: Course, groupId: string, level: PracticeLevel): LessonLink | null {
  if (!isCourseVisible(course)) return null;
  const group = GROUPS.find((entry) => entry.id === groupId);
  if (!group) return null;
  for (const item of [...group.memberOfficialItems].sort(compareItems)) {
    const lesson = course.lessons.find((entry) => entry.item === item && (level === "HL" || entry.level === "SL"));
    if (lesson) return { href: lessonPath(course, lesson), label: lesson.title };
  }
  return null;
}

/** The written lesson for one syllabus item at that level (SL sees only SL items). Null when none, or the course is hidden. */
export function lessonForItem(course: Course, item: string, level: PracticeLevel): LessonLink | null {
  if (!isCourseVisible(course)) return null;
  const lesson = course.lessons.find((entry) => entry.item === item && (level === "HL" || entry.level === "SL"));
  return lesson ? { href: lessonPath(course, lesson), label: lesson.title } : null;
}

/** AA bank: keys are syllabus item ids ("5.16") and group student-facing names (the fallback for an untagged question). */
function aaLinks(course: Course, level: PracticeLevel): Record<string, LessonLink> {
  const links: Record<string, LessonLink> = {};
  for (const lesson of course.lessons) {
    const link = lessonForItem(course, lesson.item, level);
    if (link) links[lesson.item] = link;
  }
  for (const group of GROUPS) {
    const link = lessonForGroup(course, group.id, level);
    if (link) links[group.studentFacingName] = link;
  }
  return links;
}

/**
 * Official-codes bank: keys are the `officialCodeRefs` a question carries ("current_2025:C1.1"). A Core
 * question's code belongs to a section with a Core lesson, so each lesson links from both its codes.
 */
function codeLinks(course: Course): Record<string, LessonLink> {
  const practice = course.practice;
  if (practice.kind !== "official-codes") return {};
  const links: Record<string, LessonLink> = {};
  for (const lesson of course.lessons) {
    const link = { href: lessonPath(course, lesson), label: lesson.title };
    for (const view of ["base", "extension"] as ViewLevel[]) {
      if (view === "base" && lesson.level !== course.levels.base) continue;
      links[`${practice.refPrefix}${practice.codes[view].replace("{item}", lesson.item)}`] = link;
    }
  }
  return links;
}

/** The view a bank belongs to in a course: the extension level's bank sees every lesson, the base level's only base lessons. */
const bankView = (course: Course, bankSlug: string): ViewLevel => (course.banks[course.levels.labels.extension] === bankSlug ? "extension" : "base");

/**
 * Bank-subtopics course: each practice label (an item's own, then any it also teaches) with a written lesson, in item order, and the first such lesson (the
 * base level's bank only links base lessons). `shared` when more items than one practise the label.
 */
function subtopicLessons(course: Course, bankSlug: string, view: ViewLevel = bankView(course, bankSlug)): { label: string; lesson: Lesson; shared: boolean }[] {
  const entries = [...course.items.items].sort((a, b) => a.topic - b.topic || compareItems(a.item, b.item));
  const found = new Map<string, { label: string; lesson: Lesson; shared: boolean }>();
  for (const entry of entries) {
    const lesson = course.lessons.find((candidate) => candidate.item === entry.item && (view === "extension" || candidate.level === course.levels.base));
    if (!lesson) continue;
    for (const label of itemPracticeLabels(entry)) {
      if (!found.has(label)) found.set(label, { label, lesson, shared: entries.filter((other) => itemPracticeLabels(other).includes(label)).length > 1 });
    }
  }
  return [...found.values()];
}

/**
 * Bank-subtopics bank: keys are the subtopic labels questions carry. A label several lessons share is the link's text.
 * One bank for both levels (IGCSE sciences): a label whose first lesson is extension-only also gets a base-route key
 * (`routedNotesKey`) to its first base lesson, so a Core question never opens an Extended-only lesson.
 */
function subtopicLinks(course: Course, bankSlug: string): Record<string, LessonLink> {
  const link = ({ label, lesson, shared }: { label: string; lesson: Lesson; shared: boolean }): LessonLink => ({ href: lessonPath(course, lesson), label: shared ? label : lesson.title });
  const links: Record<string, LessonLink> = Object.fromEntries(subtopicLessons(course, bankSlug).map((entry) => [entry.label, link(entry)]));
  const baseRoute = course.practice.kind === "bank-subtopics" ? course.practice.routes?.[course.levels.labels.base] : undefined;
  if (baseRoute && bankView(course, bankSlug) === "extension") {
    for (const entry of subtopicLessons(course, bankSlug, "base")) {
      if (links[entry.label]?.href !== link(entry).href) links[routedNotesKey(baseRoute, entry.label)] = link(entry);
    }
  }
  return links;
}

/** Visible courses practised in that bank. */
const coursesForBank = (bankSlug: string) => COURSES.filter((course) => isCourseVisible(course) && Object.values(course.banks).includes(bankSlug));

/**
 * Lesson links for a bank page; undefined unless a course practised there is visible and has a link.
 * The explorer looks a question up by its item tags, then its subtopics, then its official code refs.
 */
export function notesLinksForBank(bankSlug: string): Record<string, LessonLink> | undefined {
  const links: Record<string, LessonLink> = {};
  for (const course of coursesForBank(bankSlug)) {
    if (course.practice.kind === "aa-items") {
      const level = BANK_LEVELS[bankSlug];
      if (level) Object.assign(links, aaLinks(course, level));
    } else if (course.practice.kind === "bank-subtopics") Object.assign(links, subtopicLinks(course, bankSlug));
    else Object.assign(links, codeLinks(course));
  }
  return Object.keys(links).length ? links : undefined;
}

/** One lesson on a bank's "Revise this topic" card. */
/** `extension`: an Extended-only lesson (two-level courses), which a Core view must not recommend. */
export type NotesCardLesson = { href: string; item: string; title: string; minutes: number; extension?: true };

/**
 * The bank's "Revise this topic" card data: every lesson the bank can link, in syllabus order, and each subtopic filter
 * label's lessons (indexes into `lessons`). AA labels are the taxonomy groups; bank-subtopics labels are the practice
 * labels. Official-codes banks (0580) have no label map: the explorer ranks the lessons of the questions shown.
 * `topics`: each topic filter value's lessons, with its notes page when the bank's topics are the course's (AA, 0580).
 */
export type NotesCard = { courseHref: string; courseName: string; lessons: NotesCardLesson[]; subtopics: Record<string, number[]>; topics: Record<string, { href?: string; lessons: number[] }> };

export function notesCardForBank(bankSlug: string): NotesCard | undefined {
  const course = coursesForBank(bankSlug)[0];
  if (!course) return undefined;
  const level = BANK_LEVELS[bankSlug];
  if (course.practice.kind === "aa-items" && !level) return undefined;
  const view = bankView(course, bankSlug);
  const shown = course.lessons
    .filter((lesson) => course.practice.kind === "aa-items" ? level === "HL" || lesson.level === "SL" : course.practice.kind === "bank-subtopics" ? view === "extension" || lesson.level === course.levels.base : true)
    .sort((a, b) => compareItems(a.item, b.item));
  if (!shown.length) return undefined;
  const index = new Map(shown.map((lesson, i) => [lesson.item, i]));
  const subtopics: Record<string, number[]> = {};
  const add = (label: string, item: string) => {
    const i = index.get(item);
    if (i === undefined) return;
    const list = (subtopics[label] ??= []);
    if (!list.includes(i)) list.push(i);
  };
  if (course.practice.kind === "aa-items") {
    for (const group of GROUPS) if (group.applicability.includes(level)) for (const item of group.memberOfficialItems) add(group.studentFacingName, item);
  } else if (course.practice.kind === "bank-subtopics") {
    for (const entry of course.items.items) for (const label of itemPracticeLabels(entry)) add(label, entry.item);
  }
  for (const list of Object.values(subtopics)) list.sort((a, b) => a - b);
  const topics: NotesCard["topics"] = {};
  if (course.practice.kind === "bank-subtopics") {
    // The bank's topics are not the course's: a topic gets the lessons of its subtopics.
    const parents = subtopicPracticeFile(course).parents;
    for (const [label, list] of Object.entries(subtopics)) {
      const topic = parents[label];
      if (!topic) continue;
      const entry = (topics[topic] ??= { lessons: [] });
      for (const i of list) if (!entry.lessons.includes(i)) entry.lessons.push(i);
    }
    for (const entry of Object.values(topics)) entry.lessons.sort((a, b) => a - b);
  } else {
    for (const topic of course.topics) {
      const list = shown.flatMap((lesson, i) => (lesson.topic === topic.n ? [i] : []));
      if (list.length) topics[topic.name] = { href: `/revision-notes/${course.slug}/${topic.slug}`, lessons: list };
    }
  }
  return {
    courseHref: `/revision-notes/${course.slug}`,
    courseName: course.name,
    lessons: shown.map((lesson) => ({ href: lessonPath(course, lesson), item: lesson.item, title: lesson.title, minutes: lesson.readingMinutes, ...(course.practice.kind !== "aa-items" && lesson.level === course.levels.extension ? { extension: true as const } : {}) })),
    subtopics,
    topics,
  };
}

/** A bank topic page's "Revise first" link: the visible course topic page with the same slug, if it has lessons. */
export function topicNotesHrefForBank(bankSlug: string, topicSlug: string): string | undefined {
  const course = coursesForBank(bankSlug)[0];
  const topic = course?.topics.find((entry) => entry.slug === topicSlug);
  return course && topic && lessonsForTopic(course, topic.n).length ? `/revision-notes/${course.slug}/${topic.slug}` : undefined;
}

/** Parent topic name to its topic notes page, for paper reports (topics there are primary topics). */
export function notesTopicLinksForBank(bankSlug: string): Record<string, LessonLink> | undefined {
  const course = coursesForBank(bankSlug)[0];
  if (!course) return undefined;
  if (course.practice.kind === "bank-subtopics") {
    // The bank's topics are not the course's: each opens the first lesson practising one of its subtopics.
    const parents = subtopicPracticeFile(course).parents;
    const links: Record<string, LessonLink> = {};
    for (const { label, lesson } of subtopicLessons(course, bankSlug)) {
      const topic = parents[label];
      if (topic && !links[topic]) links[topic] = { href: lessonPath(course, lesson), label: lesson.title };
    }
    return Object.keys(links).length ? links : undefined;
  }
  return Object.fromEntries(course.topics.filter((topic) => lessonsForTopic(course, topic.n).length).map((topic) => [topic.name, { href: `/revision-notes/${course.slug}/${topic.slug}`, label: `${topic.name} notes` }]));
}

export type SyllabusNote = { name: string; topic: string; href: string; label: string };

/** AA syllabus groups with a written lesson, in teaching order. */
function aaSyllabusNotes(course: Course, level: PracticeLevel): SyllabusNote[] {
  return [...GROUPS]
    .filter((group) => group.applicability.includes(level))
    .sort((a, b) => a.teachingOrder - b.teachingOrder)
    .flatMap((group) => {
      const link = lessonForGroup(course, group.id, level);
      return link ? [{ name: group.studentFacingName, topic: group.parentTopic, ...link }] : [];
    });
}

/** Official-codes course: each section with a written lesson, in syllabus order. */
function sectionSyllabusNotes(course: Course): SyllabusNote[] {
  return [...course.lessons].sort((a, b) => compareItems(a.item, b.item)).map((lesson) => ({
    name: `${lesson.item} ${course.items.items.find((entry) => entry.item === lesson.item)?.name ?? lesson.title}`,
    topic: course.topics.find((topic) => topic.n === lesson.topic)?.name ?? "",
    href: lessonPath(course, lesson),
    label: lesson.title,
  }));
}

/** Lessons for the bank's syllabus page, from every visible course practised there. Empty while those courses are hidden. */
export function syllabusNotesForBank(bankSlug: string): SyllabusNote[] {
  return coursesForBank(bankSlug).flatMap((course) => {
    if (course.practice.kind === "aa-items") {
      const level = BANK_LEVELS[bankSlug];
      return level ? aaSyllabusNotes(course, level) : [];
    }
    if (course.practice.kind === "bank-subtopics") {
      const parents = subtopicPracticeFile(course).parents;
      return subtopicLessons(course, bankSlug).map(({ label, lesson }) => ({ name: label, topic: parents[label] ?? "", href: lessonPath(course, lesson), label: lesson.title }));
    }
    return sectionSyllabusNotes(course);
  });
}
