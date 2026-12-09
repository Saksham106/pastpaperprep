import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QuestionExplorer } from "@/components/QuestionExplorer";
import { QuestionImageZoom, ZOOM_MAX_OF_PAGE, fitWidth, stepZoom, zoomLimits } from "@/components/QuestionImageZoom";
import { loadBankAssetManifest } from "@/lib/asset-manifest";
import { loadBankExplorer } from "@/lib/bank-explorer";
import type { BankSlug } from "@/lib/banks";
import { freeAssetIndexPath } from "@/lib/free-asset-index";
import { buildFreeAssetIndex } from "@/lib/free-public-assets";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const DESKTOP = { width: 1440, height: 900 };

describe("zoom sizes", () => {
  it("opens with the whole question on screen, but never smaller than on the page or wider than the screen", () => {
    // A wide one-image question fits the screen's height.
    expect(fitWidth([[1042, 623]], DESKTOP, 789)).toBe(1164);
    // A long three-page question would shrink to fit; it opens at its page size instead.
    expect(fitWidth([[1000, 1400], [1000, 1400], [1000, 1400]], DESKTOP, 789)).toBe(789);
    // On a phone it takes the screen's width.
    expect(fitWidth([[1042, 623]], { width: 390, height: 844 }, 360)).toBe(370);
  });

  it("zooms from page size up to three times it", () => {
    const limits = zoomLimits(1170, 789);
    expect(limits.min).toBeCloseTo(789 / 1170);
    expect(limits.max).toBeCloseTo((789 * ZOOM_MAX_OF_PAGE) / 1170);
    expect(stepZoom(1, 1, limits)).toBe(1.25);
    expect(stepZoom(limits.max, 1, limits)).toBe(limits.max);
    expect(stepZoom(limits.min, -1, limits)).toBe(limits.min);
  });
});

function renderZoom(onClose = vi.fn()) {
  render(<QuestionImageZoom bankSlug={"ib-physics-hl" as BankSlug} questionId="q1" label="Question 1, enlarged" pageWidth={789} onClose={onClose}
    images={[{ src: "https://free.example/q1.png", alt: "Original question 1", size: [1042, 623] }]} />);
  return onClose;
}

describe("the enlarged view", () => {
  it("shows how much bigger it is than on the page, and zooms in and back to fit", () => {
    vi.stubGlobal("innerWidth", 1440);
    vi.stubGlobal("innerHeight", 900);
    renderZoom();
    const percent = () => screen.getByRole("toolbar", { name: "Zoom" }).querySelector("output")!.textContent;
    expect(percent()).toBe("148%");
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(percent()).toBe("184%");
    expect(screen.getByRole("button", { name: "Fit to screen" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByRole("button", { name: "Fit to screen" }));
    expect(percent()).toBe("148%");
  });

  it("closes from the ✕ and from a click on the dimmed area, but not from a click on the question", () => {
    const onClose = renderZoom();
    const scroller = document.querySelector(".question-zoom-scroll")!;
    fireEvent.pointerDown(document.querySelector(".question-zoom-sheet img")!);
    fireEvent.click(document.querySelector(".question-zoom-sheet img")!);
    expect(onClose).not.toHaveBeenCalled();
    // Pressing on the question and letting go over the dimmed area (a pan) doesn't close it either.
    fireEvent.click(scroller);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.pointerDown(scroller);
    fireEvent.click(scroller);
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("opens at the page the student tapped, showing pages still loading as blank boxes", () => {
    const offset = vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
      const sheet = this.parentElement;
      return sheet?.classList.contains("question-zoom-sheet") ? [...sheet.children].indexOf(this) * 700 : 0;
    });
    const scrolled = vi.fn();
    const scroll = vi.spyOn(Element.prototype, "scrollTop", "set").mockImplementation(scrolled);
    try {
      render(<QuestionImageZoom bankSlug="igcse" questionId="q" label="Question 1, enlarged" pageWidth={600} startPage={1} onClose={() => {}}
        images={[1, 2, 3].map((page) => ({ src: "", size: [1000, 1400] as [number, number], alt: `Original question 1 page ${page}` }))} />);
      expect(screen.getAllByRole("img", { name: /page \d, loading/ })).toHaveLength(3);
      expect(scrolled).toHaveBeenCalledWith(700 - 16);
    } finally { offset.mockRestore(); scroll.mockRestore(); }
  });

  it("zooms with the + and - keys", () => {
    vi.stubGlobal("innerWidth", 1440);
    vi.stubGlobal("innerHeight", 900);
    renderZoom();
    const dialog = document.querySelector("dialog.question-zoom")!;
    fireEvent.keyDown(dialog, { key: "+" });
    expect(dialog.querySelector("output")!.textContent).toBe("184%");
    fireEvent.keyDown(dialog, { key: "-" });
    expect(dialog.querySelector("output")!.textContent).toBe("148%");
  });
});

it("opens a question enlarged from its magnifier, and from a click on the question image", async () => {
  const explorer = (await loadBankExplorer("igcse"))!;
  const index = buildFreeAssetIndex("igcse", await loadBankAssetManifest("igcse"), (_id, details) => details);
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => String(input) === freeAssetIndexPath("igcse") ? Response.json(index) : Response.json({})));
  const { container } = render(<QuestionExplorer questions={explorer.initialQuestions} bankSlug="igcse"
    access={{ authenticated: false, bankAccess: false, canExportPdf: false }} initialState={explorer.initialState} />);
  const card = container.querySelector("article.question-card")!;
  await waitFor(() => expect(card.querySelector(".question-images img")).not.toBeNull());

  const first = explorer.initialQuestions[0];
  fireEvent.click(card.querySelector(`button[aria-label="Enlarge question ${first.number}"]`)!);
  expect(card.querySelector("dialog.question-zoom")).not.toBeNull();
  expect(card.querySelectorAll("dialog.question-zoom img")).toHaveLength(first.questionImageCount);
  fireEvent.click(card.querySelector("dialog.question-zoom .question-zoom-close")!);
  await waitFor(() => expect(card.querySelector("dialog.question-zoom")).toBeNull());

  fireEvent.click(card.querySelector(".question-images img")!);
  expect(card.querySelector("dialog.question-zoom")).not.toBeNull();
});


it("stays open while a question's failed images are signed again, and still closes", async () => {
  const explorer = (await loadBankExplorer("igcse"))!;
  const index = buildFreeAssetIndex("igcse", await loadBankAssetManifest("igcse"), (_id, details) => details);
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => String(input) === freeAssetIndexPath("igcse") ? Response.json(index) : Response.json({})));
  const { container } = render(<QuestionExplorer questions={explorer.initialQuestions} bankSlug="igcse"
    access={{ authenticated: false, bankAccess: false, canExportPdf: false }} initialState={explorer.initialState} />);
  const card = container.querySelector("article.question-card")!;
  await waitFor(() => expect(card.querySelector(".question-images img")).not.toBeNull());
  const first = explorer.initialQuestions[0];
  fireEvent.click(card.querySelector(`button[aria-label="Enlarge question ${first.number}"]`)!);
  fireEvent.click(card.querySelector(".question-zoom-bar button[aria-label='Zoom in']")!);
  const zoomed = card.querySelector(".question-zoom-bar output")!.textContent;

  // The page image's link fails: the card drops it to sign it again, and the open zoom keeps its place.
  fireEvent.error(card.querySelector(".question-images img")!);
  await waitFor(() => expect(card.querySelector(".question-images img")).toBeNull());
  expect(card.querySelector("dialog.question-zoom")).not.toBeNull();
  expect(card.querySelector(".question-zoom-bar output")!.textContent).toBe(zoomed);
  expect(card.querySelectorAll("dialog.question-zoom .question-zoom-loading")).toHaveLength(first.questionImageCount);

  fireEvent.click(card.querySelector("dialog.question-zoom .question-zoom-close")!);
  await waitFor(() => expect(card.querySelector("dialog.question-zoom")).toBeNull());
});
