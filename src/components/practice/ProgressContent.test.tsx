import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { ProgressContent } from "@/components/practice/ProgressContent";
import { summarizePractice, type PracticeRow } from "@/lib/practice-progress";
import type { BankProgress, PracticePreferences } from "@/lib/practice-progress-server";

const rows: PracticeRow[] = ["2026-11-04", "2026-11-11", "2026-11-18", "2026-11-25"].flatMap((day) =>
  Array.from({ length: 6 }, (_, i) => ({ bank: "ib-hl", questionId: `${day}-${i}`, at: new Date(`${day}T12:00:00Z`) })));
const summary = summarizePractice(rows, { now: new Date("2026-12-01T10:00:00Z") });
const aa: BankProgress = {
  bank: "ib-hl", name: "IB Math AA HL", tone: "math", practised: 24, questionCount: 893, lastTopic: "Calculus",
  topics: [{ topic: "Calculus", done: 24, total: 225 }, { topic: "Statistics and probability", done: 0, total: 168 }],
};
const prefs = (overrides: Partial<PracticePreferences> = {}): PracticePreferences => ({ available: true, examMonth: "2027-05", examAnswered: true, streaksOn: true, suggestionsOn: true, ...overrides });

describe("ProgressContent", () => {
  it("shows the streak, this week, the exam month, a year heat map, topic bars and milestones", () => {
    render(<ProgressContent summary={summary} preferences={prefs()} detailed={[aa]} others={[]} />);
    expect(screen.getByText("4 weeks")).toBeInTheDocument();
    expect(screen.getByText(/Best: 4 · 5 a week keeps it/)).toBeInTheDocument();
    expect(screen.getByText("May 2027")).toBeInTheDocument();
    expect(screen.getByText(/22 weeks to go/)).toBeInTheDocument();
    const heat = screen.getByRole("img", { name: "24 questions practised on 4 days" });
    // A month-old history opens on the 1M calendar, not a mostly empty year.
    expect(screen.getByRole("button", { name: "1M" })).toHaveAttribute("aria-pressed", "true");
    expect(heat.textContent).toContain("25");
    expect(screen.getByText("24 questions on 4 days")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Statistics and probability" })).toHaveAttribute("href", "/banks/ib-hl?topic=Statistics+and+probability&unseen=1");
    expect(screen.getByText("none yet")).toBeInTheDocument();
    const milestones = screen.getByRole("heading", { name: "Milestones" }).closest("section")!;
    expect(within(milestones).getByText("4-week streak").closest("li")).toHaveAttribute("data-reached");
    expect(within(milestones).getByText("100 questions").closest("li")).not.toHaveAttribute("data-reached");
    expect(screen.getByRole("checkbox", { name: "Weekly streak" })).toBeChecked();
  });

  it("hides streaks everywhere on the page when they are turned off", () => {
    render(<ProgressContent summary={summary} preferences={prefs({ streaksOn: false })} detailed={[aa]} others={[]} />);
    expect(screen.queryByText("4 weeks")).not.toBeInTheDocument();
    expect(screen.queryByText("4-week streak")).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Weekly streak" })).not.toBeChecked();
  });

  it("offers no switches or exam editing when preferences can't be stored", () => {
    render(<ProgressContent summary={summary} preferences={prefs({ available: false, examMonth: null })} detailed={[aa]} others={[]} />);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add" })).not.toBeInTheDocument();
  });

  it("opens free questions from topic links in a bank outside the student's plan", () => {
    render(<ProgressContent summary={summary} preferences={prefs()} detailed={[aa]} others={[]} includedBanks={["ib-sl"]} />);
    expect(screen.getByRole("link", { name: "Calculus" })).toHaveAttribute("href", "/banks/ib-hl?topic=Calculus&free=1&unseen=1");
  });

  it("never claims mastery or grades", () => {
    const { container } = render(<ProgressContent summary={summary} preferences={prefs()} detailed={[aa]} others={[]} />);
    expect(container.textContent).not.toMatch(/master|grade|weak/i);
  });
});
