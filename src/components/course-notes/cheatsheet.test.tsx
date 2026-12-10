import { readFileSync } from "node:fs";
import { resetPersistedStoresForTests } from "./persisted-store";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getCourse, type Course } from "@/lib/course-notes/course";
import { lessonFixture } from "@/lib/course-notes/__fixtures__/lesson";
import type { Block, Lesson } from "@/lib/course-notes/types";

const track = vi.hoisted(() => vi.fn());
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: track }));

import { CheatSheet } from "./CheatSheet";
import { PRINT_CSS } from "./CheatSheetFrame";

const base = getCourse("ib-math-aa") as Course;
const sheetBlocks = (...blocks: Block[]): Lesson["sections"] => [{ id: "s", heading: "S", blocks: [{ type: "text", text: "Not on the sheet." }, ...blocks] }];
const make = (item: string, topic: Lesson["topic"], level: Lesson["level"], title: string, slug: string, sections: Lesson["sections"]): Lesson => ({ ...lessonFixture, item, topic, level, title, slug, sections });

// Synthetic course: lessons in topics 2 and 5 only, and no real sheet-only lines (those would add the other topics).
const course: Course = {
  ...base,
  cheatSheets: {},
  lessons: [
    make("5.3", 5, "SL", "Differentiating powers", "powers", sheetBlocks({ type: "formula", tex: "f'(x)=nx^{n-1}", tag: "booklet", cheatSheet: true }, { type: "formula", tex: "hidden=1", tag: "learn" })),
    make("5.2", 5, "SL", "Increasing and decreasing", "inc-dec", sheetBlocks({ type: "fact", text: "$f'(x)>0$: increasing.", tag: "learn", cheatSheet: true })),
    make("5.16", 5, "AHL", "By parts", "by-parts", sheetBlocks({ type: "formula", tex: "\\int u\\,dv=uv-\\int v\\,du", tag: "booklet", cheatSheet: true })),
    make("5.4", 5, "SL", "No sheet rows", "none", sheetBlocks({ type: "formula", tex: "skip=1", tag: "learn" })),
    make("2.5", 2, "SL", "Quadratics", "quadratics", sheetBlocks({ type: "formula", tex: "\\Delta=b^2-4ac", tag: "learn", cheatSheet: true })),
  ].sort((a, b) => a.topic - b.topic || a.item.localeCompare(b.item, "en", { numeric: true })),
};
const calculus = course.topics.find((topic) => topic.n === 5)!;
const items = () => [...document.querySelectorAll("[data-block]")].map((el) => el.getAttribute("data-block"));

beforeEach(() => {
  window.localStorage.clear();
  resetPersistedStoresForTests();
  track.mockClear();
});
afterEach(cleanup);

describe("CheatSheet", () => {
  it("lists cheat-sheet formula and fact blocks in syllabus order, each heading linking its lesson", () => {
    render(<CheatSheet course={course} topic={calculus} />);
    expect(items().filter((item) => item !== "method" && item !== "booklet")).toEqual(["5.2", "5.3", "5.16"]);
    expect(screen.getByRole("link", { name: /5\.3 Differentiating powers/ }).getAttribute("href")).toMatch(/\/calculus\/5-3-powers$/);
    expect(document.body.textContent).not.toContain("hidden=1");
    expect(document.querySelector('[data-block="5.4"]')).toBeNull();
    expect(document.querySelectorAll(".katex").length).toBeGreaterThanOrEqual(3);
    // Booklet formulas carry a pill; formulas to learn don't need one (everything on the sheet is to learn).
    expect(screen.getAllByText("Booklet").length).toBeGreaterThan(0);
  });

  it("marks AHL blocks with a level label and a data flag; the SL switch hides them by CSS and keeps the HTML complete", async () => {
    render(<CheatSheet course={course} topic={calculus} />);
    const ahl = document.querySelector('[data-block="5.16"]') as HTMLElement;
    expect(ahl.hasAttribute("data-ahl")).toBe(true);
    expect(ahl.querySelector("h3")!.textContent).toMatch(/^5\.16.*HL$/);
    expect(document.querySelector('[data-block="5.3"]')!.hasAttribute("data-ahl")).toBe(false);
    const sheet = document.querySelector("[data-sheet]") as HTMLElement;
    expect(sheet.getAttribute("data-level")).toBe("HL");
    expect(screen.getByText(/IB MATHS AA · HL/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "SL" }));
    expect(sheet.getAttribute("data-level")).toBe("SL");
    expect(sheet.hasAttribute("data-base-view")).toBe(true);
    expect(screen.getByText(/IB MATHS AA · SL/)).toBeTruthy();
    expect(document.querySelector('[data-block="5.16"]')).toBe(ahl);
    const css = readFileSync(join(process.cwd(), "src/components/course-notes/cheatsheet.module.css"), "utf8");
    expect(css).toMatch(/\.sheet\[data-base-view\] \[data-ahl\][^{]*\{\s*display:\s*none/);
  });

  it("adds sheet-only lines as a Which method when block, split by level, from the content index", () => {
    render(<CheatSheet course={{ ...course, cheatSheets: { calculus: { lines: [
      { text: "Use $f'(x)=0$ for a stationary point.", tag: "learn", level: "SL" },
      { text: "Try parts for a product.", tag: "learn", level: "AHL" },
    ] } } }} topic={calculus} />);
    const methods = [...document.querySelectorAll('[data-block="method"]')];
    expect(methods).toHaveLength(2);
    expect(methods[0].hasAttribute("data-ahl")).toBe(false);
    expect(methods[1].hasAttribute("data-ahl")).toBe(true);
    expect(methods[0].textContent).toContain("Which method when");
    expect(items().at(-1)).toBe("method");
  });

  it("builds the course sheet as the union of the topic sheets, with topic headings", () => {
    const topicItems = course.topics.flatMap((topic) => {
      const { unmount } = render(<CheatSheet course={course} topic={topic} />);
      const found = items();
      unmount();
      return found;
    });
    render(<CheatSheet course={course} />);
    expect(items()).toEqual(topicItems);
    expect(document.querySelectorAll("[data-topic]").length).toBe(2);
    expect(screen.getByRole("link", { name: /5 Calculus/ }).getAttribute("href")).toBe("/revision-notes/ib-math-aa/calculus");
  });

  it("hides a topic heading in the SL view when every block under it is AHL", () => {
    const ahlOnly: Course = { ...course, lessons: [...course.lessons.filter((l) => l.topic !== 5), make("5.16", 5, "AHL", "By parts", "by-parts", sheetBlocks({ type: "formula", tex: "x=1", tag: "learn", cheatSheet: true }))] };
    render(<CheatSheet course={ahlOnly} />);
    const heading = (n: number) => document.querySelector(`[data-topic="${n}"] h3`)!;
    expect(heading(5).hasAttribute("data-all-ahl")).toBe(true);
    expect(heading(2).hasAttribute("data-all-ahl")).toBe(false);
    const css = readFileSync(join(process.cwd(), "src/components/course-notes/cheatsheet.module.css"), "utf8");
    expect(css).toMatch(/\.sheet\[data-base-view\] \[data-all-ahl\]/);
  });

  it("shows the header, footer and the print stylesheet hides the site chrome on A4", () => {
    render(<CheatSheet course={course} topic={calculus} />);
    expect(screen.getByText("pastpaperprep.com/revision-notes")).toBeTruthy();
    expect(screen.getByText("Follows the IB Maths AA guide (first assessment 2021). Not affiliated with the IB.")).toBeTruthy();
    expect(document.querySelector("style[data-print-css]")!.textContent).toBe(PRINT_CSS);
    expect(PRINT_CSS).toContain("@media print");
    expect(PRINT_CSS).toContain("size: A4");
    expect(PRINT_CSS).toContain("margin: 12mm");
    expect(PRINT_CSS).toMatch(/\.site-header[^{]*\.site-footer[^{]*\{\s*display: none/);
    expect(document.body.textContent).not.toMatch(/official/i);
  });

  it("opens on the short sheet: learn rows kept, booklet rows folded into one pointer, method blocks full-only, all by CSS", async () => {
    render(<CheatSheet course={{ ...course, cheatSheets: { calculus: { lines: [{ text: "Use $f'(x)=0$ for a stationary point.", tag: "learn", level: "SL" }] } } }} topic={calculus} />);
    const sheet = document.querySelector("[data-sheet]") as HTMLElement;
    expect(sheet.getAttribute("data-mode")).toBe("short");
    // 5.2's learn fact is kept; 5.3's booklet formula is not, and the pointer names its lesson.
    expect(document.querySelector('[data-block="5.2"] [data-row]')!.hasAttribute("data-keep")).toBe(true);
    expect(document.querySelector('[data-block="5.2"] [data-row]')!.hasAttribute("data-keep-base")).toBe(true);
    expect(document.querySelector('[data-block="5.3"] [data-row]')!.hasAttribute("data-keep")).toBe(false);
    expect(document.querySelector('[data-block="5.3"]')!.getAttribute("data-only")).toBe("full");
    const pointers = [...document.querySelectorAll('[data-block="booklet"]')];
    expect(pointers.map((el) => el.getAttribute("data-only"))).toEqual(["short", "short"]);
    expect(pointers[0].textContent).toContain("In the formula booklet");
    expect(pointers[0].textContent).toContain("Differentiating powers");
    expect(pointers[1].hasAttribute("data-ahl")).toBe(true);
    expect(pointers[1].textContent).toContain("By parts");
    expect(document.querySelector('[data-block="method"]')!.getAttribute("data-only")).toBe("full");
    await userEvent.click(screen.getByRole("button", { name: "Full sheet" }));
    expect(sheet.getAttribute("data-mode")).toBe("full");
    const css = readFileSync(join(process.cwd(), "src/components/course-notes/cheatsheet.module.css"), "utf8");
    expect(css).toMatch(/\.sheet\[data-mode="short"\]:not\(\[data-base-view\]\) \[data-row\]:not\(\[data-keep\]\)/);
    expect(css).toMatch(/\.sheet\[data-mode="short"\]\[data-base-view\] \[data-row\]:not\(\[data-keep-base\]\)/);
    expect(css).toMatch(/\.sheet\[data-mode="short"\] \[data-only="full"\]/);
    expect(css).toMatch(/\.sheet\[data-mode="full"\] \[data-only="short"\]/);
  });

  it("Test me blurs answers, reveals on tap or Enter, counts progress, and Got it ticks the panel", async () => {
    const rich: Course = {
      ...course,
      figures: { ...course.figures, "fig-tangent": '<svg viewBox="0 0 10 10"></svg>' },
      lessons: [
        {
          ...make("5.2", 5, "SL", "Increasing and decreasing", "inc-dec", sheetBlocks(
            { type: "fact", text: "Stationary point: the gradient is zero. Maximum: the gradient changes from positive to negative.", tag: "learn", cheatSheet: true },
            { type: "formula", tex: "m=\\frac{\\mathrm{d}y}{\\mathrm{d}x}", tag: "learn", cheatSheet: true },
            { type: "figure", id: "fig-tangent", alt: "A tangent at a stationary point" },
            { type: "check", id: "q1", prompt: "Gradient at a maximum?", hint: "Flat.", options: [{ text: "0", correct: true }, { text: "1", correct: false }], explain: "It is flat there." },
          )),
          mistakes: ["Forgetting to check the second derivative."],
          examTips: ["Show $f'(x)=0$ before solving."],
        },
      ],
    };
    // jsdom has no layout; progress only counts answers on screen, so treat every element as laid out.
    const rects = vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
    render(<CheatSheet course={rich} topic={calculus} />);
    const sheet = document.querySelector("[data-sheet]") as HTMLElement;
    const panel = document.querySelector('[data-block="5.2"]') as HTMLElement;
    // Two "Term:" leads and the right side of the formula are the answers; the figure, watch-out and tip come from the lesson.
    expect(panel.querySelectorAll("[data-reveal]")).toHaveLength(3);
    expect(panel.querySelector('[role="img"]')!.getAttribute("aria-label")).toBe("A tangent at a stationary point");
    expect(panel.textContent).toContain("Forgetting to check the second derivative.");
    expect(panel.querySelector('p[data-only="full"]')!.textContent).toContain("Exam tip");
    expect(panel.querySelector("[data-quick]")!.textContent).toContain("Gradient at a maximum?");
    expect(screen.queryByRole("button", { name: "Hidden answer, press to reveal" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Test me" }));
    expect(sheet.hasAttribute("data-test")).toBe(true);
    expect(track).toHaveBeenCalledWith("notes_cheatsheet_test", { topic: "calculus", level: "HL", action: "start" });
    const hidden = screen.getAllByRole("button", { name: "Hidden answer, press to reveal" });
    expect(hidden.length).toBeGreaterThanOrEqual(3);
    // The blur hides the answer from everyone: its text and MathML are out of the accessibility tree until revealed.
    expect(hidden.every((el) => el.querySelector("[data-answer]")!.getAttribute("aria-hidden") === "true")).toBe(true);
    await userEvent.click(hidden[0]);
    expect(hidden[0].hasAttribute("data-shown")).toBe(true);
    expect(hidden[0].getAttribute("role")).toBeNull();
    expect(hidden[0].querySelector("[data-answer]")!.hasAttribute("aria-hidden")).toBe(false);
    // Enter and Space reveal without dropping keyboard focus on the page.
    hidden[1].focus();
    await userEvent.keyboard("{Enter}");
    expect(hidden[1].hasAttribute("data-shown")).toBe(true);
    expect(document.activeElement).toBe(hidden[1]);
    expect(hidden[1].getAttribute("tabindex")).toBe("-1");
    hidden[2].focus();
    await userEvent.keyboard(" ");
    expect(hidden[2].hasAttribute("data-shown")).toBe(true);
    expect(document.activeElement).toBe(hidden[2]);
    expect(screen.getByRole("status").textContent).toMatch(/Recalled 3 of \d+/);
    // Leaving Test me puts the answers back in plain reading order.
    await userEvent.click(screen.getByRole("button", { name: "Read" }));
    expect(document.querySelectorAll('[data-answer][aria-hidden]').length).toBe(0);
    await userEvent.click(screen.getByRole("button", { name: "Test me" }));

    const got = panel.querySelector("[data-got]") as HTMLButtonElement;
    await userEvent.click(got);
    expect(got.getAttribute("aria-pressed")).toBe("true");
    expect(panel.hasAttribute("data-done")).toBe(true);
    expect([...panel.querySelectorAll("[data-reveal]")].every((el) => el.hasAttribute("data-shown"))).toBe(true);
    expect(track).toHaveBeenCalledWith("notes_cheatsheet_test", { topic: "calculus", level: "HL", action: "got_it" });

    // The course-wide sheet stays light: no figures or quick checks.
    cleanup();
    render(<CheatSheet course={rich} />);
    expect(document.querySelector('[data-block="5.2"] [role="img"]')).toBeNull();
    expect(document.querySelector("[data-quick]")).toBeNull();
    expect(document.querySelector('[data-block="5.2"]')!.textContent).toContain("Forgetting to check the second derivative.");
    rects.mockRestore();
  });

  it("prints Test me like Read, and keeps text on the page in the page's own ink", () => {
    const css = readFileSync(join(process.cwd(), "src/components/course-notes/cheatsheet.module.css"), "utf8");
    const print = css.slice(css.indexOf("@media print"));
    // On screen `.sheet[data-test] .quick` shows the quiz; the print rule must be at least as specific to win.
    expect(print).toMatch(/\.sheet\[data-test\] \.quick, \.sheet\[data-test\] \.got \{ display: none; \}/);
    expect(print).toMatch(/\.fx\[data-table\] :global\(\.katex\) \{ font-size:/);
    // Topic headings and the footer sit on the page (dark in dark mode), not on the paper panels.
    expect(css).toMatch(/\.page \{[^}]*--page-ink: var\(--ink\)/);
    expect(css).toMatch(/\.topicH \{[^}]*color: var\(--page-ink/);
    expect(print).toMatch(/\.topicH \{ color: #191917; \}/);
  });

  it("Save as PDF prints and tracks the topic and level", async () => {
    const print = vi.fn();
    vi.stubGlobal("print", print);
    render(<CheatSheet course={course} topic={calculus} />);
    await userEvent.click(screen.getByRole("button", { name: "SL" }));
    await userEvent.click(screen.getByRole("button", { name: "Save as PDF" }));
    expect(print).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith("notes_cheatsheet_print", { topic: "calculus", level: "SL", mode: "short" });
    cleanup();
    render(<CheatSheet course={course} />);
    await userEvent.click(screen.getByRole("button", { name: "Full sheet" }));
    await userEvent.click(screen.getByRole("button", { name: "Save as PDF" }));
    expect(track).toHaveBeenLastCalledWith("notes_cheatsheet_print", { topic: "course", level: "SL", mode: "full" });
    vi.unstubAllGlobals();
  });
});
