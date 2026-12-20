import { afterEach, describe, expect, it, vi } from "vitest";
import taxonomy from "@/data/aa-official-subtopics/taxonomy.json";
import { COURSES, lessonPath } from "./course";
import { lessonForGroup, lessonForItem, notesLinksForBank, notesTopicLinksForBank, syllabusNotesForBank } from "./group-lessons";
import { notesNavVisible } from "./visibility";
import { lessonFixture } from "./__fixtures__/lesson";
import { subtopicPracticeFile } from "./subtopic-practice";
import { setCourseLessonsForTests, setCoursePublishedForTests } from "./test-visibility";

const course = COURSES[0];
const groups = taxonomy.groups as { id: string; studentFacingName: string; memberOfficialItems: string[] }[];
const lesson = course.lessons[0];
const group = groups.find((g) => g.memberOfficialItems.includes(lesson.item))!;
const visible = { ...course, published: true };

let restorePublished: (() => void) | undefined;
let restore0580: (() => void) | undefined;
let restoreChem: (() => void) | undefined;
let restorePhysics: (() => void) | undefined;
let restoreMathsAi: (() => void) | undefined;
let restorePhysics0625: (() => void) | undefined;
let restoreBiology: (() => void) | undefined;
let restoreEconomics: (() => void) | undefined;
let restoreComputerScience: (() => void) | undefined;
let restoreChemistry0620: (() => void) | undefined;
let restoreBiology0610: (() => void) | undefined;
let restoreBusinessManagement: (() => void) | undefined;
let restoreHistory: (() => void) | undefined;
let restoreAdditionalMaths: (() => void) | undefined;
let restoreCoordinated0654: (() => void) | undefined;
let restoreComputerScience0478: (() => void) | undefined;
let restoreEconomics0455: (() => void) | undefined;
let restorePsychology: (() => void) | undefined;
let restoreEss: (() => void) | undefined;
afterEach(() => {
  restoreMathsAi?.();
  restoreMathsAi = undefined;
  restorePhysics0625?.();
  restorePhysics0625 = undefined;
  restoreBiology?.();
  restoreBiology = undefined;
  restoreEconomics?.();
  restoreEconomics = undefined;
  restoreComputerScience?.();
  restoreComputerScience = undefined;
  restoreChemistry0620?.();
  restoreChemistry0620 = undefined;
  restoreBiology0610?.();
  restoreBiology0610 = undefined;
  restoreBusinessManagement?.();
  restoreBusinessManagement = undefined;
  restoreHistory?.();
  restoreHistory = undefined;
  restoreAdditionalMaths?.();
  restoreAdditionalMaths = undefined;
  restoreCoordinated0654?.();
  restoreCoordinated0654 = undefined;
  restoreComputerScience0478?.();
  restoreComputerScience0478 = undefined;
  restoreEconomics0455?.();
  restoreEconomics0455 = undefined;
  restorePsychology?.();
  restorePsychology = undefined;
  restoreEss?.();
  restoreEss = undefined;
  restorePhysics?.();
  restorePhysics = undefined;
  restoreChem?.();
  restoreChem = undefined;
  restorePublished?.();
  restorePublished = undefined;
  restore0580?.();
  restore0580 = undefined;
  vi.unstubAllEnvs();
});

describe("lessonForGroup", () => {
  it("returns the first written lesson among the group's items at that level", () => {
    const link = lessonForGroup(visible, group.id, "HL");
    expect(link).toEqual({ href: lessonPath(course, lesson), label: lesson.title });
  });
  it("shows only SL items at SL", () => {
    const expected = lesson.level === "SL" ? { href: lessonPath(course, lesson), label: lesson.title } : null;
    expect(lessonForGroup(visible, group.id, "SL")).toEqual(expected);
  });
  it("never returns an AHL lesson at SL, even when it is the first written item of a shared group", () => {
    const shared = groups.find((g) => g.memberOfficialItems.length >= 2)!;
    const [first, second] = [...shared.memberOfficialItems].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    const make = (item: string, level: "SL" | "AHL") => ({ ...lesson, item, level, slug: `s-${item.replace(".", "-")}` });
    const ahlOnly = { ...visible, lessons: [make(first, "AHL")] };
    expect(lessonForGroup(ahlOnly, shared.id, "SL")).toBeNull();
    expect(lessonForGroup(ahlOnly, shared.id, "HL")?.label).toBe(lesson.title);
    const both = { ...visible, lessons: [make(first, "AHL"), make(second, "SL")] };
    expect(lessonForGroup(both, shared.id, "SL")?.href).toBe(lessonPath(both, both.lessons[1]));
    expect(lessonForGroup(both, shared.id, "HL")?.href).toBe(lessonPath(both, both.lessons[0]));
  });
  it("is null for a group with no written lesson, or an unknown group", () => {
    // Every group has a lesson once the course is complete, so drop the lessons to test the empty case.
    expect(lessonForGroup({ ...visible, lessons: [] }, group.id, "HL")).toBeNull();
    expect(lessonForGroup(visible, "nope", "HL")).toBeNull();
  });
  it("is null while the course is hidden, and returns with NOTES_PREVIEW=1", () => {
    const hidden = { ...course, published: false };
    expect(lessonForGroup(hidden, group.id, "HL")).toBeNull();
    vi.stubEnv("NOTES_PREVIEW", "1");
    expect(lessonForGroup(hidden, group.id, "HL")).not.toBeNull();
  });
});

describe("lessonForItem", () => {
  it("returns the written lesson for the item, and only SL lessons at SL", () => {
    expect(lessonForItem(visible, lesson.item, "HL")).toEqual({ href: lessonPath(course, lesson), label: lesson.title });
    expect(lessonForItem(visible, lesson.item, "SL")).toEqual(lesson.level === "SL" ? { href: lessonPath(course, lesson), label: lesson.title } : null);
    const ahl = { ...visible, lessons: [{ ...lesson, level: "AHL" as const }] };
    expect(lessonForItem(ahl, lesson.item, "SL")).toBeNull();
  });
  it("is null for an unwritten item and while the course is hidden", () => {
    expect(lessonForItem(visible, "9.99", "HL")).toBeNull();
    expect(lessonForItem({ ...course, published: false }, lesson.item, "HL")).toBeNull();
  });
});

describe("surface lookups follow visibility", () => {
  it("are empty while the course is unpublished", () => {
    restorePublished = setCoursePublishedForTests(false);
    restore0580 = setCoursePublishedForTests(false, "igcse-maths-0580");
    restoreChem = setCoursePublishedForTests(false, "ib-chemistry");
    restorePhysics = setCoursePublishedForTests(false, "ib-physics");
    restoreMathsAi = setCoursePublishedForTests(false, "ib-math-ai");
    restorePhysics0625 = setCoursePublishedForTests(false, "igcse-physics-0625");
    restoreBiology = setCoursePublishedForTests(false, "ib-biology");
    restoreEconomics = setCoursePublishedForTests(false, "ib-economics");
    restoreComputerScience = setCoursePublishedForTests(false, "ib-computer-science");
    restoreChemistry0620 = setCoursePublishedForTests(false, "igcse-chemistry-0620");
    restoreBiology0610 = setCoursePublishedForTests(false, "igcse-biology-0610");
    restoreBusinessManagement = setCoursePublishedForTests(false, "ib-business-management");
    restoreHistory = setCoursePublishedForTests(false, "ib-history");
    restoreAdditionalMaths = setCoursePublishedForTests(false, "igcse-additional-maths-0606");
    restoreCoordinated0654 = setCoursePublishedForTests(false, "igcse-coordinated-sciences-0654");
    restoreComputerScience0478 = setCoursePublishedForTests(false, "igcse-computer-science-0478");
    restoreEconomics0455 = setCoursePublishedForTests(false, "igcse-economics-0455");
    restorePsychology = setCoursePublishedForTests(false, "ib-psychology");
    restoreEss = setCoursePublishedForTests(false, "ib-ess");
    vi.stubEnv("NOTES_PREVIEW", "");
    expect(course.published).toBe(false);
    expect(notesLinksForBank("ib-hl")).toBeUndefined();
    expect(notesTopicLinksForBank("ib-hl")).toBeUndefined();
    expect(syllabusNotesForBank("ib-hl")).toEqual([]);
    expect(notesNavVisible()).toBe(false);
  });
  it("fill in under NOTES_PREVIEW=1 on an unpublished course, AA links only on AA banks", () => {
    restorePublished = setCoursePublishedForTests(false);
    vi.stubEnv("NOTES_PREVIEW", "1");
    expect(notesNavVisible()).toBe(true);
    expect(notesLinksForBank("ib-hl")?.[group.studentFacingName]?.href).toBe(lessonPath(course, lesson));
    for (const entry of course.lessons) expect(notesLinksForBank("ib-hl")?.[entry.item]?.href, entry.item).toBe(lessonPath(course, entry));
    for (const entry of course.lessons.filter((l) => l.level === "AHL")) expect(notesLinksForBank("ib-sl")?.[entry.item], entry.item).toBeUndefined();
    expect(syllabusNotesForBank("ib-hl").map((n) => n.name)).toContain(group.studentFacingName);
    expect(notesTopicLinksForBank("ib-hl")).toHaveProperty("Calculus");
    // The preview flag shows every course: igcse links go to 0580 lessons only.
    expect(Object.values(notesLinksForBank("igcse") ?? {}).every((link) => link.href.startsWith("/revision-notes/igcse-maths-0580/"))).toBe(true);
    expect(Object.values(notesLinksForBank("igcse-additional") ?? {}).every((link) => link.href.startsWith("/revision-notes/igcse-additional-maths-0606/"))).toBe(true);
    expect(notesLinksForBank("a-level-maths-9709")).toBeUndefined();
    expect(notesTopicLinksForBank("a-level-maths-9709")).toBeUndefined();
  });
  it("0580 links follow the 0580 course's visibility alone: keyed by official code, Core and Extended", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const igcse = COURSES.find((entry) => entry.slug === "igcse-maths-0580")!;
    restore0580 = setCoursePublishedForTests(false, "igcse-maths-0580");
    expect(igcse.published).toBe(false);
    expect(notesLinksForBank("igcse")).toBeUndefined();
    expect(notesTopicLinksForBank("igcse")).toBeUndefined();
    expect(syllabusNotesForBank("igcse")).toEqual([]);
    restore0580();
    restore0580 = undefined;
    expect(igcse.published).toBe(true);
    const links = notesLinksForBank("igcse")!;
    const practice = igcse.practice;
    if (practice.kind !== "official-codes") throw new Error("0580 practises by official code");
    const key = (view: "base" | "extension", item: string) => `${practice.refPrefix}${practice.codes[view].replace("{item}", item)}`;
    // Every lesson links from its Extended code; a Core lesson also from its Core code.
    const expectedKeys: string[] = [];
    for (const entry of igcse.lessons) {
      const link = { href: lessonPath(igcse, entry), label: entry.title };
      expect(links[key("extension", entry.item)], entry.item).toEqual(link);
      expectedKeys.push(key("extension", entry.item));
      if (entry.level === igcse.levels.base) {
        expect(links[key("base", entry.item)], entry.item).toEqual(link);
        expectedKeys.push(key("base", entry.item));
      }
    }
    expect(Object.keys(links).sort()).toEqual([...new Set(expectedKeys)].sort());
    const one = igcse.lessons.find((entry) => entry.item === "1.1")!;
    expect(links["current_2025:C1.1"]).toEqual({ href: lessonPath(igcse, one), label: one.title });
    expect(links["current_2025:E1.1"]).toEqual(links["current_2025:C1.1"]);
    const topicLinks = notesTopicLinksForBank("igcse")!;
    const withLessons = igcse.topics.filter((entry) => igcse.lessons.some((l) => l.topic === entry.n));
    expect(Object.keys(topicLinks)).toEqual(withLessons.map((entry) => entry.name));
    expect(topicLinks.Number).toEqual({ href: "/revision-notes/igcse-maths-0580/number", label: "Number notes" });
    const notes = syllabusNotesForBank("igcse");
    expect(notes).toHaveLength(igcse.lessons.length);
    expect(notes.map((note) => note.href).sort()).toEqual(igcse.lessons.map((entry) => lessonPath(igcse, entry)).sort());
    expect(notes.find((note) => note.href === lessonPath(igcse, one))).toEqual({ name: "1.1 Types of number", topic: "Number", href: lessonPath(igcse, one), label: one.title });
    // AA banks are untouched by the 0580 course.
    expect(notesLinksForBank("ib-hl")?.[lesson.item]?.href).toBe(lessonPath(course, lesson));
  });
  it("fill in for the real, published course without a preview flag", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    expect(course.published).toBe(true);
    expect(notesNavVisible()).toBe(true);
    expect(notesLinksForBank("ib-hl")?.[group.studentFacingName]?.href).toBe(lessonPath(course, lesson));
    // 0580 is published too: its bank links go to 0580 lessons only.
    const igcseLinks = Object.values(notesLinksForBank("igcse") ?? {});
    expect(igcseLinks.length).toBeGreaterThan(0);
    expect(igcseLinks.every((link) => link.href.startsWith("/revision-notes/igcse-maths-0580/"))).toBe(true);
  });
});

describe("IB Chemistry links by bank subtopic", () => {
  const chem = COURSES.find((entry) => entry.slug === "ib-chemistry")!;
  let restoreLessons: (() => void) | undefined;
  afterEach(() => {
    restoreLessons?.();
    restoreLessons = undefined;
  });
  /** Stand-in lessons for these items (the real ones are written later). */
  const write = (...items: string[]) => {
    restoreLessons?.();
    restoreLessons = setCourseLessonsForTests("ib-chemistry", lessonFixture, items);
    return Object.fromEntries(chem.lessons.map((entry) => [entry.item, lessonPath(chem, entry)]));
  };

  it("are empty while the course is hidden, written lessons or not", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    restoreChem = setCoursePublishedForTests(false, "ib-chemistry");
    expect(chem.published).toBe(false);
    write("1.1", "1.3", "1.5");
    for (const bank of ["ib-chemistry-sl", "ib-chemistry-hl"]) {
      expect(notesLinksForBank(bank)).toBeUndefined();
      expect(notesTopicLinksForBank(bank)).toBeUndefined();
      expect(syllabusNotesForBank(bank)).toEqual([]);
    }
  });

  it("link a question's subtopic to the first written lesson practising it; the SL bank links SL lessons only", () => {
    vi.stubEnv("NOTES_PREVIEW", "1");
    // 1.3, 1.4 (SL) and 1.5 (AHL) share "Electron configurations and emission spectra"; 1.1 alone practises its label;
    // 4.6 and 4.7 (both AHL) share "Entropy, Gibbs energy and spontaneity".
    const href = write("1.1", "1.4", "1.5", "4.7");
    const hl = notesLinksForBank("ib-chemistry-hl")!;
    expect(hl["Electron configurations and emission spectra"]).toEqual({ href: href["1.4"], label: "Electron configurations and emission spectra" });
    expect(hl["Particles, states, mixtures and separation"]).toEqual({ href: href["1.1"], label: "The particulate nature of matter" });
    expect(hl["Entropy, Gibbs energy and spontaneity"]).toEqual({ href: href["4.7"], label: "Entropy, Gibbs energy and spontaneity" });
    expect(Object.keys(hl).sort()).toEqual(["Electron configurations and emission spectra", "Entropy, Gibbs energy and spontaneity", "Particles, states, mixtures and separation"]);
    const sl = notesLinksForBank("ib-chemistry-sl")!;
    expect(sl["Electron configurations and emission spectra"].href).toBe(href["1.4"]);
    expect(sl["Entropy, Gibbs energy and spontaneity"]).toBeUndefined();
    // Only 1.5 written: HL links to it, SL has nothing for that label.
    const only = write("1.5");
    expect(notesLinksForBank("ib-chemistry-hl")?.["Electron configurations and emission spectra"]?.href).toBe(only["1.5"]);
    expect(notesLinksForBank("ib-chemistry-sl")).toBeUndefined();
    // Chemistry links stay on the Chemistry banks.
    write("1.1");
    expect(Object.values(notesLinksForBank("ib-hl") ?? {}).some((link) => link.href.includes("ib-chemistry"))).toBe(false);
  });

  it("paper reports and the syllabus page use the same lessons, by bank topic and subtopic", () => {
    vi.stubEnv("NOTES_PREVIEW", "1");
    const href = write("1.1", "1.3", "1.6", "4.6");
    const topics = notesTopicLinksForBank("ib-chemistry-hl")!;
    expect(topics["Matter, amounts and stoichiometry"].href).toBe(href["1.1"]);
    expect(topics["Atomic structure and periodicity"].href).toBe(href["1.3"]);
    expect(topics["Energetics, thermodynamics and fuels"].href).toBe(href["4.6"]);
    expect(notesTopicLinksForBank("ib-chemistry-sl")?.["Energetics, thermodynamics and fuels"]).toBeUndefined();
    expect(syllabusNotesForBank("ib-chemistry-hl")).toEqual([
      { name: "Particles, states, mixtures and separation", topic: "Matter, amounts and stoichiometry", href: href["1.1"], label: "The particulate nature of matter" },
      { name: "Electron configurations and emission spectra", topic: "Atomic structure and periodicity", href: href["1.3"], label: "Emission spectra and energy levels" },
      { name: "The mole and reacting quantities", topic: "Matter, amounts and stoichiometry", href: href["1.6"], label: "The mole and molar mass" },
      { name: "Entropy, Gibbs energy and spontaneity", topic: "Energetics, thermodynamics and fuels", href: href["4.6"], label: "Entropy" },
    ]);
    expect(syllabusNotesForBank("ib-chemistry-sl").map((note) => note.name)).not.toContain("Entropy, Gibbs energy and spontaneity");
  });
});

describe("IB Physics links by bank subtopic", () => {
  const phys = COURSES.find((entry) => entry.slug === "ib-physics")!;
  /** The bank topic each label's questions sit under, from the generated practice file. */
  const parents = subtopicPracticeFile(phys).parents;
  let restoreLessons: (() => void) | undefined;
  afterEach(() => {
    restoreLessons?.();
    restoreLessons = undefined;
  });
  /** Stand-in lessons for these items (the real ones are written later). */
  const write = (...items: string[]) => {
    restoreLessons?.();
    restoreLessons = setCourseLessonsForTests("ib-physics", lessonFixture, items);
    return Object.fromEntries(phys.lessons.map((entry) => [entry.item, lessonPath(phys, entry)]));
  };

  it("are empty while the course is hidden, written lessons or not", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    restorePhysics = setCoursePublishedForTests(false, "ib-physics");
    expect(phys.published).toBe(false);
    write("1.1", "1.12", "4.1");
    for (const bank of ["ib-physics-sl", "ib-physics-hl"]) {
      expect(notesLinksForBank(bank)).toBeUndefined();
      expect(notesTopicLinksForBank(bank)).toBeUndefined();
      expect(syllabusNotesForBank(bank)).toEqual([]);
    }
  });

  it("link a question's subtopic to the first written lesson practising it; the SL bank links SL lessons only", () => {
    vi.stubEnv("NOTES_PREVIEW", "1");
    // 1.1-1.3 (SL) share "Kinematics and motion"; 1.8 and 4.1 (SL) and 4.2, 4.3 (AHL) share "Circular motion and
    // gravitation"; 1.12-1.14 (AHL) share "Rigid body and rotational mechanics"; 3.3 alone practises its label.
    const href = write("1.2", "1.12", "3.3", "4.1");
    const hl = notesLinksForBank("ib-physics-hl")!;
    expect(hl["Kinematics and motion"]).toEqual({ href: href["1.2"], label: "Kinematics and motion" });
    expect(hl["Circular motion and gravitation"]).toEqual({ href: href["4.1"], label: "Circular motion and gravitation" });
    expect(hl["Rigid body and rotational mechanics"]).toEqual({ href: href["1.12"], label: "Rigid body and rotational mechanics" });
    expect(hl["Wave model and characteristics"]).toEqual({ href: href["3.3"], label: "Travelling waves" });
    expect(Object.keys(hl).sort()).toEqual(["Circular motion and gravitation", "Kinematics and motion", "Rigid body and rotational mechanics", "Wave model and characteristics"]);
    const sl = notesLinksForBank("ib-physics-sl")!;
    expect(sl["Kinematics and motion"].href).toBe(href["1.2"]);
    expect(sl["Rigid body and rotational mechanics"]).toBeUndefined();
    // Only 1.12 written: HL links to it, SL has nothing.
    const only = write("1.12");
    expect(notesLinksForBank("ib-physics-hl")?.["Rigid body and rotational mechanics"]?.href).toBe(only["1.12"]);
    expect(notesLinksForBank("ib-physics-sl")).toBeUndefined();
    // Physics links stay on the Physics banks.
    write("1.1");
    for (const bank of ["ib-hl", "ib-chemistry-hl", "ib-chemistry-sl"])
      expect(Object.values(notesLinksForBank(bank) ?? {}).some((link) => link.href.includes("ib-physics")), bank).toBe(false);
  });

  it("paper reports and the syllabus page use the same lessons, by bank topic and subtopic", () => {
    vi.stubEnv("NOTES_PREVIEW", "1");
    const href = write("1.1", "2.1", "3.3", "4.9");
    const labels = { "1.1": "Kinematics and motion", "2.1": "Thermal concepts and energy transfer", "3.3": "Wave model and characteristics", "4.9": "Electromagnetic induction and power systems" };
    const topics = notesTopicLinksForBank("ib-physics-hl")!;
    for (const [item, label] of Object.entries(labels)) expect(topics[parents[label]].href, item).toBe(href[item]);
    // 4.9 is AHL: the SL bank never links it.
    expect(Object.values(notesTopicLinksForBank("ib-physics-sl") ?? {}).map((link) => link.href)).not.toContain(href["4.9"]);
    expect(syllabusNotesForBank("ib-physics-hl")).toEqual([
      { name: labels["1.1"], topic: parents[labels["1.1"]], href: href["1.1"], label: "Describing motion" },
      { name: labels["2.1"], topic: parents[labels["2.1"]], href: href["2.1"], label: "Particles, density and temperature" },
      { name: labels["3.3"], topic: parents[labels["3.3"]], href: href["3.3"], label: "Travelling waves" },
      { name: labels["4.9"], topic: parents[labels["4.9"]], href: href["4.9"], label: "Magnetic flux, Faraday's law and Lenz's law" },
    ]);
    expect(syllabusNotesForBank("ib-physics-sl").map((note) => note.name)).not.toContain(labels["4.9"]);
  });
});
