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
/** Slide n whether or not it is on show (off-screen slides are aria-hidden, so their names aren't computed). */
const slide = (n: number) => {
  const element = document.querySelector<HTMLElement>(`.dashboard-announcement[aria-label^="${n} of "]`);
  if (!element) throw new Error(`No slide ${n}`);
  return element;
};
const all = () => screen.getAllByRole("group", { hidden: true });
/** Shows slide n with its dot, as a student would, so its controls are reachable. */
const goTo = (n: number) => { fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Show update ${n} of `) })); return slide(n); };
const shown = () => screen.getAllByRole("group").find((element) => !element.hasAttribute("aria-hidden"))!;

describe("DashboardAnnouncement with practice", () => {
  beforeEach(() => { window.localStorage.clear(); track.mockClear(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("opens on a pinned Continue slide that can't be dismissed, then one tip, then the update cards", async () => {
    render(<DashboardAnnouncement userId="u1" candidates={[featureCard, papersCard, bankCard]} boards={["ib"]} annualCheck={false} practice={practice()} />);
    await screen.findByRole("complementary", { name: "For you" });
    const first = slide(1);
    expect(first).toHaveTextContent("Continue · IB Math AA HL");
    expect(first).toHaveTextContent("Calculus");
    expect(first).toHaveTextContent("46 of 225 questions practised");
    expect(within(first).getByRole("link", { name: /Next question/ })).toHaveAttribute("href", "/banks/ib-hl?topic=Calculus&unseen=1");
    expect(within(first).getByRole("link", { name: "4-week streak" })).toHaveAttribute("href", "/progress");
    expect(within(first).queryByRole("button", { name: /Dismiss/ })).not.toBeInTheDocument();
    // One tip, then the two best update cards: three dismissible slides in all.
    expect(all()).toHaveLength(4);
    expect(slide(2)).toHaveTextContent("streak ends Sunday");
    expect(slide(3)).toHaveTextContent("IB Business Management");
    expect(slide(4)).toHaveTextContent("Computer Science 9618");
    expect(screen.queryByText("Ask Pepper")).not.toBeInTheDocument();
  });

  it("dismissing the tip snoozes its kind and leaves Continue in place", async () => {
    render(<DashboardAnnouncement userId="u1" candidates={[bankCard]} boards={[]} annualCheck={false} practice={practice()} />);
    await screen.findByRole("complementary", { name: "For you" });
    fireEvent.click(within(goTo(2)).getByRole("button", { name: /Dismiss/ }));
    await waitFor(() => expect(all()).toHaveLength(2));
    expect(screen.queryByText(/streak ends Sunday/)).not.toBeInTheDocument();
    expect(slide(1)).toHaveTextContent("Calculus");
    expect(JSON.parse(window.localStorage.getItem("ppp-practice-dismissed:u1")!)).toHaveProperty("streak_risk");
    expect(track).toHaveBeenCalledWith("practice_suggestion_dismissed", { kind: "streak_risk", bank: "ib-hl" });
    expect(track).not.toHaveBeenCalledWith("announcement_dismiss", expect.anything());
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

  it("goes round once and rests on Continue", async () => {
    vi.useFakeTimers();
    render(<DashboardAnnouncement userId="u1" candidates={[bankCard]} boards={[]} annualCheck={false} practice={practice()} />);
    await act(async () => {});
    expect(shown()).toHaveTextContent("Calculus");
    act(() => { vi.advanceTimersByTime(SLIDE_MS); });
    expect(shown()).toHaveTextContent("streak ends Sunday");
    act(() => { vi.advanceTimersByTime(SLIDE_MS); });
    expect(shown()).toHaveTextContent("IB Business Management");
    act(() => { vi.advanceTimersByTime(SLIDE_MS); });
    expect(shown()).toHaveTextContent("Calculus");
    act(() => { vi.advanceTimersByTime(SLIDE_MS * 2); });
    expect(shown()).toHaveTextContent("Calculus");
  });

  it("reports practice events, not announcement events, for the practice slides", async () => {
    render(<DashboardAnnouncement userId="u1" candidates={[bankCard]} boards={[]} annualCheck={false} practice={practice()} />);
    await screen.findByRole("complementary", { name: "For you" });
    const next = within(slide(1)).getByRole("link", { name: /Next question/ });
    next.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(next);
    expect(track).toHaveBeenCalledWith("practice_continue_click", { bank: "ib-hl" });
    expect(track.mock.calls.filter(([name]) => name === "announcement_view")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Show update 3 of 3" }));
    await waitFor(() => expect(track).toHaveBeenCalledWith("announcement_view", { updateId: bankCard.id, type: "bank_add", bank: "ib-business-management-hl", position: 1 }));
  });

  it("says so when the exam month can't be saved, and lets the student try again", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: false, status: 503 }).mockResolvedValueOnce({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const ask = { kind: "exam_ask" as const, id: "exam_ask", text: "Revising for exams? When are they?" };
    render(<DashboardAnnouncement userId="u1" candidates={[]} boards={[]} annualCheck={false} practice={practice({ suggestions: [ask] })} />);
    await screen.findByRole("complementary", { name: "For you" });
    fireEvent.click(within(goTo(2)).getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't save. Try again.");
    fireEvent.click(within(slide(2)).getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Saved: May 2027")).toBeInTheDocument();
  });

  it("offers a review, with free counts, when everything the student can open is practised", async () => {
    render(<DashboardAnnouncement userId="u1" candidates={[]} boards={[]} annualCheck={false} practice={practice({ free: true, unseenLeft: false, done: 26, total: 26, href: "/banks/ib-hl?topic=Calculus&free=1" })} />);
    await screen.findByRole("complementary", { name: "For you" });
    expect(slide(1)).toHaveTextContent("All 26 free questions practised");
    expect(within(slide(1)).getByRole("link", { name: /Review/ })).toHaveAttribute("href", "/banks/ib-hl?topic=Calculus&free=1");
  });

  it("asks the exam month in a tip slide: Save stores the month, Not now never asks again", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const ask = { kind: "exam_ask" as const, id: "exam_ask", text: "Revising for exams? When are they?" };
    const view = render(<DashboardAnnouncement userId="u1" candidates={[]} boards={[]} annualCheck={false} practice={practice({ suggestions: [ask] })} />);
    await screen.findByRole("complementary", { name: "For you" });
    expect(within(goTo(2)).getByRole("combobox", { name: "Exam month" })).toHaveValue("2027-05");
    fireEvent.click(within(slide(2)).getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Saved: May 2027")).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls.at(-1)![1].body)).toEqual({ examMonth: "2027-05" });
    view.unmount();

    window.localStorage.clear();
    fetchMock.mockClear();
    render(<DashboardAnnouncement userId="u2" candidates={[]} boards={[]} annualCheck={false} practice={practice({ suggestions: [ask] })} />);
    await screen.findByRole("complementary", { name: "For you" });
    fireEvent.click(within(goTo(2)).getByRole("button", { name: "Not now" }));
    expect(JSON.parse(fetchMock.mock.calls.at(-1)![1].body)).toEqual({ examPrompt: "dismissed" });
    expect(track).toHaveBeenCalledWith("practice_exam_prompt_dismissed", {});
  });
});
