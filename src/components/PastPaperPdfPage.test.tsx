import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PastPaperPdfPage } from "./PastPaperPdfPage";

type Drawing = { page: number; width: number; canvas: HTMLCanvasElement; finish: () => void; fail: () => void; cancel: ReturnType<typeof vi.fn> };
let drawings: Drawing[];
let canvases: number;
/** `finish` left to the test, so a drawing can be caught halfway. */
const fakePdf = () => ({
  numPages: 9,
  getPage: async (page: number) => ({
    getViewport: ({ scale }: { scale: number }) => ({ width: 500 * scale, height: 700 * scale }),
    render: ({ canvas, viewport }: { canvas: HTMLCanvasElement; viewport: { width: number } }) => {
      const { promise, resolve, reject } = Promise.withResolvers<void>();
      drawings.push({ page, width: viewport.width, canvas, finish: resolve, fail: () => reject(new Error("render failed")), cancel: vi.fn(() => reject(new Error("cancelled"))) });
      return { promise, cancel: drawings.at(-1)!.cancel };
    },
  }),
}) as unknown as PDFDocumentProxy;
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const settle = (drawing: Drawing, how: "finish" | "fail" = "finish") => act(async () => { drawing[how](); await vi.advanceTimersByTimeAsync(0); });
const shown = () => screen.queryByRole("img") as HTMLCanvasElement | null;

beforeEach(() => {
  vi.useFakeTimers();
  drawings = [];
  canvases = 0;
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as CanvasRenderingContext2D);
  const createElement = document.createElement.bind(document);
  vi.spyOn(document, "createElement").mockImplementation((tag: string, options?: ElementCreationOptions) => { if (tag === "canvas") canvases += 1; return createElement(tag, options); });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

/** A page drawn at 800 px, with `show` to change its props the way the reader does. */
async function openPage() {
  const pdf = fakePdf();
  const page = (props: { width: number; number?: number; pdf?: PDFDocumentProxy }) => <PastPaperPdfPage pdf={pdf} number={1} title="Question paper" {...props} />;
  const view = render(page({ width: 800 }));
  await pass(0);
  expect(drawings).toHaveLength(1);
  await settle(drawings[0]);
  expect(shown()).toBe(drawings[0].canvas);
  await pass(1000);
  return { show: (props: Parameters<typeof page>[0]) => view.rerender(page(props)), unmount: view.unmount };
}

describe("PastPaperPdfPage zoom", () => {
  it("draws once, at the final width, after a burst of zoom steps and keeps the old drawing on screen meanwhile", async () => {
    const { show } = await openPage();
    for (let step = 1; step <= 40; step += 1) {
      show({ width: 800 + step * 10 });
      await pass(16);
      expect(shown()).toBe(drawings[0].canvas);
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    }
    expect(canvases).toBe(1);
    await pass(200);
    expect(canvases).toBe(2);
    expect(drawings.map(drawing => drawing.width)).toEqual([800, 1200]);
    expect(shown()).toBe(drawings[0].canvas);
    await settle(drawings[1]);
    expect(shown()).toBe(drawings[1].canvas);
  });
  it("starts a lone zoom step, and each of several unhurried ones, within 40 ms", async () => {
    const { show } = await openPage();
    for (const width of [1000, 1250, 1000, 800]) {
      const before = drawings.length;
      show({ width });
      await pass(40);
      expect(drawings).toHaveLength(before + 1);
      expect(drawings.at(-1)!.width).toBe(width);
      await settle(drawings.at(-1)!);
      await pass(160);
    }
  });
  it("sharpens the page along a long zoom in, without queueing a drawing for every step", async () => {
    const { show } = await openPage();
    let started = 1;
    for (let width = 800; width <= 2400; width += 10) {
      show({ width });
      await pass(4);
      // These drawings fit between two steps; the others below never do.
      if (drawings.length > started) { started = drawings.length; await settle(drawings.at(-1)!); expect(shown()).toBe(drawings.at(-1)!.canvas); }
      await pass(12);
    }
    expect(drawings.map(drawing => drawing.width)).toEqual([800, 1210, 1820]);
    await pass(200);
    expect(drawings.at(-1)!.width).toBe(2400);
  });
  it("tries at most once per 120 ms when a slow page can never finish between two steps", async () => {
    const { show } = await openPage();
    for (let width = 1300; width <= 2300; width += 10) { show({ width }); await pass(16); expect(shown()).toBe(drawings[0].canvas); }
    // 101 steps in 1.6 s.
    expect(drawings.length).toBeLessThanOrEqual(15);
    await pass(200);
    await settle(drawings.at(-1)!);
    expect(shown()!).toBe(drawings.at(-1)!.canvas);
    expect(drawings.at(-1)!.width).toBe(2300);
  });
  it("draws a double-click zoom at once", async () => {
    const { show } = await openPage();
    show({ width: 1600 });
    await pass(0);
    expect(drawings.map(drawing => drawing.width)).toEqual([800, 1600]);
  });
  it("cancels a drawing that a new step overtakes, and never shows it", async () => {
    const { show } = await openPage();
    show({ width: 1000 });
    await pass(40);
    show({ width: 1250 });
    expect(drawings[1].cancel).toHaveBeenCalled();
    await settle(drawings[1]);
    expect(shown()).toBe(drawings[0].canvas);
    await pass(120);
    await settle(drawings[2]);
    expect(shown()).toBe(drawings[2].canvas);
    expect(drawings[2].width).toBe(1250);
  });
  it("draws a page change or a new document at once, even in the middle of a zoom", async () => {
    const { show } = await openPage();
    show({ width: 1000 });
    await pass(16);
    show({ width: 1000, number: 2 });
    await pass(0);
    expect(drawings.map(({ page, width }) => [page, width])).toEqual([[1, 800], [2, 1000]]);
    expect(screen.getByRole("status")).toHaveTextContent("Rendering page 2");
    await settle(drawings[1]);
    show({ width: 1010, number: 2 });
    await pass(16);
    show({ width: 1010, number: 2, pdf: fakePdf() });
    await pass(0);
    expect(drawings).toHaveLength(3);
    await pass(500);
    expect(drawings).toHaveLength(3);
  });
  it("reports a failed zoom drawing, and Retry or another step then draws at once", async () => {
    const { show } = await openPage();
    show({ width: 1000 });
    await pass(40);
    await settle(drawings[1], "fail");
    expect(screen.getByRole("alert")).toHaveTextContent("could not be rendered");
    fireEvent.click(screen.getByRole("button", { name: "Retry page" }));
    await pass(0);
    expect(drawings).toHaveLength(3);
    await settle(drawings[2], "fail");
    show({ width: 1010 });
    await pass(0);
    expect(drawings).toHaveLength(4);
    await settle(drawings[3]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(shown()).toBe(drawings[3].canvas);
  });
  it("draws nothing after closing in the middle of a zoom", async () => {
    const { show, unmount } = await openPage();
    show({ width: 1000 });
    await pass(16);
    unmount();
    await pass(1000);
    expect(canvases).toBe(1);
  });
});
