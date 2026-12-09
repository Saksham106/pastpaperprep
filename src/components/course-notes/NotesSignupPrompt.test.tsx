import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const track = vi.hoisted(() => vi.fn());
const getSession = vi.hoisted(() => vi.fn());
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: track }));
vi.mock("@/lib/supabase/browser-lazy", () => ({ loadBrowserSupabase: () => Promise.resolve({ auth: { getSession } }) }));

import { CLICK_KEY, REST_KEY, VISIT_KEY } from "@/lib/course-notes/signup-prompt";
import { NotesSignupPrompt, NotesSignupSlot } from "./NotesSignupPrompt";

const LESSON_A = "/revision-notes/ib-chemistry/structure-1/a";
const LESSON_B = "/revision-notes/ib-chemistry/structure-1/b";
const views = () => track.mock.calls.filter(([name]) => name === "notes_signup_prompt_view");

/** Layout jsdom can't compute: where the notes column ends and where the inline slot sits. */
let layout = { columnRight: 700, slotTop: 2000 };
let intersect: IntersectionObserverCallback | undefined;

function visit(path: string, props: { topicPractice?: boolean } = {}) {
  window.history.pushState({}, "", path);
  return render(
    <>
      <article><p>Notes</p><NotesSignupSlot /><section id="practise">Practise this</section></article>
      <NotesSignupPrompt course="ib-chemistry" lesson="1.1" {...props} />
    </>,
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  track.mockClear();
  getSession.mockReset();
  window.sessionStorage.clear();
  window.localStorage.clear();
  delete document.documentElement.dataset.session;
  layout = { columnRight: 700, slotTop: 2000 };
  intersect = undefined;
  window.innerWidth = 1440;
  window.innerHeight = 900;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const rect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) };
    if (this.tagName === "ARTICLE") return { ...rect, right: layout.columnRight };
    if (this.hasAttribute("data-notes-signup-slot")) return { ...rect, top: layout.slotTop };
    return rect;
  });
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: IntersectionObserverCallback) { intersect = callback; }
    observe() {}
    disconnect() {}
    unobserve() {}
    takeRecords() { return []; }
  });
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.documentElement.style.overflow = "";
});

const seeInline = () => act(() => { intersect?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver); });

describe("NotesSignupPrompt", () => {
  it("renders nothing on the server, so crawlers see the notes unchanged", () => {
    expect(renderToString(<NotesSignupPrompt course="ib-chemistry" lesson="1.1" />)).toBe("");
  });

  it("floats in the margin on a wide window after 45 s of visible reading", () => {
    visit(LESSON_A);
    act(() => { vi.advanceTimersByTime(44_000); });
    expect(screen.queryByRole("heading", { name: "Keep revising for free" })).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1_000); });
    const card = screen.getByRole("heading", { name: "Keep revising for free" }).closest("section");
    expect(card?.closest("article")).toBeNull();
    expect(card).toHaveStyle({ width: "300px", right: "24px" });
    expect(screen.getByRole("link", { name: "Create free account" })).toHaveAttribute("href", `/login?mode=sign-up&next=${encodeURIComponent(LESSON_A)}`);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", `/login?next=${encodeURIComponent(LESSON_A)}`);
    expect(views()).toEqual([["notes_signup_prompt_view", { variant: "card", placement: "margin", trigger: "time", page: 1, course: "ib-chemistry", lesson: "1.1" }]]);
  });

  it("sits inline above practice when the margin is too narrow, and counts it once it is on screen", () => {
    layout.columnRight = 1200;
    visit(LESSON_A);
    const card = screen.getByRole("heading", { name: "Keep revising for free" }).closest("section");
    expect(card?.parentElement).toHaveAttribute("data-notes-signup-slot");
    expect(card?.parentElement?.nextElementSibling).toHaveAttribute("id", "practise");
    expect(views()).toHaveLength(0);
    seeInline();
    expect(views()).toEqual([["notes_signup_prompt_view", { variant: "card", placement: "inline", trigger: "reached", page: 1, course: "ib-chemistry", lesson: "1.1" }]]);
  });

  it("falls back to inline when the margin has shrunk by the time the card is due", () => {
    visit(LESSON_A);
    layout.columnRight = 1200;
    act(() => { vi.advanceTimersByTime(45_000); });
    const card = screen.getByRole("heading", { name: "Keep revising for free" }).closest("section");
    expect(card?.parentElement).toHaveAttribute("data-notes-signup-slot");
    expect(views()).toHaveLength(0);
    seeInline();
    expect(views()[0]?.[1]).toMatchObject({ placement: "inline", trigger: "reached" });
  });

  it("adds nothing inline when that spot is already on screen, so the notes never move", () => {
    layout = { columnRight: 1200, slotTop: 400 };
    visit(LESSON_A);
    act(() => { vi.advanceTimersByTime(120_000); });
    expect(screen.queryByRole("heading", { name: "Keep revising for free" })).not.toBeInTheDocument();
  });

  it("uses general practice copy for a lesson with no topic practice", () => {
    layout.columnRight = 1200;
    visit(LESSON_A, { topicPractice: false });
    expect(screen.getByText("Practise free past-paper questions and save your progress. The notes stay free either way.")).toBeInTheDocument();
  });

  it("does not count time while the tab is hidden", () => {
    visit(LESSON_A);
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    act(() => { vi.advanceTimersByTime(120_000); });
    expect(views()).toHaveLength(0);
  });

  it("shows sooner once the reader is half-way down, but not in the first seconds", () => {
    Object.defineProperty(document.documentElement, "scrollHeight", { configurable: true, value: 3000 });
    visit(LESSON_A);
    act(() => {
      window.scrollY = 2000;
      fireEvent.scroll(window);
    });
    expect(views()).toHaveLength(0);
    act(() => { vi.advanceTimersByTime(8_000); });
    expect(views()[0]?.[1]).toMatchObject({ placement: "margin", trigger: "scroll" });
    window.scrollY = 0;
  });

  it("never prompts a signed-in reader", () => {
    document.documentElement.dataset.session = "1";
    layout.columnRight = 1200;
    visit(LESSON_A);
    act(() => { vi.advanceTimersByTime(120_000); });
    expect(screen.queryByRole("heading", { name: "Keep revising for free" })).not.toBeInTheDocument();
    expect(track).not.toHaveBeenCalled();
  });

  it("uses the centred pop-up on the second lesson; Esc closes it and puts focus back", () => {
    visit(LESSON_A).unmount();
    visit(LESSON_B);
    const control = document.createElement("button");
    document.body.append(control);
    control.focus();
    act(() => { vi.advanceTimersByTime(15_000); });
    const dialog = document.querySelector("dialog.free-question-gate-dialog");
    expect(dialog).toHaveAttribute("open");
    expect(screen.getByText(/The notes stay free either way\./)).toBeInTheDocument();
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(views()[0]?.[1]).toMatchObject({ variant: "dialog", placement: "modal", page: 2 });
    expect(document.activeElement).toHaveAccessibleName("Close account prompt");

    act(() => { fireEvent(dialog as Element, new Event("cancel", { cancelable: true })); });
    expect(document.querySelector("dialog")).toBeNull();
    expect(document.activeElement).toBe(control);
    expect(document.documentElement.style.overflow).toBe("");
    expect(track).toHaveBeenCalledWith("notes_signup_prompt_dismiss", { variant: "dialog", placement: "modal", method: "escape", page: 2, course: "ib-chemistry", lesson: "1.1" });
    expect(JSON.parse(window.localStorage.getItem(REST_KEY) ?? "{}")).toMatchObject({ dismissals: 1 });
    control.remove();
  });

  it("waits while Pepper's sheet is open or the reader is typing", () => {
    visit(LESSON_A).unmount();
    visit(LESSON_B);
    const sheet = document.createElement("section");
    sheet.setAttribute("role", "dialog");
    const field = document.createElement("textarea");
    sheet.append(field);
    document.body.append(sheet);
    act(() => { vi.advanceTimersByTime(30_000); });
    expect(views()).toHaveLength(0);
    sheet.remove();
    const search = document.createElement("input");
    document.body.append(search);
    search.focus();
    act(() => { vi.advanceTimersByTime(5_000); });
    expect(views()).toHaveLength(0);
    search.blur();
    search.remove();
    act(() => { vi.advanceTimersByTime(1_000); });
    expect(views()[0]?.[1]).toMatchObject({ placement: "modal" });
  });

  it("does not come back on the same page in a visit", () => {
    visit(LESSON_A);
    act(() => { vi.advanceTimersByTime(45_000); });
    fireEvent.click(screen.getByRole("button", { name: "Close account prompt" }));
    expect(track).toHaveBeenCalledWith("notes_signup_prompt_dismiss", expect.objectContaining({ variant: "card", placement: "margin", method: "close" }));
    cleanup();
    track.mockClear();
    visit(LESSON_A);
    act(() => { vi.advanceTimersByTime(120_000); });
    expect(views()).toHaveLength(0);
  });

  it("records a sign-up click, then stays quiet for the rest of the visit", () => {
    visit(LESSON_A);
    act(() => { vi.advanceTimersByTime(45_000); });
    const link = screen.getByRole("link", { name: "Create free account" });
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    expect(track).toHaveBeenCalledWith("notes_signup_prompt_signup_click", { variant: "card", placement: "margin", page: 1, course: "ib-chemistry", lesson: "1.1" });
    expect(JSON.parse(window.localStorage.getItem(CLICK_KEY) ?? "{}")).toMatchObject({ variant: "card", action: "signup", course: "ib-chemistry" });
    expect(JSON.parse(window.sessionStorage.getItem(VISIT_KEY) ?? "{}")).toMatchObject({ clicked: true });
    cleanup();
    track.mockClear();
    visit(LESSON_B);
    act(() => { vi.advanceTimersByTime(120_000); });
    expect(views()).toHaveLength(0);
  });

  it("reports a completed sign-up when the reader comes back signed in", async () => {
    const clickedAt = Date.now();
    window.localStorage.setItem(CLICK_KEY, JSON.stringify({ variant: "dialog", action: "signup", course: "ib-chemistry", at: clickedAt }));
    getSession.mockResolvedValue({ data: { session: { user: { created_at: new Date(clickedAt + 30_000).toISOString() } } } });
    document.documentElement.dataset.session = "1";
    vi.setSystemTime(clickedAt + 60_000);
    visit(LESSON_A);
    await act(async () => { await vi.runOnlyPendingTimersAsync(); });
    expect(track).toHaveBeenCalledWith("notes_signup_prompt_complete", { variant: "dialog", action: "signup", course: "ib-chemistry", new_account: true });
    expect(window.localStorage.getItem(CLICK_KEY)).toBeNull();
  });
});
