import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const track = vi.hoisted(() => vi.fn());
const getSession = vi.hoisted(() => vi.fn());
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: track }));
vi.mock("@/lib/supabase/browser-lazy", () => ({ loadBrowserSupabase: () => Promise.resolve({ auth: { getSession } }) }));

import { CLICK_KEY, REST_KEY, VISIT_KEY } from "@/lib/course-notes/signup-prompt";
import { NotesSignupPrompt } from "./NotesSignupPrompt";

const LESSON_A = "/revision-notes/ib-chemistry/structure-1/a";
const LESSON_B = "/revision-notes/ib-chemistry/structure-1/b";
const views = () => track.mock.calls.filter(([name]) => name === "notes_signup_prompt_view");

function visit(path: string) {
  window.history.pushState({}, "", path);
  return render(<NotesSignupPrompt course="ib-chemistry" lesson="1.1" />);
}

beforeEach(() => {
  vi.useFakeTimers();
  track.mockClear();
  getSession.mockReset();
  window.sessionStorage.clear();
  window.localStorage.clear();
  delete document.documentElement.dataset.session;
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.documentElement.style.overflow = "";
});

describe("NotesSignupPrompt", () => {
  it("renders nothing on the server, so crawlers see the notes unchanged", () => {
    expect(renderToString(<NotesSignupPrompt course="ib-chemistry" lesson="1.1" />)).toBe("");
  });

  it("shows the corner card on the first lesson after 45 s of visible reading", () => {
    visit(LESSON_A);
    act(() => { vi.advanceTimersByTime(44_000); });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1_000); });
    expect(screen.getByRole("heading", { name: "Keep revising for free" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create free account" })).toHaveAttribute("href", `/login?mode=sign-up&next=${encodeURIComponent(LESSON_A)}`);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", `/login?next=${encodeURIComponent(LESSON_A)}`);
    expect(document.querySelector("dialog")).toBeNull();
    expect(views()).toEqual([["notes_signup_prompt_view", { variant: "card", trigger: "time", page: 1, course: "ib-chemistry", lesson: "1.1" }]]);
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
    expect(views()[0]?.[1]).toMatchObject({ variant: "card", trigger: "scroll" });
    window.scrollY = 0;
  });

  it("never prompts a signed-in reader", () => {
    document.documentElement.dataset.session = "1";
    visit(LESSON_A);
    act(() => { vi.advanceTimersByTime(120_000); });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(track).not.toHaveBeenCalled();
  });

  it("uses the centred pop-up on the second lesson, and Esc dismisses it", () => {
    visit(LESSON_A).unmount();
    visit(LESSON_B);
    act(() => { vi.advanceTimersByTime(15_000); });
    const dialog = document.querySelector("dialog.free-question-gate-dialog");
    expect(dialog).toHaveAttribute("open");
    expect(screen.getByText(/The notes stay free either way\./)).toBeInTheDocument();
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(views()[0]?.[1]).toMatchObject({ variant: "dialog", page: 2 });

    act(() => { fireEvent(dialog as Element, new Event("cancel", { cancelable: true })); });
    expect(document.querySelector("dialog")).toBeNull();
    expect(document.documentElement.style.overflow).toBe("");
    expect(track).toHaveBeenCalledWith("notes_signup_prompt_dismiss", { variant: "dialog", method: "escape", page: 2, course: "ib-chemistry", lesson: "1.1" });
    expect(JSON.parse(window.localStorage.getItem(REST_KEY) ?? "{}")).toMatchObject({ dismissals: 1 });
  });

  it("does not come back on the same page in a visit", () => {
    visit(LESSON_A);
    act(() => { vi.advanceTimersByTime(45_000); });
    fireEvent.click(screen.getByRole("button", { name: "Close account prompt" }));
    expect(track).toHaveBeenCalledWith("notes_signup_prompt_dismiss", expect.objectContaining({ variant: "card", method: "close" }));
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
    expect(track).toHaveBeenCalledWith("notes_signup_prompt_signup_click", { variant: "card", page: 1, course: "ib-chemistry", lesson: "1.1" });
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
