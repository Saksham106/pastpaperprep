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
    // Four counted weeks in a row earn a streak freeze.
    expect(screen.getByText("❄ 1 freeze · Best: 4")).toBeInTheDocument();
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

  it("says when a freeze covered last week", () => {
    const frozen = summarizePractice(rows.filter((row) => !row.questionId.startsWith("2026-11-25")).map((row) => ({ ...row, at: new Date(row.at.getTime() - 7 * 86_400_000) })).concat(
      Array.from({ length: 6 }, (_, i) => ({ bank: "ib-hl", questionId: `x${i}`, at: new Date("2026-11-17T12:00:00Z") }))), { now: new Date("2026-12-01T10:00:00Z") });
    render(<ProgressContent summary={frozen} preferences={prefs()} detailed={[]} others={[]} />);
    expect(screen.getByText(/Freeze used last week/)).toBeInTheDocument();
  });

  it("shows right this week, topics to work on with a retry link, and recent practice", () => {
    const results = {
      rightThisWeek: { rate: 0.64, graded: 22 },
      weak: [{ bank: "ib-hl", bankName: "IB Math AA HL", topic: "Vectors", graded: 6, right: 2, score: 0.4, retry: 4, href: "/banks/ib-hl?topic=Vectors&retry=1" }],
      recent: [
        { bank: "ib-hl", questionId: "q1", label: "2024 May · P1 Q7", topic: "Vectors", day: "2026-12-01", href: "/banks/ib-hl?set=q1", result: { grade: "missed" as const, source: "self" as const } },
        { bank: "ib-hl", questionId: "q2", label: "2024 May · P1 Q8", topic: null, day: "2026-11-30", href: "/banks/ib-hl?set=q2" },
      ],
    };
    const { container } = render(<ProgressContent summary={summary} preferences={prefs()} detailed={[aa]} others={[]} results={results} />);
    expect(screen.getByText("64%")).toBeInTheDocument();
    expect(screen.getByText("of 22 marked")).toBeInTheDocument();
    expect(screen.getByText("2 of 6 right")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Retry 4" })).toHaveAttribute("href", "/banks/ib-hl?topic=Vectors&retry=1");
    const recent = screen.getByRole("heading", { name: "Recent practice" }).closest("section")!;
    expect(within(recent).getByText("Wrong")).toBeInTheDocument();
    expect(within(recent).getByRole("link", { name: /Vectors · 2024 May · P1 Q7 · today/ })).toHaveAttribute("href", "/banks/ib-hl?set=q1");
    expect(within(recent).getByText(/yesterday/)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/master|grade|weak/i);
  });

  it("keeps a topic's history but drops Retry when none of its questions can be opened now", () => {
    const weak = [{ bank: "ib-hl", bankName: "IB Math AA HL", topic: "Vectors", graded: 6, right: 2, score: 0.4, retry: 0, href: "/banks/ib-hl?topic=Vectors&free=1&retry=1" }];
    render(<ProgressContent summary={summary} preferences={prefs()} detailed={[aa]} others={[]} results={{ rightThisWeek: null, weak, recent: [] }} />);
    expect(screen.getByText("2 of 6 right")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Retry/ })).not.toBeInTheDocument();
  });

  it("leaves results sections out when nothing has been marked", () => {
    render(<ProgressContent summary={summary} preferences={prefs()} detailed={[aa]} others={[]} results={{ rightThisWeek: null, weak: [], recent: [] }} />);
    expect(screen.queryByText("Right this week")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Topics to work on" })).not.toBeInTheDocument();
  });
});
