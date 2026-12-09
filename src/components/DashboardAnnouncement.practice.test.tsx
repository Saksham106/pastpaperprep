import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DashboardAnnouncement, SLIDE_MS } from "@/components/DashboardAnnouncement";
import type { Announcement } from "@/lib/announcement-pick";
import type { PracticeStrip } from "@/lib/practice-slides";

const track = vi.hoisted(() => vi.fn());
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: track }));

const bankCard: Announcement = {
  id: "2026-11-24-ib-business-management-hl-and-sl", kind: "bank_add", eyebrow: "New bank", title: "IB Business Management HL and SL",
  tier: 0, date: "2026-11-24", board: "ib", bank: "ib-business-management-hl", cta: { label: "Add it to your plan", href: "/pricing" },
};
const papersCard: Announcement = { id: "2026-11-22-papers", kind: "new_papers", eyebrow: "New papers", title: "Computer Science 9618", tier: 2, date: "2026-11-22", cta: { label: "Open papers", href: "/past-papers/x" } };
const featureCard: Announcement = { id: "2026-11-25-ask-pepper", kind: "feature", eyebrow: "New", title: "Ask Pepper", tier: 3, date: "2026-11-25", cta: { label: "Ask Pepper", action: "pepper" } };

const practice = (overrides: Partial<PracticeStrip> = {}): PracticeStrip => ({
  bank: "ib-hl", bankName: "IB Math AA HL", tone: "math", topic: "Calculus", done: 46, total: 225, free: false, unseenLeft: true,
  href: "/banks/ib-hl?topic=Calculus&unseen=1",
  streak: { weeks: 4, thisWeek: 0, target: 5 },
  suggestions: [
    { kind: "streak_risk", id: "streak_risk", text: "Your 4-week streak ends Sunday. One topic is all it takes." },
    { kind: "back", id: "back", text: "Pepper hasn't seen you since Tuesday 👀" },
  ],
  examChoices: ["2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"],
  ...overrides,
});
/** The pinned Continue card. */
const card = () => {
  const element = document.querySelector<HTMLElement>(".dashboard-announcement");
  if (!element) throw new Error("No Continue card");
  return element;
};
/** The one quiet line under Continue (a tip or an update), or null. */
const updateLine = () => document.querySelector<HTMLElement>(".dashboard-update-line");

describe("DashboardAnnouncement with practice", () => {
  beforeEach(() => { window.localStorage.clear(); track.mockClear(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("pins Continue on its own, with the tip, then the update cards, as one line under it", async () => {
    render(<DashboardAnnouncement userId="u1" candidates={[featureCard, papersCard, bankCard]} boards={["ib"]} annualCheck={false} practice={practice()} />);
    await screen.findByRole("complementary", { name: "For you" });
    expect(card()).toHaveTextContent("Continue · IB Math AA HL");
    expect(card()).toHaveTextContent("Calculus");
    expect(card()).toHaveTextContent("46 of 225 questions practised");
    expect(within(card()).getByRole("link", { name: /Next question/ })).toHaveAttribute("href", "/banks/ib-hl?topic=Calculus&unseen=1");
    expect(within(card()).getByRole("link", { name: "4-week streak" })).toHaveAttribute("href", "/progress");
    expect(within(card()).queryByRole("button", { name: /Dismiss/ })).not.toBeInTheDocument();
    // No carousel: one card, no dots, and one update at a time in the line.
    expect(document.querySelectorAll(".dashboard-announcement")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /Show update/ })).not.toBeInTheDocument();
    expect(updateLine()).toHaveTextContent("streak ends Sunday");
    expect(screen.queryByText("IB Business Management HL and SL")).not.toBeInTheDocument();
    fireEvent.click(within(updateLine()!).getByRole("button", { name: /Dismiss/ }));
    await waitFor(() => expect(updateLine()).toHaveTextContent("IB Business Management HL and SL"));
    expect(within(updateLine()!).getByRole("link", { name: /Add it to your plan/ })).toHaveAttribute("href", "/pricing");
    fireEvent.click(within(updateLine()!).getByRole("button", { name: /Dismiss/ }));
    await waitFor(() => expect(updateLine()).toHaveTextContent("Computer Science 9618"));
    // Two update cards fit beside the tip (three dismissible in all), so the feature card never shows.
    expect(screen.queryByText("Ask Pepper")).not.toBeInTheDocument();
  });

  it("dismissing the tip snoozes its kind and leaves Continue in place", async () => {
    render(<DashboardAnnouncement userId="u1" candidates={[bankCard]} boards={[]} annualCheck={false} practice={practice()} />);
    await screen.findByRole("complementary", { name: "For you" });
    fireEvent.click(within(updateLine()!).getByRole("button", { name: /Dismiss/ }));
    await waitFor(() => expect(updateLine()).toHaveTextContent("IB Business Management"));
    expect(screen.queryByText(/streak ends Sunday/)).not.toBeInTheDocument();
    expect(card()).toHaveTextContent("Calculus");
    expect(JSON.parse(window.localStorage.getItem("ppp-practice-dismissed:u1")!)).toHaveProperty("streak_risk");
    expect(track).toHaveBeenCalledWith("practice_suggestion_dismissed", { kind: "streak_risk", bank: "ib-hl" });
    expect(track).not.toHaveBeenCalledWith("announcement_dismiss", expect.anything());
    // Focus stays in the strip: on the next line's dismiss button.
    await waitFor(() => expect(document.activeElement).toBe(within(updateLine()!).getByRole("button", { name: /Dismiss/ })));
  });

  it("skips a snoozed tip kind on the next visit", async () => {
    window.localStorage.setItem("ppp-practice-dismissed:u1", JSON.stringify({ streak_risk: Date.now() }));
    render(<DashboardAnnouncement userId="u1" candidates={[]} boards={[]} annualCheck={false} practice={practice()} />);
    expect(await screen.findByText(/hasn't seen you/)).toBeInTheDocument();
    expect(screen.queryByText(/streak ends Sunday/)).not.toBeInTheDocument();
  });

  it("shows Continue alone (no dots) when there is no tip or update, and never falls back to the plan card", async () => {
    render(<DashboardAnnouncement userId="u1" candidates={[]} boards={[]} annualCheck={false} practice={practice({ suggestions: [], streak: null })} fallback={<p>Plan card</p>} />);
    const strip = await screen.findByRole("complementary", { name: "For you" });
    expect(within(strip).getByRole("link", { name: "Your progress" })).toHaveAttribute("href", "/progress");
    expect(within(strip).queryByRole("button", { name: /show update/i })).not.toBeInTheDocument();
    expect(screen.queryByText("Plan card")).not.toBeInTheDocument();
  });

  it("never rotates: Continue and the line stay put", async () => {
    vi.useFakeTimers();
    render(<DashboardAnnouncement userId="u1" candidates={[bankCard]} boards={[]} annualCheck={false} practice={practice()} />);
    await act(async () => {});
    act(() => { vi.advanceTimersByTime(SLIDE_MS * 4); });
    expect(card()).toHaveTextContent("Calculus");
    expect(updateLine()).toHaveTextContent("streak ends Sunday");
  });

  it("reports practice events for Continue and the tip, and an update view once it reaches the line", async () => {
    render(<DashboardAnnouncement userId="u1" candidates={[bankCard]} boards={[]} annualCheck={false} practice={practice()} />);
    await screen.findByRole("complementary", { name: "For you" });
    const next = within(card()).getByRole("link", { name: /Next question/ });
    next.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(next);
    expect(track).toHaveBeenCalledWith("practice_continue_click", { bank: "ib-hl" });
    expect(track).toHaveBeenCalledWith("practice_suggestion_shown", { kind: "streak_risk", bank: "ib-hl" });
    expect(track.mock.calls.filter(([name]) => name === "announcement_view")).toHaveLength(0);
    fireEvent.click(within(updateLine()!).getByRole("button", { name: /Dismiss/ }));
    await waitFor(() => expect(track).toHaveBeenCalledWith("announcement_view", { updateId: bankCard.id, type: "bank_add", bank: "ib-business-management-hl", position: 1 }));
  });

  it("says so when the exam month can't be saved, and lets the student try again", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: false, status: 503 }).mockResolvedValueOnce({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const ask = { kind: "exam_ask" as const, id: "exam_ask", text: "Revising for exams? When are they?" };
    render(<DashboardAnnouncement userId="u1" candidates={[]} boards={[]} annualCheck={false} practice={practice({ suggestions: [ask] })} />);
    await screen.findByRole("complementary", { name: "For you" });
    fireEvent.click(within(updateLine()!).getByRole("button", { name: "Save" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Couldn't save. Try again.");
    // The error follows the controls, so it sits below them when the form wraps.
    expect(within(updateLine()!).getByRole("button", { name: "Try again" }).compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(within(updateLine()!).getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Saved: May 2027")).toBeInTheDocument();
  });

  it("offers a review, with free counts, when everything the student can open is practised", async () => {
    render(<DashboardAnnouncement userId="u1" candidates={[]} boards={[]} annualCheck={false} practice={practice({ free: true, unseenLeft: false, done: 26, total: 26, href: "/banks/ib-hl?topic=Calculus&free=1" })} />);
    await screen.findByRole("complementary", { name: "For you" });
    expect(card()).toHaveTextContent("All 26 free questions practised");
    expect(within(card()).getByRole("link", { name: /Review/ })).toHaveAttribute("href", "/banks/ib-hl?topic=Calculus&free=1");
  });

  it("asks the exam month in the line: Save stores the month, Not now never asks again", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const ask = { kind: "exam_ask" as const, id: "exam_ask", text: "Revising for exams? When are they?" };
    const view = render(<DashboardAnnouncement userId="u1" candidates={[]} boards={[]} annualCheck={false} practice={practice({ suggestions: [ask] })} />);
    await screen.findByRole("complementary", { name: "For you" });
    // The full question labels the month picker (it is a form, not a one-line link).
    expect(within(updateLine()!).getByRole("combobox", { name: "Revising for exams? When are they?" })).toHaveValue("2027-05");
    expect(updateLine()).toHaveAttribute("data-form");
    fireEvent.click(within(updateLine()!).getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Saved: May 2027")).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls.at(-1)![1].body)).toEqual({ examMonth: "2027-05" });
    view.unmount();

    window.localStorage.clear();
    fetchMock.mockClear();
    render(<DashboardAnnouncement userId="u2" candidates={[]} boards={[]} annualCheck={false} practice={practice({ suggestions: [ask] })} />);
    await screen.findByRole("complementary", { name: "For you" });
    fireEvent.click(within(updateLine()!).getByRole("button", { name: "Not now" }));
    expect(JSON.parse(fetchMock.mock.calls.at(-1)![1].body)).toEqual({ examPrompt: "dismissed" });
    expect(track).toHaveBeenCalledWith("practice_exam_prompt_dismissed", {});
  });
});
