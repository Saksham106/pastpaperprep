import { describe, expect, it } from "vitest";
import type { NotesCard } from "@/lib/course-notes/group-lessons";
import { notesCardLesson, notesCardView } from "@/lib/notes-card";

const lesson = (item: string) => ({ href: `/n/${item}`, item, title: `Lesson ${item}`, minutes: 20 });
const card: NotesCard = { courseHref: "/n", courseName: "Course", lessons: ["1.1", "1.6", "5.1", "6.1", "7.1"].map(lesson), subtopics: { Moles: [1, 2], Atoms: [0], Wide: [0, 1, 2, 3] }, topics: { Number: { href: "/n/number", lessons: [0, 1, 2, 3] }, Bonding: { lessons: [4] } } };

describe("notesCardView", () => {
  it("lists every lesson that teaches the picked subtopic, in syllabus order", () => {
    const view = notesCardView(card, { subtopics: ["Moles"] }, []);
    expect(view).toMatchObject({ kind: "subtopic", more: false });
    expect(view!.lessons.map((entry) => entry.item)).toEqual(["1.6", "5.1"]);
  });

  it("merges up to three subtopics, caps at three rows and offers the rest", () => {
    const view = notesCardView(card, { subtopics: ["Atoms", "Wide"] }, []);
    expect(view!.lessons.map((entry) => entry.item)).toEqual(["1.1", "1.6", "5.1"]);
    expect(view!.more).toBe(true);
    expect(notesCardView(card, { subtopics: ["Atoms", "Moles", "Wide", "Other"] }, [])).toBeNull();
  });

  it("lists a topic's first lessons in syllabus order and links its notes page for the rest", () => {
    const view = notesCardView(card, { topics: ["Number"] }, []);
    expect(view).toMatchObject({ kind: "topic", key: "topic:Number", more: true, moreHref: "/n/number" });
    expect(view!.lessons.map((entry) => entry.item)).toEqual(["1.1", "1.6", "5.1"]);
    expect(notesCardView(card, { topics: ["Bonding"] }, [])).toMatchObject({ more: false, moreHref: undefined });
    expect(notesCardView(card, { topics: ["Unknown"] }, ["/n/1.1"])).toBeNull();
  });

  it("ranks the shown questions' lessons for an unmapped subtopic, dropping ones under a tenth of them", () => {
    const hrefs = [...Array(12).fill("/n/6.1"), ...Array(5).fill("/n/1.1"), "/n/7.1", undefined, "/elsewhere"];
    expect(notesCardView(card, { subtopics: ["Indices"] }, hrefs)!.lessons.map((entry) => entry.item)).toEqual(["6.1", "1.1"]);
  });

  it("falls back to the shown questions when a subtopic has no label (0580 sections)", () => {
    expect(notesCardView(card, { subtopics: ["1.1 Types of number"] }, ["/n/1.1", "/n/1.1"])!.lessons.map((entry) => entry.item)).toEqual(["1.1"]);
  });

  it("shows nothing without notes, without a topic choice, for several topics, or with no linked question", () => {
    expect(notesCardView(undefined, { subtopics: ["Moles"] }, [])).toBeNull();
    expect(notesCardView(card, {}, ["/n/1.1"])).toBeNull();
    expect(notesCardView(card, { topics: ["A", "B"] }, ["/n/1.1"])).toBeNull();
    expect(notesCardView(card, { subtopics: ["Indices"] }, [undefined, "/x"])).toBeNull();
  });

  it("finds a question link's lesson for the answer's reading time", () => {
    expect(notesCardLesson(card, "/n/5.1")?.item).toBe("5.1");
    expect(notesCardLesson(card, undefined)).toBeUndefined();
    expect(notesCardLesson(undefined, "/n/5.1")).toBeUndefined();
  });
});
