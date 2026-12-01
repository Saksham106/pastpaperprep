import { describe, expect, it } from "vitest";
import type { NotesCard } from "@/lib/course-notes/group-lessons";
import { notesCardLesson, notesCardView, type NotesCardQuestion } from "@/lib/notes-card";

const lesson = (item: string, extension = false) => ({ href: `/n/${item}`, item, title: `Lesson ${item}`, minutes: 20, ...(extension ? { extension: true as const } : {}) });
const card: NotesCard = {
  courseHref: "/n", courseName: "Course",
  lessons: [lesson("1.1"), lesson("1.6"), lesson("5.1"), lesson("6.1"), lesson("7.1"), lesson("7.2", true), lesson("7.3", true)],
  subtopics: { Moles: [1, 2], Atoms: [0], Wide: [0, 1, 2, 3], Vectors: [4, 5, 6] },
  topics: { Number: { href: "/n/number", lessons: [0, 1, 2, 3] }, Bonding: { lessons: [4] }, Geometry: { href: "/n/geometry", lessons: [5, 6, 4] } },
};
const q = (href: string | undefined, subtopics: string[]): NotesCardQuestion => ({ href, subtopics });
const items = (view: ReturnType<typeof notesCardView>) => view!.lessons.map((entry) => entry.item);

describe("notesCardView", () => {
  it("lists every lesson that teaches the picked subtopic, in syllabus order", () => {
    const view = notesCardView(card, { subtopics: ["Moles"] }, []);
    expect(view).toMatchObject({ kind: "subtopic", more: false });
    expect(items(view)).toEqual(["1.6", "5.1"]);
  });

  it("represents every picked subtopic before any gets a second lesson, capped at three", () => {
    const view = notesCardView(card, { subtopics: ["Wide", "Atoms", "Moles"] }, []);
    expect(items(view)).toEqual(["1.1", "1.6", "5.1"]);
    expect(view!.more).toBe(true);
    // A mapped selection must not crowd out an unmapped one (0625 Forces + Density): each is resolved on its own.
    const shown = [...Array(8).fill(q("/n/6.1", ["Forces"])), ...Array(40).fill(q("/n/1.6", ["Moles"]))];
    expect(items(notesCardView(card, { subtopics: ["Moles", "Forces"] }, shown))).toEqual(["1.6", "6.1", "5.1"]);
    expect(notesCardView(card, { subtopics: ["Atoms", "Moles", "Wide", "Other"] }, [])).toBeNull();
  });

  it("never recommends an Extended-only lesson in the Core view", () => {
    expect(items(notesCardView(card, { subtopics: ["Vectors"] }, [], "core"))).toEqual(["7.1"]);
    expect(items(notesCardView(card, { subtopics: ["Vectors"] }, [], "extended"))).toEqual(["7.1", "7.2", "7.3"]);
    expect(items(notesCardView(card, { topics: ["Geometry"] }, [], "core"))).toEqual(["7.1"]);
    expect(notesCardView(card, { subtopics: ["Vectors"] }, [], "core")!.key).toBe("subtopic:core:Vectors");
  });

  it("lists a topic's first lessons in syllabus order and links its notes page for the rest", () => {
    const view = notesCardView(card, { topics: ["Number"] }, []);
    expect(view).toMatchObject({ kind: "topic", key: "topic:all:Number", more: true, moreHref: "/n/number" });
    expect(items(view)).toEqual(["1.1", "1.6", "5.1"]);
    expect(notesCardView(card, { topics: ["Bonding"] }, [])).toMatchObject({ more: false, moreHref: undefined });
    expect(notesCardView(card, { topics: ["Unknown"] }, [q("/n/1.1", [])])).toBeNull();
  });

  it("ranks the questions on screen for an unmapped subtopic, out of all of them, keeping lessons linked by a tenth", () => {
    // 20 shown: 12 → 6.1, 3 → 1.1, 1 → 7.1, 4 with no lesson. The tenth is of all 20, so 7.1 (1) drops and 1.1 (3) stays.
    const shown = [...Array(12).fill(q("/n/6.1", ["Indices"])), ...Array(3).fill(q("/n/1.1", ["Indices"])), q("/n/7.1", ["Indices"]), ...Array(4).fill(q(undefined, ["Indices"]))];
    expect(items(notesCardView(card, { subtopics: ["Indices"] }, shown))).toEqual(["6.1", "1.1"]);
    expect(notesCardView(card, { subtopics: ["Indices"] }, [q(undefined, ["Indices"]), q("/x", ["Indices"])])).toBeNull();
  });

  it("shows nothing without notes, without a topic choice, or for several topics", () => {
    expect(notesCardView(undefined, { subtopics: ["Moles"] }, [])).toBeNull();
    expect(notesCardView(card, {}, [q("/n/1.1", [])])).toBeNull();
    expect(notesCardView(card, { topics: ["A", "B"] }, [q("/n/1.1", [])])).toBeNull();
  });

  it("finds a question link's lesson for the answer's reading time", () => {
    expect(notesCardLesson(card, "/n/5.1")?.item).toBe("5.1");
    expect(notesCardLesson(card, undefined)).toBeUndefined();
    expect(notesCardLesson(undefined, "/n/5.1")).toBeUndefined();
  });
});
