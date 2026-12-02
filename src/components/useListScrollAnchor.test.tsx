import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

type Hook = typeof import("./useListScrollAnchor");

/** Cards 1000 px tall from document top 500; scrollY moves them, as a real page would. */
function stubLayout() {
  let scrollY = 0;
  Object.defineProperty(window, "scrollY", { configurable: true, get: () => scrollY });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
  Object.defineProperty(document.documentElement, "scrollHeight", { configurable: true, get: () => 500 + document.querySelectorAll("article[data-question-id]").length * 1000 + 800 });
  const scrollTo = vi.fn((options: ScrollToOptions) => { scrollY = options.top ?? 0; });
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const index = Number(this.dataset.index ?? 0);
    const top = 500 + index * 1000 - scrollY;
    return { top, bottom: top + 1000, height: 1000, left: 0, right: 800, width: 800, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
  });
  return { scrollTo, setScroll: (y: number) => { scrollY = y; } };
}

function navigationType(type: "navigate" | "reload" | "back_forward") {
  vi.spyOn(performance, "getEntriesByType").mockReturnValue([{ type } as PerformanceNavigationTiming]);
}

async function loadHook(): Promise<Hook> {
  vi.resetModules();
  return import("./useListScrollAnchor");
}

function List({ hook, count, ready }: { hook: Hook; count: number; ready: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  hook.useListScrollAnchor(ref, ready);
  return <div ref={ref}>{Array.from({ length: count }, (_, index) => <article key={index} data-question-id={`q${index}`} data-index={index} />)}</div>;
}

beforeEach(() => {
  if (!("scrollRestoration" in window.history)) Object.defineProperty(window.history, "scrollRestoration", { configurable: true, writable: true, value: "auto" });
  window.sessionStorage.clear(); window.history.replaceState({}, "", "/banks/ib-physics-hl?free=1&page=3");
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); window.history.scrollRestoration = "auto"; });

it("remembers the question at the top of the screen and returns to it after a reload, once the list has re-grown", async () => {
  const layout = stubLayout();
  navigationType("navigate");
  let hook = await loadHook();
  const first = render(<List hook={hook} count={72} ready />);
  layout.setScroll(50_300); // card 49 (top 49_500 + 500) sits 200 px above the viewport's top... card 50 is on screen
  await act(async () => { fireEvent.scroll(window); await new Promise((resolve) => requestAnimationFrame(resolve)); });
  const saved = JSON.parse(window.sessionStorage.getItem(`${(await import("./useListScrollAnchor")).LIST_ANCHOR_PREFIX}/banks/ib-physics-hl?free=1&page=3`)!);
  expect(saved).toMatchObject({ id: "q49", offset: 49 * 1000 + 500 - 50_300 });
  first.unmount();

  // Reload: the prerender has 24 cards and the browser's own restore is off.
  layout.setScroll(0);
  navigationType("reload");
  hook = await loadHook();
  const view = render(<List hook={hook} count={24} ready={false} />);
  expect(window.history.scrollRestoration).toBe("manual");
  expect(layout.scrollTo).not.toHaveBeenCalled();
  view.rerender(<List hook={hook} count={72} ready />);
  expect(layout.scrollTo).toHaveBeenCalledWith({ top: 50_300, behavior: "instant" });
});

it("leaves a fresh visit at the top", async () => {
  const layout = stubLayout();
  navigationType("navigate");
  const hook = await loadHook();
  window.sessionStorage.setItem(`${hook.LIST_ANCHOR_PREFIX}/banks/ib-physics-hl?free=1&page=3`, JSON.stringify({ id: "q49", offset: 0, y: 49_500, at: Date.now() }));
  render(<List hook={hook} count={72} ready />);
  expect(layout.scrollTo).not.toHaveBeenCalled();
});

it("never pulls the page away from a student who already started scrolling", async () => {
  const layout = stubLayout();
  navigationType("back_forward");
  const hook = await loadHook();
  window.sessionStorage.setItem(`${hook.LIST_ANCHOR_PREFIX}/banks/ib-physics-hl?free=1&page=3`, JSON.stringify({ id: "q49", offset: 0, y: 49_500, at: Date.now() }));
  const view = render(<List hook={hook} count={24} ready={false} />);
  fireEvent.wheel(window);
  view.rerender(<List hook={hook} count={72} ready />);
  expect(layout.scrollTo).not.toHaveBeenCalled();
});

it("ignores an unreadable or stale saved position", async () => {
  const layout = stubLayout();
  navigationType("reload");
  const hook = await loadHook();
  const key = `${hook.LIST_ANCHOR_PREFIX}/banks/ib-physics-hl?free=1&page=3`;
  window.sessionStorage.setItem(key, "{not json");
  const view = render(<List hook={hook} count={72} ready />);
  expect(layout.scrollTo).not.toHaveBeenCalled();
  view.unmount();
  window.sessionStorage.setItem(key, JSON.stringify({ id: "q49", offset: 0, y: 49_500, at: Date.now() - 7 * 60 * 60 * 1000 }));
  const again = await loadHook();
  navigationType("reload");
  render(<List hook={again} count={72} ready />);
  expect(layout.scrollTo).not.toHaveBeenCalled();
});

it("restores once across the explorer's remount and never saves the half-loaded position over it", async () => {
  const layout = stubLayout();
  navigationType("reload");
  const hook = await loadHook();
  const key = `${hook.LIST_ANCHOR_PREFIX}/banks/ib-physics-hl?free=1&page=3`;
  window.sessionStorage.setItem(key, JSON.stringify({ id: "q49", offset: -200, y: 50_200, at: Date.now() }));
  // The browser already scrolled the short prerendered page; the hook starts the restore from the top.
  layout.setScroll(9_000);
  const first = render(<List hook={hook} count={24} ready={false} />);
  expect(layout.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "instant" });
  await act(async () => { fireEvent.scroll(window); await new Promise((resolve) => requestAnimationFrame(resolve)); });
  expect(JSON.parse(window.sessionStorage.getItem(key)!).id).toBe("q49");
  first.unmount(); // the account resolved: the explorer remounts under a new key
  const second = render(<List hook={hook} count={24} ready={false} />);
  second.rerender(<List hook={hook} count={72} ready />);
  expect(layout.scrollTo).toHaveBeenLastCalledWith({ top: 49 * 1000 + 500 + 200, behavior: "instant" });
  const calls = layout.scrollTo.mock.calls.length;
  second.rerender(<List hook={hook} count={72} ready={false} />);
  second.rerender(<List hook={hook} count={72} ready />);
  expect(layout.scrollTo.mock.calls.length).toBe(calls);
});

it("leaves the browser's own restore on when session storage is blocked", async () => {
  stubLayout();
  navigationType("reload");
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  const hook = await loadHook();
  render(<List hook={hook} count={72} ready />);
  expect(window.history.scrollRestoration).toBe("auto");
});

it("waits for the list the student left (URL filters applied) even when the card is already on the page", async () => {
  const layout = stubLayout();
  navigationType("reload");
  const hook = await loadHook();
  window.sessionStorage.setItem(`${hook.LIST_ANCHOR_PREFIX}/banks/ib-physics-hl?free=1&page=3`, JSON.stringify({ id: "q10", offset: 0, y: 10_500, at: Date.now() }));
  const view = render(<List hook={hook} count={72} ready={false} />);
  expect(layout.scrollTo).not.toHaveBeenCalledWith(expect.objectContaining({ top: 10_500 }));
  view.rerender(<List hook={hook} count={72} ready />);
  expect(layout.scrollTo).toHaveBeenLastCalledWith({ top: 10_500, behavior: "instant" });
});
