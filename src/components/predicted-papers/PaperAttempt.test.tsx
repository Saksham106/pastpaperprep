import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { resetPersistedStoresForTests } from "@/components/course-notes/persisted-store";
import type { BundledPaper } from "@/lib/predicted-papers/catalog";

const track = vi.fn();
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: (...args: unknown[]) => track(...args) }));
const { PaperAttempt, partLabel } = await import("./PaperAttempt");

const paper = {
  meta: { paper: 2, set: "A", maxMarks: 5, durationMinutes: 120 },
  questions: [
    { number: 1, topic: "Number", subtopics: [], stem: "Work out $3 + 4$.", diagramSvg: null, marks: 1, workedSolution: "1. Add: 7.",
      parts: [{ label: "", text: "", marks: 1, answer: { kind: "number", value: 7 } }], markScheme: [{ part: "", answer: "7", marks: 1, guidance: "" }] },
    { number: 2, topic: "Algebra", subtopics: [], stem: "Solve.", diagramSvg: null, marks: 4, workedSolution: "1. Expand.",
      parts: [{ label: "a", text: "$x + 1 = 3$", marks: 1, answer: { kind: "number", value: 2 } }, { label: "b", text: "$2x = 10$", marks: 3, answer: { kind: "number", value: 5 } }],
      markScheme: [{ part: "a", answer: "2", marks: 1, guidance: "" }, { part: "b", answer: "5", marks: 3, guidance: "M1 for dividing by 2" }] },
  ],
} as unknown as BundledPaper;

const props = { subject: "igcse-maths-0580", slug: "paper-2-set-a", bankSlug: "igcse", sha: "v1", free: true, paper };

beforeEach(() => { window.localStorage.clear(); resetPersistedStoresForTests(); track.mockClear(); window.scrollTo = vi.fn(); });
afterEach(cleanup);

describe("PaperAttempt", () => {
  test("sit, mark with the scheme, see results by topic with practice links", () => {
    render(<PaperAttempt {...props} />);
    expect(track).toHaveBeenCalledWith("predicted_paper_open", { bank: "igcse", paper: 2, set: "A", access: "free" });
    expect(screen.queryByText("M1 for dividing by 2")).toBeNull();
    fireEvent.change(screen.getByLabelText("Your answer to question 1"), { target: { value: "7" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Mark my paper" })[0]);
    expect(track).toHaveBeenCalledWith("predicted_paper_mark_open", expect.objectContaining({ bank: "igcse" }));
    expect(screen.getByText("M1 for dividing by 2")).toBeTruthy();
    expect(screen.getByText("Your answer:")).toBeTruthy();

    const q1 = screen.getByRole("group", { name: "Your mark" });
    fireEvent.click(within(q1).getByRole("button", { name: "1" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Your mark for (a)" })).getByRole("button", { name: "0" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Your mark for (b)" })).getByRole("button", { name: "2" }));
    expect(screen.getByRole("status").textContent).toContain("3 / 5 so far");

    fireEvent.click(screen.getAllByRole("button", { name: "See my results" })[0]);
    expect(track).toHaveBeenCalledWith("predicted_paper_complete", expect.objectContaining({ score_band: "60-69", questions_marked: 2 }));
    expect(screen.getByRole("heading", { name: "Your result" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Algebra questions" }).getAttribute("href")).toBe("/banks/igcse?topic=Algebra");
    expect(screen.queryByRole("link", { name: "Number questions" })).toBeNull();
  });

  test("the timer runs only while sitting: it stops when marking starts and is fresh after Start again", () => {
    render(<PaperAttempt {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Start timer" }));
    expect(screen.getByLabelText("Time remaining")).toBeTruthy();
    expect(track).not.toHaveBeenCalledWith("past_paper_timer_start", expect.anything());
    fireEvent.click(screen.getAllByRole("button", { name: "Mark my paper" })[0]);
    expect(screen.queryByRole("region", { name: "Practice timer" })).toBeNull();
    // One sticky bar under the site header: while marking it holds the running score in the timer's place.
    expect(screen.getByRole("status").closest("[data-bar]")).not.toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "See my results" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    expect(screen.getByRole("button", { name: "Start timer" })).toBeTruthy();
    expect(screen.queryByLabelText("Time remaining")).toBeNull();
  });

  test("the attempt survives a reload of the same paper version, not a new version", () => {
    const { unmount } = render(<PaperAttempt {...props} />);
    fireEvent.change(screen.getByLabelText("Your answer to question 1"), { target: { value: "7" } });
    unmount();
    resetPersistedStoresForTests();
    render(<PaperAttempt {...props} />);
    expect((screen.getByLabelText("Your answer to question 1") as HTMLTextAreaElement).value).toBe("7");
    cleanup();
    resetPersistedStoresForTests();
    render(<PaperAttempt {...props} sha="v2" />);
    expect((screen.getByLabelText("Your answer to question 1") as HTMLTextAreaElement).value).toBe("");
  });

  test("IB papers show Section A and Section B, the last three questions in B; Cambridge papers have no sections", () => {
    const q = (n: number) => ({ ...paper.questions[0], number: n });
    const ib = { meta: { ...paper.meta, board: "ib" }, questions: [1, 2, 3, 4, 5].map(q) } as unknown as BundledPaper;
    render(<PaperAttempt {...props} paper={ib} />);
    const a = screen.getByRole("region", { name: "Section A" });
    const b = screen.getByRole("region", { name: "Section B" });
    expect(within(a).getAllByRole("listitem").map((li) => li.id)).toEqual(["q1", "q2"]);
    expect(within(b).getAllByRole("listitem").map((li) => li.id)).toEqual(["q3", "q4", "q5"]);
    cleanup();
    render(<PaperAttempt {...props} />);
    expect(screen.queryByRole("region", { name: "Section A" })).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  test("part labels read like the paper", () => {
    expect([partLabel(""), partLabel("a"), partLabel("b(ii)"), partLabel("iii")]).toEqual(["", "(a)", "(b)(ii)", "(iii)"]);
  });
});
