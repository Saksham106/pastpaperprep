import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { getEntitlementBanks } from "@/lib/banks";
import { getCourse } from "@/lib/course-notes/course";
import { notesRows } from "@/lib/notes-home";
import { setCoursePublishedForTests } from "@/lib/course-notes/test-visibility";
import { NotesHome } from "./NotesHome";

const banks = getEntitlementBanks();
afterEach(cleanup);

describe("notes home", () => {
  it("merges HL and SL into one row per course and links only courses with notes", () => {
    const rows = notesRows(banks.filter((bank) => bank.slug === "ib-hl" || bank.slug === "ib-sl" || bank.slug === "ib-chemistry-hl" || bank.slug === "ib-chemistry-sl"));
    expect(rows.map((row) => [row.name, row.level, row.notes?.href ?? null])).toEqual([
      ["IB Math AA", "SL & HL", "/revision-notes/ib-math-aa"],
      ["Chemistry", "SL & HL", "/revision-notes/ib-chemistry"],
    ]);
    expect(rows[0].notes?.label).toBe("83 lessons");
  });

  it("links IGCSE Maths 0580 only once its course is visible", () => {
    const row = () => notesRows(banks.filter((bank) => bank.slug === "igcse"))[0];
    const lessonCount = getCourse("igcse-maths-0580")!.lessons.length;
    expect(lessonCount).toBeGreaterThan(1);
    const restore = setCoursePublishedForTests(false, "igcse-maths-0580");
    try {
      expect(row().notes).toBeUndefined();
    } finally {
      restore();
    }
    // Published: linked without a preview flag.
    expect(row().notes).toEqual({ href: "/revision-notes/igcse-maths-0580", label: `${lessonCount} lessons` });
  });

  it("keeps IB Chemistry 'Coming soon' while its course is unpublished, and links it once visible", () => {
    const row = () => notesRows(banks.filter((bank) => bank.slug === "ib-chemistry-hl" || bank.slug === "ib-chemistry-sl"))[0];
    const restore = setCoursePublishedForTests(false, "ib-chemistry");
    try {
      expect(row().notes).toBeUndefined();
    } finally {
      restore();
    }
    // Published: linked without a preview flag.
    const lessons = getCourse("ib-chemistry")!.lessons.length;
    expect(lessons).toBe(71);
    expect(row().notes).toEqual({ href: "/revision-notes/ib-chemistry", label: "71 lessons" });
  });

  it("keeps IGCSE Physics 0625 'Coming soon' while its course is unpublished, and links it once visible", () => {
    const row = () => notesRows(banks.filter((bank) => bank.slug === "igcse-physics-0625"))[0];
    const restore = setCoursePublishedForTests(false, "igcse-physics-0625");
    try {
      expect(row().notes).toBeUndefined();
    } finally {
      restore();
    }
    expect(row().notes).toEqual({ href: "/revision-notes/igcse-physics-0625", label: "62 lessons" });
  });

  it("keeps IGCSE Biology 0610 'Coming soon' while its course is unpublished, and links it once visible", () => {
    const row = () => notesRows(banks.filter((bank) => bank.slug === "igcse-biology-0610"))[0];
    const restore = setCoursePublishedForTests(false, "igcse-biology-0610");
    try {
      expect(row().notes).toBeUndefined();
    } finally {
      restore();
    }
    expect(row().notes).toEqual({ href: "/revision-notes/igcse-biology-0610", label: "70 lessons" });
  });

  it("keeps IGCSE Economics 0455 'Coming soon' while its course is unpublished, and links it once visible", () => {
    const row = () => notesRows(banks.filter((bank) => bank.slug === "igcse-economics-0455"))[0];
    const restore = setCoursePublishedForTests(false, "igcse-economics-0455");
    try {
      expect(row().notes).toBeUndefined();
    } finally {
      restore();
    }
    expect(row().notes).toEqual({ href: "/revision-notes/igcse-economics-0455", label: "58 lessons" });
  });

  it("keeps IB Maths AI 'Coming soon while its course is unpublished, and links it once visible", () => {
    const row = () => notesRows(banks.filter((bank) => bank.slug === "ib-ai-hl" || bank.slug === "ib-ai-sl"))[0];
    const restore = setCoursePublishedForTests(false, "ib-math-ai");
    try {
      expect(row().notes).toBeUndefined();
    } finally {
      restore();
    }
    expect(getCourse("ib-math-ai")!.lessons).toHaveLength(78);
    expect(row().notes).toEqual({ href: "/revision-notes/ib-math-ai", label: "78 lessons" });
  });

  it("keeps IB History 'Coming soon' while its course is unpublished, and links it once visible", () => {
    const row = () => notesRows(banks.filter((bank) => bank.slug === "ib-history-hl" || bank.slug === "ib-history-sl"))[0];
    const restore = setCoursePublishedForTests(false, "ib-history");
    try {
      expect(row().notes).toBeUndefined();
    } finally {
      restore();
    }
    expect(getCourse("ib-history")!.lessons).toHaveLength(306);
    expect(row().notes).toEqual({ href: "/revision-notes/ib-history", label: "306 lessons" });
  });

  it("keeps IGCSE Computer Science 0478 'Coming soon' while its course is unpublished, and links it once visible", () => {
    const row = () => notesRows(banks.filter((bank) => bank.slug === "igcse-computer-science-0478"))[0];
    const restore = setCoursePublishedForTests(false, "igcse-computer-science-0478");
    try {
      expect(row().notes).toBeUndefined();
    } finally {
      restore();
    }
    expect(row().notes).toEqual({ href: "/revision-notes/igcse-computer-science-0478", label: "64 lessons" });
  });

  it("keeps IGCSE Co-ordinated Sciences 0654 'Coming soon' while its course is unpublished, and links it once visible", () => {
    const row = () => notesRows(banks.filter((bank) => bank.slug === "igcse-coordinated-sciences-0654"))[0];
    const restore = setCoursePublishedForTests(false, "igcse-coordinated-sciences-0654");
    try {
      expect(row().notes).toBeUndefined();
    } finally {
      restore();
    }
    expect(row().notes).toEqual({ href: "/revision-notes/igcse-coordinated-sciences-0654", label: "149 lessons" });
  });

  it("keeps IGCSE Additional Maths 0606 'Coming soon' while its course is unpublished, and links it once visible", () => {
    const row = () => notesRows(banks.filter((bank) => bank.slug === "igcse-additional"))[0];
    const restore = setCoursePublishedForTests(false, "igcse-additional-maths-0606");
    try {
      expect(row().notes).toBeUndefined();
    } finally {
      restore();
    }
    expect(row().notes).toEqual({ href: "/revision-notes/igcse-additional-maths-0606", label: "67 lessons" });
  });

  it("keeps IB Maths AI 'Coming soon' while its course is unpublished, and links it once visible", () => {
    const row = () => notesRows(banks.filter((bank) => bank.slug === "ib-ai-hl" || bank.slug === "ib-ai-sl"))[0];
    const restore = setCoursePublishedForTests(false, "ib-math-ai");
    try {
      expect(row().notes).toBeUndefined();
    } finally {
      restore();
    }
    expect(getCourse("ib-math-ai")!.lessons).toHaveLength(78);
    expect(row().notes).toEqual({ href: "/revision-notes/ib-math-ai", label: "78 lessons" });
  });

  it("keeps IB Physics 'Coming soon' while its course is unpublished, and links it once visible", () => {
    const row = () => notesRows(banks.filter((bank) => bank.slug === "ib-physics-hl" || bank.slug === "ib-physics-sl"))[0];
    const restore = setCoursePublishedForTests(false, "ib-physics");
    try {
      expect(row().notes).toBeUndefined();
    } finally {
      restore();
    }
    // Published: linked without a preview flag.
    expect(getCourse("ib-physics")!.lessons).toHaveLength(68);
    expect(row().notes).toEqual({ href: "/revision-notes/ib-physics", label: "68 lessons" });
  });

  it("links IGCSE Chemistry 0620 to its course only while it is visible (no summary fallback)", () => {
    const row = () => notesRows(banks.filter((bank) => bank.slug === "igcse-chemistry-0620"))[0];
    const restore = setCoursePublishedForTests(false, "igcse-chemistry-0620");
    try {
      expect(row().notes).toBeUndefined();
    } finally {
      restore();
    }
    expect(row().notes).toEqual({ href: "/revision-notes/igcse-chemistry-0620", label: `${getCourse("igcse-chemistry-0620")!.lessons.length} lessons` });
  });

  it("renders a link for courses with notes and an unlinked 'Coming soon' row for the rest", () => {
    // Every IGCSE and IB course has notes, so hide two to test the "Coming soon" rows (ESS has an HL and an SL bank).
    const restoreEconomics = setCoursePublishedForTests(false, "igcse-economics-0455");
    const restore = setCoursePublishedForTests(false, "ib-ess");
    try {
      const { container } = render(<NotesHome banks={banks} />);
      expect(screen.getByRole("heading", { level: 1, name: "Revision notes" })).toBeTruthy();
      const aa = container.querySelector('[data-notes="ib-hl"], [data-notes="ib-sl"]') as HTMLAnchorElement;
      expect(aa.getAttribute("href")).toBe("/revision-notes/ib-math-aa");
      const soon = [...container.querySelectorAll("[data-notes-soon]")];
      expect(soon.map((row) => row.getAttribute("data-notes-soon"))).toEqual(["igcse-economics-0455", "ib-ess-hl"]);
      for (const row of soon) {
        expect(row.tagName).not.toBe("A");
        expect(within(row as HTMLElement).getByText("Coming soon")).toBeTruthy();
      }
    } finally {
      restore();
      restoreEconomics();
    }
  });
});
