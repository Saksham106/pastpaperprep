import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { COURSES } from "@/lib/course-notes/course";
import { lessonFixture } from "@/lib/course-notes/__fixtures__/lesson";
import { setCourseLessonsForTests, setCoursePublishedForTests } from "@/lib/course-notes/test-visibility";
import { getCatalogBank, getCatalogBanksForDisplay } from "@/lib/catalog";
import { getLandingManifest } from "@/lib/search-landing";
import { BankQuestionExplorer } from "@/components/BankQuestionExplorer";
import { QualificationHub } from "@/components/SearchLanding";
import { PaperWorkspace } from "@/components/past-papers/PaperWorkspace";
import { PastPaperPaperPage } from "@/components/past-papers/PastPaperPaperPage";
import { IGCSE_PAPERS } from "@/components/past-papers/fixtures";
import IbPage from "./ib/page";
import CambridgeIgcsePage from "./cambridge-igcse/page";
import TopicPage from "./banks/[slug]/topics/[topicSlug]/page";
import PaperPage from "./banks/[slug]/papers/[paperSlug]/page";

vi.mock("@/lib/bank-explorer", () => ({ loadBankExplorer: vi.fn(async () => ({ routeMatches: [] })) }));

let saved: string | undefined;
let restorePublished: (() => void) | undefined;
beforeEach(() => { saved = process.env.NOTES_PREVIEW; });
afterEach(() => {
  restorePublished?.();
  restorePublished = undefined;
  if (saved === undefined) delete process.env.NOTES_PREVIEW; else process.env.NOTES_PREVIEW = saved;
});
/** Hidden state: every course unpublished and no preview. */
const hide = () => {
  if (!restorePublished) {
    const restores = [setCoursePublishedForTests(false), setCoursePublishedForTests(false, "igcse-maths-0580"), setCoursePublishedForTests(false, "ib-chemistry"), setCoursePublishedForTests(false, "ib-physics")];
    restorePublished = () => restores.forEach((restore) => restore());
  }
  delete process.env.NOTES_PREVIEW;
};

type El = ReactElement<Record<string, unknown>>;
const find = (node: ReactNode, type: unknown): El[] => {
  if (Array.isArray(node)) return node.flatMap((child) => find(child, type));
  if (!isValidElement(node)) return [];
  const el = node as El;
  return [...(el.type === type ? [el] : []), ...find(el.props.children as ReactNode, type)];
};

describe("course notes wiring (spec section 11), gated by visibility", () => {
  it("/ib hub links the notes only when the course is visible", () => {
    hide();
    expect(find(IbPage(), QualificationHub)[0].props.notesHref).toBeUndefined();
    process.env.NOTES_PREVIEW = "1";
    expect(find(IbPage(), QualificationHub)[0].props.notesHref).toBe("/revision-notes/ib-math-aa");
  });

  it("/ib hub links the Chemistry notes only when that course is visible", () => {
    hide();
    expect(find(IbPage(), QualificationHub)[0].props.chemistryNotesHref).toBeUndefined();
    restorePublished?.();
    restorePublished = undefined;
    expect(find(IbPage(), QualificationHub)[0].props.chemistryNotesHref).toBe("/revision-notes/ib-chemistry");
  });

  it("/ib hub links the Maths AI notes only when that course is visible", () => {
    const restore = setCoursePublishedForTests(false, "ib-math-ai");
    try {
      expect(find(IbPage(), QualificationHub)[0].props.mathsAiNotesHref).toBeUndefined();
    } finally {
      restore();
    }
    expect(find(IbPage(), QualificationHub)[0].props.mathsAiNotesHref).toBe("/revision-notes/ib-math-ai");
  });

  it("/ib hub links the Physics notes only when that course is visible", () => {
    hide();
    expect(find(IbPage(), QualificationHub)[0].props.physicsNotesHref).toBeUndefined();
    restorePublished?.();
    restorePublished = undefined;
    expect(find(IbPage(), QualificationHub)[0].props.physicsNotesHref).toBe("/revision-notes/ib-physics");
  });

  it("/ib hub links the Biology notes only when that course is visible", () => {
    delete process.env.NOTES_PREVIEW;
    const restore = setCoursePublishedForTests(false, "ib-biology");
    try {
      expect(find(IbPage(), QualificationHub)[0].props.biologyNotesHref).toBeUndefined();
    } finally {
      restore();
    }
    expect(find(IbPage(), QualificationHub)[0].props.biologyNotesHref).toBe("/revision-notes/ib-biology");
  });

  it("/ib hub links the Computer Science notes only when that course is visible", () => {
    delete process.env.NOTES_PREVIEW;
    const restore = setCoursePublishedForTests(false, "ib-computer-science");
    try {
      expect(find(IbPage(), QualificationHub)[0].props.computerScienceNotesHref).toBeUndefined();
    } finally {
      restore();
    }
    expect(find(IbPage(), QualificationHub)[0].props.computerScienceNotesHref).toBe("/revision-notes/ib-computer-science");
  });

  it("/ib hub links the Business Management notes only when that course is visible", () => {
    delete process.env.NOTES_PREVIEW;
    const restore = setCoursePublishedForTests(false, "ib-business-management");
    try {
      expect(find(IbPage(), QualificationHub)[0].props.businessManagementNotesHref).toBeUndefined();
    } finally {
      restore();
    }
    expect(find(IbPage(), QualificationHub)[0].props.businessManagementNotesHref).toBe("/revision-notes/ib-business-management");
  });

  it("/ib hub links the Psychology notes only when that course is visible", () => {
    delete process.env.NOTES_PREVIEW;
    const restore = setCoursePublishedForTests(false, "ib-psychology");
    try {
      expect(find(IbPage(), QualificationHub)[0].props.psychologyNotesHref).toBeUndefined();
    } finally {
      restore();
    }
    expect(find(IbPage(), QualificationHub)[0].props.psychologyNotesHref).toBe("/revision-notes/ib-psychology");
  });

  it("/ib hub links the ESS notes only when that course is visible", () => {
    delete process.env.NOTES_PREVIEW;
    const restore = setCoursePublishedForTests(false, "ib-ess");
    try {
      expect(find(IbPage(), QualificationHub)[0].props.essNotesHref).toBeUndefined();
    } finally {
      restore();
    }
    expect(find(IbPage(), QualificationHub)[0].props.essNotesHref).toBe("/revision-notes/ib-ess");
  });

  it("/ib hub links the History notes only when that course is visible", () => {
    delete process.env.NOTES_PREVIEW;
    const restore = setCoursePublishedForTests(false, "ib-history");
    try {
      expect(find(IbPage(), QualificationHub)[0].props.historyNotesHref).toBeUndefined();
    } finally {
      restore();
    }
    expect(find(IbPage(), QualificationHub)[0].props.historyNotesHref).toBe("/revision-notes/ib-history");
  });

  it("/cambridge-igcse hub links the Physics 0625 notes only when that course is visible", () => {
    const restore = setCoursePublishedForTests(false, "igcse-physics-0625");
    try {
      expect(find(CambridgeIgcsePage(), QualificationHub)[0].props.physicsNotesHref).toBeUndefined();
    } finally {
      restore();
    }
    expect(find(CambridgeIgcsePage(), QualificationHub)[0].props.physicsNotesHref).toBe("/revision-notes/igcse-physics-0625");
  });

  it("/cambridge-igcse hub links the Chemistry 0620 notes only when that course is visible", () => {
    const restore = setCoursePublishedForTests(false, "igcse-chemistry-0620");
    try {
      expect(find(CambridgeIgcsePage(), QualificationHub)[0].props.igcseChemistryNotesHref).toBeUndefined();
    } finally {
      restore();
    }
    expect(find(CambridgeIgcsePage(), QualificationHub)[0].props.igcseChemistryNotesHref).toBe("/revision-notes/igcse-chemistry-0620");
  });

  it("/cambridge-igcse hub links the Biology 0610 notes only when that course is visible", () => {
    const restore = setCoursePublishedForTests(false, "igcse-biology-0610");
    try {
      expect(find(CambridgeIgcsePage(), QualificationHub)[0].props.igcseBiologyNotesHref).toBeUndefined();
    } finally {
      restore();
    }
    expect(find(CambridgeIgcsePage(), QualificationHub)[0].props.igcseBiologyNotesHref).toBe("/revision-notes/igcse-biology-0610");
  });

  it("/cambridge-igcse hub links the Economics 0455 notes only when that course is visible", () => {
    const restore = setCoursePublishedForTests(false, "igcse-economics-0455");
    try {
      expect(find(CambridgeIgcsePage(), QualificationHub)[0].props.igcseEconomicsNotesHref).toBeUndefined();
    } finally {
      restore();
    }
    expect(find(CambridgeIgcsePage(), QualificationHub)[0].props.igcseEconomicsNotesHref).toBe("/revision-notes/igcse-economics-0455");
  });

  it("/cambridge-igcse hub links the Computer Science 0478 notes only when that course is visible", () => {
    const restore = setCoursePublishedForTests(false, "igcse-computer-science-0478");
    try {
      expect(find(CambridgeIgcsePage(), QualificationHub)[0].props.igcseComputerScienceNotesHref).toBeUndefined();
    } finally {
      restore();
    }
    expect(find(CambridgeIgcsePage(), QualificationHub)[0].props.igcseComputerScienceNotesHref).toBe("/revision-notes/igcse-computer-science-0478");
  });

  it("/cambridge-igcse hub links the Co-ordinated Sciences 0654 notes only when that course is visible", () => {
    const restore = setCoursePublishedForTests(false, "igcse-coordinated-sciences-0654");
    try {
      expect(find(CambridgeIgcsePage(), QualificationHub)[0].props.igcseCoordinatedSciencesNotesHref).toBeUndefined();
    } finally {
      restore();
    }
    expect(find(CambridgeIgcsePage(), QualificationHub)[0].props.igcseCoordinatedSciencesNotesHref).toBe("/revision-notes/igcse-coordinated-sciences-0654");
  });

  it("/cambridge-igcse hub links the Additional Maths 0606 notes only when that course is visible", () => {
    const restore = setCoursePublishedForTests(false, "igcse-additional-maths-0606");
    try {
      expect(find(CambridgeIgcsePage(), QualificationHub)[0].props.igcseAdditionalMathsNotesHref).toBeUndefined();
    } finally {
      restore();
    }
    expect(find(CambridgeIgcsePage(), QualificationHub)[0].props.igcseAdditionalMathsNotesHref).toBe("/revision-notes/igcse-additional-maths-0606");
  });

  it("/cambridge-igcse hub links the 0580 notes only when that course is visible", () => {
    hide();
    expect(find(CambridgeIgcsePage(), QualificationHub)[0].props.notesHref).toBeUndefined();
    restorePublished?.();
    restorePublished = undefined;
    expect(find(CambridgeIgcsePage(), QualificationHub)[0].props.notesHref).toBe("/revision-notes/igcse-maths-0580");
  });

  it("bank topic pages pass notes links to the explorer only when visible, and never for banks without notes", async () => {
    const manifest = await getLandingManifest("ib-hl");
    const params = (slug: string, topicSlug: string) => ({ params: Promise.resolve({ slug, topicSlug }) });
    hide();
    expect(find(await TopicPage(params("ib-hl", manifest.topics[0].slug)), BankQuestionExplorer)[0].props.notesLinks).toBeUndefined();
    process.env.NOTES_PREVIEW = "1";
    const links = find(await TopicPage(params("ib-hl", manifest.topics[0].slug)), BankQuestionExplorer)[0].props.notesLinks as Record<string, { href: string }>;
    expect(Object.values(links).every((link) => link.href.startsWith("/revision-notes/ib-math-aa/"))).toBe(true);
    const courseBanks = new Set(COURSES.flatMap((course) => Object.values(course.banks)));
    for (const bank of getCatalogBanksForDisplay().filter((entry) => !courseBanks.has(entry.slug)).slice(0, 3)) {
      const other = await getLandingManifest(bank.slug);
      if (!other.topics.length) continue;
      expect(find(await TopicPage(params(bank.slug, other.topics[0].slug)), BankQuestionExplorer)[0].props.notesLinks, bank.slug).toBeUndefined();
    }
  });

  it("bank paper pages pass notes links to the explorer only when visible", async () => {
    const manifest = await getLandingManifest("ib-hl");
    const params = { params: Promise.resolve({ slug: "ib-hl", paperSlug: manifest.papers[0].slug }) };
    hide();
    expect(find(await PaperPage(params), BankQuestionExplorer)[0].props.notesLinks).toBeUndefined();
    process.env.NOTES_PREVIEW = "1";
    expect(find(await PaperPage(params), BankQuestionExplorer)[0].props.notesLinks).toBeDefined();
  });

  it("whole-paper pages give the marking workspace topic notes links only when visible", () => {
    const summary = IGCSE_PAPERS[0];
    const detail = { summary: { ...summary, maxMarks: 6 }, version: "v1", documents: { question: { sha256: "a".repeat(64), bytes: 9, pages: 2 }, markscheme: { sha256: "b".repeat(64), bytes: 9, pages: 1 } }, questions: [{ id: "q1", number: 1, maxMarks: 2, topics: ["Calculus"] }], sources: { question: "/q", markscheme: "/m" } };
    const view = (slug: string) => ({ kind: "paper" as const, bank: getCatalogBank(slug)!, detail, all: IGCSE_PAPERS, practice: true });
    hide();
    expect(find(PastPaperPaperPage({ view: view("ib-hl") }), PaperWorkspace)[0].props.notesLinks).toBeUndefined();
    process.env.NOTES_PREVIEW = "1";
    expect(find(PastPaperPaperPage({ view: view("ib-hl") }), PaperWorkspace)[0].props.notesLinks).toHaveProperty("Calculus");
    expect(find(PastPaperPaperPage({ view: view("igcse") }), PaperWorkspace)[0].props.notesLinks).toHaveProperty("Number.href", "/revision-notes/igcse-maths-0580/number");
    expect(find(PastPaperPaperPage({ view: view("igcse-additional") }), PaperWorkspace)[0].props.notesLinks).toHaveProperty("Calculus.href", "/revision-notes/igcse-additional-maths-0606/calculus");
    // A bank with no notes course (A Level) gets none, even under the preview flag.
    expect(find(PastPaperPaperPage({ view: view("a-level-maths-9709") }), PaperWorkspace)[0].props.notesLinks).toBeUndefined();
  });

  it("the 0580 bank links its questions to 0580 lessons by official code, gated by the 0580 course alone", async () => {
    const manifest = await getLandingManifest("igcse");
    const params = { params: Promise.resolve({ slug: "igcse", topicSlug: manifest.topics[0].slug }) };
    const links = async () => find(await TopicPage(params), BankQuestionExplorer)[0].props.notesLinks as Record<string, { href: string }> | undefined;
    hide();
    expect(await links()).toBeUndefined();
    const restore = setCoursePublishedForTests(true, "igcse-maths-0580");
    try {
      const shown = await links();
      expect(shown?.["current_2025:C1.1"]?.href).toMatch(/^\/revision-notes\/igcse-maths-0580\/number\/1-1-/);
      expect(shown?.["current_2025:E1.1"]).toEqual(shown?.["current_2025:C1.1"]);
      expect(Object.values(shown ?? {}).every((link) => link.href.startsWith("/revision-notes/igcse-maths-0580/"))).toBe(true);
      // AA stays hidden: its banks get nothing.
      const aa = await getLandingManifest("ib-hl");
      expect(find(await TopicPage({ params: Promise.resolve({ slug: "ib-hl", topicSlug: aa.topics[0].slug }) }), BankQuestionExplorer)[0].props.notesLinks).toBeUndefined();
    } finally {
      restore();
    }
  });

  it("the Chemistry banks link questions to Chemistry lessons by subtopic, only while that course is visible", async () => {
    const manifest = await getLandingManifest("ib-chemistry-hl");
    const params = { params: Promise.resolve({ slug: "ib-chemistry-hl", topicSlug: manifest.topics[0].slug }) };
    const links = async () => find(await TopicPage(params), BankQuestionExplorer)[0].props.notesLinks as Record<string, { href: string; label: string }> | undefined;
    const restoreLessons = setCourseLessonsForTests("ib-chemistry", lessonFixture, ["1.6", "5.1"]);
    try {
      hide();
      expect(await links()).toBeUndefined();
      process.env.NOTES_PREVIEW = "1";
      const shown = await links();
      expect(shown?.["The mole and reacting quantities"]?.href).toMatch(/^\/revision-notes\/ib-chemistry\/structure-1\/1-6-/);
      expect(shown?.["The mole and reacting quantities"]?.label).toBe("The mole and reacting quantities");
      expect(Object.values(shown ?? {}).every((link) => link.href.startsWith("/revision-notes/ib-chemistry/"))).toBe(true);
    } finally {
      restoreLessons();
    }
  });

  it("the Physics banks link questions to Physics lessons by subtopic, only while that course is visible", async () => {
    const manifest = await getLandingManifest("ib-physics-hl");
    const params = { params: Promise.resolve({ slug: "ib-physics-hl", topicSlug: manifest.topics[0].slug }) };
    const links = async () => find(await TopicPage(params), BankQuestionExplorer)[0].props.notesLinks as Record<string, { href: string; label: string }> | undefined;
    const restoreLessons = setCourseLessonsForTests("ib-physics", lessonFixture, ["1.8", "4.1"]);
    try {
      hide();
      expect(await links()).toBeUndefined();
      process.env.NOTES_PREVIEW = "1";
      const shown = await links();
      expect(shown?.["Circular motion and gravitation"]?.href).toMatch(/^\/revision-notes\/ib-physics\/space-time-and-motion\/1-8-/);
      expect(shown?.["Circular motion and gravitation"]?.label).toBe("Circular motion and gravitation");
      expect(Object.values(shown ?? {}).every((link) => link.href.startsWith("/revision-notes/ib-physics/"))).toBe(true);
    } finally {
      restoreLessons();
    }
  });
});
