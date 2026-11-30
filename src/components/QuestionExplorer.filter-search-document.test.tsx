import { act, fireEvent } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QuestionExplorer } from "@/components/QuestionExplorer";
import { loadBankQuestions } from "@/lib/question-fixtures";
import { prepareQuestionsForDelivery } from "@/lib/question-delivery";

// The app hydrates with React's root on the document, the same node as the filter sheet's native
// Escape listener, so stopping a React event there can't hold that listener. A container below the
// document (as in render()) hides this; these tests hydrate the whole document like production.
const bank = loadBankQuestions("igcse");
const questions = prepareQuestionsForDelivery(
  [bank.find((question) => question.subtopics.includes("1.11 Ratio and proportion"))!, ...bank.slice(0, 4)],
  [{ productId: "bank_igcse", status: "active", startsAt: "2026-01-01T00:00:00Z", expiresAt: null }],
);
// eslint-disable-next-line @next/next/no-head-element -- a whole document, as the app hydrates
const page = <html><head></head><body><QuestionExplorer questions={questions} bankSlug="igcse" access={{ authenticated: true, bankAccess: true, canExportPdf: true }} hydrateFromLocation /></body></html>;

const sheet = () => document.querySelector("[role='dialog'][aria-labelledby='filter-sidebar-title']");
const searchBox = () => document.querySelector<HTMLInputElement>("input[aria-label='Search filters']")!;
const trigger = () => document.querySelector<HTMLButtonElement>(".mobile-filter-button")!;
const escape = (target: Element) => act(() => { fireEvent.keyDown(target, { key: "Escape" }); });

describe("QuestionExplorer filter search, hydrated at the document root", () => {
  let root: Root | undefined;
  const originalHtml = document.documentElement.innerHTML;

  beforeEach(async () => {
    window.localStorage.clear();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ expiresIn: 600, assets: [] }), { status: 200, headers: { "content-type": "application/json" } })));
    window.history.replaceState(null, "", "/banks/igcse");
    document.documentElement.innerHTML = renderToString(page).replace(/^<html[^>]*>|<\/html>$/g, "");
    await act(async () => { root = hydrateRoot(document, page, { onRecoverableError: () => {} }); });
    act(() => trigger().click());
    expect(sheet()).not.toBeNull();
    act(() => { searchBox().focus(); });
    act(() => { fireEvent.change(searchBox(), { target: { value: "ratio" } }); });
  });

  afterEach(() => {
    act(() => root?.unmount());
    root = undefined;
    document.documentElement.innerHTML = originalHtml;
    window.history.replaceState(null, "", "/");
    vi.unstubAllGlobals();
  });

  it("first Escape in the box clears the search and keeps the sheet open; the next closes it and focuses Filters", () => {
    escape(searchBox());
    expect(searchBox().value).toBe("");
    expect(sheet()).not.toBeNull();
    expect(document.activeElement).toBe(searchBox());

    // jsdom doesn't block focus on inert elements, so record whether the toolbar was still inert
    // when focus came back; a real browser leaves focus on the page body in that case.
    const toolbar = document.querySelector<HTMLElement>(".explorer-toolbar")!;
    const focus = trigger().focus.bind(trigger());
    let toolbarInertOnFocus: boolean | undefined;
    trigger().focus = (options?: FocusOptions) => { toolbarInertOnFocus = toolbar.inert; focus(options); };
    escape(searchBox());
    expect(sheet()).toBeNull();
    expect(toolbarInertOnFocus).toBe(false);
    expect(document.activeElement).toBe(trigger());
  });

  it("Escape from a matching result clears the search too, leaving focus in the box", () => {
    const result = document.querySelector<HTMLInputElement>("input[aria-label='Subtopics: Ratio and proportion']")!;
    act(() => result.focus());
    escape(result);
    expect(searchBox().value).toBe("");
    expect(sheet()).not.toBeNull();
    expect(document.activeElement).toBe(searchBox());
  });
});
