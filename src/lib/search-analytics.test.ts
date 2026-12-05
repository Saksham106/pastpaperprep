import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: vi.fn() }));

import { trackProductEvent } from "@/lib/product-analytics";
import { SEARCH_QUERY_MAX, SEARCH_SETTLE_MS, searchQuery, useSettledSearch } from "./search-analytics";

const track = vi.mocked(trackProductEvent);

describe("searchQuery", () => {
  it("trims, collapses spaces, lower-cases and caps the text", () => {
    expect(searchQuery("  Chain \n  RULE ")).toBe("chain rule");
    expect(searchQuery("x".repeat(300))).toHaveLength(SEARCH_QUERY_MAX);
  });
});

describe("useSettledSearch", () => {
  beforeEach(() => { vi.useFakeTimers(); track.mockClear(); });
  afterEach(() => { vi.useRealTimers(); });

  const setup = (text: string, results: number | null) =>
    renderHook(({ text, results }) => useSettledSearch("home", text, results, { mode: "papers" }), { initialProps: { text, results } });

  it("sends one event once typing stops, never per keystroke", () => {
    const hook = setup("ph", 4);
    act(() => { vi.advanceTimersByTime(SEARCH_SETTLE_MS - 100); });
    hook.rerender({ text: "phys", results: 2 });
    act(() => { vi.advanceTimersByTime(SEARCH_SETTLE_MS - 100); });
    hook.rerender({ text: "Physics", results: 0 });
    act(() => { vi.advanceTimersByTime(SEARCH_SETTLE_MS * 3); });
    expect(track.mock.calls).toEqual([["search_settled", { surface: "home", query: "physics", results: 0, found: false, mode: "papers" }]]);
  });

  it("waits for results and does not repeat the same query", () => {
    const hook = setup("moles", null);
    act(() => { vi.advanceTimersByTime(SEARCH_SETTLE_MS * 2); });
    expect(track).not.toHaveBeenCalled();
    hook.rerender({ text: "moles", results: 7 });
    act(() => { vi.advanceTimersByTime(SEARCH_SETTLE_MS); });
    hook.rerender({ text: "Moles ", results: 7 });
    act(() => { vi.advanceTimersByTime(SEARCH_SETTLE_MS * 2); });
    expect(track).toHaveBeenCalledTimes(1);
    expect(track.mock.calls[0][1]).toMatchObject({ query: "moles", results: 7, found: true });
  });

  it("ignores one-letter searches and reports a query again after the box is cleared", () => {
    const hook = setup("m", 3);
    act(() => { vi.advanceTimersByTime(SEARCH_SETTLE_MS * 2); });
    expect(track).not.toHaveBeenCalled();
    hook.rerender({ text: "mo", results: 3 });
    act(() => { vi.advanceTimersByTime(SEARCH_SETTLE_MS); });
    hook.rerender({ text: "", results: 10 });
    hook.rerender({ text: "mo", results: 3 });
    act(() => { vi.advanceTimersByTime(SEARCH_SETTLE_MS); });
    expect(track).toHaveBeenCalledTimes(2);
  });

  it("reports at once when the student acts on the search, and only once", () => {
    const hook = setup("Vectors", 5);
    act(() => { hook.result.current(); });
    expect(track.mock.calls).toEqual([["search_settled", { surface: "home", query: "vectors", results: 5, found: true, mode: "papers" }]]);
    act(() => { vi.advanceTimersByTime(SEARCH_SETTLE_MS * 2); });
    hook.unmount();
    expect(track).toHaveBeenCalledTimes(1);
  });

  it("reports a search still waiting when the box goes away, but nothing still loading", () => {
    const found = setup("ionic bonding", 3);
    found.unmount();
    expect(track.mock.calls).toEqual([["search_settled", { surface: "home", query: "ionic bonding", results: 3, found: true, mode: "papers" }]]);
    const loading = setup("covalent", null);
    loading.unmount();
    expect(track).toHaveBeenCalledTimes(1);
  });
});
