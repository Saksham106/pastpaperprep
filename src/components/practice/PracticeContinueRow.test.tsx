import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { trackProductEvent } = vi.hoisted(() => ({ trackProductEvent: vi.fn() }));
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent }));

import { PracticeContinueRow, type PracticeContinueRowProps } from "@/components/practice/PracticeContinueRow";

const props = (overrides: Partial<PracticeContinueRowProps> = {}): PracticeContinueRowProps => ({
  userId: "u1", bank: "ib-hl", bankName: "IB Math AA HL", tone: "math", topic: "Calculus", done: 46, total: 225,
  href: "/banks/ib-hl?topic=Calculus&unseen=1",
  streak: { weeks: 4, thisWeek: 0, target: 5 },
  suggestions: [
    { kind: "streak_risk", id: "streak_risk", text: "Your 4-week streak ends Sunday. One topic is all it takes." },
    { kind: "back", id: "back", text: "Pepper hasn't seen you since Tuesday 👀" },
  ],
  examChoices: ["2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"],
  ...overrides,
});

describe("PracticeContinueRow", () => {
  beforeEach(() => { window.localStorage.clear(); trackProductEvent.mockClear(); });
  afterEach(() => vi.unstubAllGlobals());

  it("shows where to continue, the next unseen question and a quiet streak link", () => {
    render(<PracticeContinueRow {...props()} />);
    expect(screen.getByText("Calculus")).toBeInTheDocument();
    expect(screen.getByText(/46 of 225 practised/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Next question/ })).toHaveAttribute("href", "/banks/ib-hl?topic=Calculus&unseen=1");
    expect(screen.getByRole("link", { name: "4-week streak" })).toHaveAttribute("href", "/progress");
  });

  it("shows exactly one suggestion; dismissing it hides it and snoozes that kind", async () => {
    render(<PracticeContinueRow {...props()} />);
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByText(/streak ends Sunday/)).toBeInTheDocument();
    await waitFor(() => expect(trackProductEvent).toHaveBeenCalledWith("practice_suggestion_shown", { kind: "streak_risk", bank: "ib-hl" }));
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem("ppp-practice-dismissed:u1")!)).toHaveProperty("streak_risk");
    expect(trackProductEvent).toHaveBeenCalledWith("practice_suggestion_dismissed", { kind: "streak_risk", bank: "ib-hl" });
  });

  it("skips a snoozed kind on the next visit", async () => {
    window.localStorage.setItem("ppp-practice-dismissed:u1", JSON.stringify({ streak_risk: Date.now() }));
    render(<PracticeContinueRow {...props()} />);
    expect(await screen.findByText(/hasn't seen you/)).toBeInTheDocument();
    expect(screen.queryByText(/streak ends Sunday/)).not.toBeInTheDocument();
  });

  it("hides the streak when streaks are off and shows no line without suggestions", () => {
    render(<PracticeContinueRow {...props({ streak: null, suggestions: [] })} />);
    expect(screen.queryByText(/streak/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Your progress" })).toHaveAttribute("href", "/progress");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("saves the exam month (month only) and never asks again after Not now", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const ask = { kind: "exam_ask" as const, id: "exam_ask", text: "Revising for exams? When are they?" };
    const view = render(<PracticeContinueRow {...props({ suggestions: [ask] })} />);
    expect(screen.getByRole("combobox", { name: "Exam month" })).toHaveValue("2027-05");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/Saved: May 2027/)).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ examMonth: "2027-05" });
    view.unmount();

    fetchMock.mockClear();
    render(<PracticeContinueRow {...props({ userId: "u2", suggestions: [ask] })} />);
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ examPrompt: "dismissed" });
    expect(trackProductEvent).toHaveBeenCalledWith("practice_exam_prompt_dismissed", {});
  });
});
