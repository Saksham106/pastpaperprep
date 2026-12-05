import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GradeControl } from "@/components/practice/GradeControl";
import { QuestionExplorer } from "@/components/QuestionExplorer";
import { loadBankQuestions } from "@/lib/question-fixtures";
import { prepareQuestionsForDelivery } from "@/lib/question-delivery";
import { parseExplorerState, serializeExplorerState } from "@/lib/explorer-state";

const fullAccess = { authenticated: true, bankAccess: true, canExportPdf: true };
const entitlements = [{ productId: "bank_ib_sl" as const, status: "active" as const, startsAt: "2026-01-01T00:00:00Z", expiresAt: null }];
const questions = () => prepareQuestionsForDelivery(loadBankQuestions("ib-sl").slice(0, 6), entitlements);
const state = (unseenOnly: boolean) => ({ search: "", sort: "paper" as const, filters: {}, freeOnly: false, savedOnly: false, courseRoute: "all" as const, visible: 24, ...(unseenOnly ? { unseenOnly } : {}) });
const count = () => screen.getByText(/^\d+ questions?$/).textContent;

describe("QuestionExplorer practice progress", () => {
  it("keeps the unseen filter in the URL state", () => {
    expect(parseExplorerState({ topic: "Calculus", unseen: "1" }).unseenOnly).toBe(true);
    expect(parseExplorerState({}).unseenOnly).toBeUndefined();
    expect(serializeExplorerState({ ...state(true), filters: { topics: ["Calculus"] } }).toString()).toBe("topic=Calculus&unseen=1");
  });

  it("lists only questions not practised when the page opened, with a removable chip", () => {
    const list = questions();
    render(<QuestionExplorer questions={list} bankSlug="ib-sl" access={fullAccess} studyState={{ savedIds: [], attemptedIds: [list[0].id, list[1].id] }} initialState={state(true)} />);
    expect(count()).toBe(`${list.length - 2} questions`);
    expect(screen.getByRole("checkbox", { name: "Not practised yet" })).toBeChecked();
    screen.getByRole("button", { name: "Remove not practised yet filter" }).click();
  });

  it("shows a progress ring beside started topics only for a signed-in student who has practised", () => {
    const list = questions();
    const topic = list[0].primaryTopic;
    render(<QuestionExplorer questions={list} bankSlug="ib-sl" access={fullAccess} studyState={{ savedIds: [], attemptedIds: [list[0].id] }} />);
    const group = screen.getByRole("group", { name: "Topics" });
    const total = list.filter((question) => question.primaryTopic === topic).length;
    expect(within(group).getByTitle(`1 of ${total} practised`)).toHaveAttribute("aria-hidden", "true");
    expect(within(group).getAllByTitle(/practised$/)).toHaveLength(1);
    // Keyboard and screen-reader users hear the count on the checkbox itself.
    const checkboxes = within(group).getAllByRole("checkbox");
    const described = checkboxes.filter((box) => box.hasAttribute("aria-describedby"));
    expect(described).toHaveLength(1);
    expect(described[0]).toHaveAccessibleDescription(`1 of ${total} practised`);
    expect(described[0]).toHaveAccessibleName(expect.stringContaining(topic));
  });

  it("shows no counts or unseen filter when signed out", () => {
    const list = questions();
    render(<QuestionExplorer questions={list} bankSlug="ib-sl" access={{ authenticated: false, bankAccess: false, canExportPdf: false }} studyState={{ savedIds: [], attemptedIds: [list[0].id] }} />);
    expect(screen.queryByRole("checkbox", { name: "Not practised yet" })).not.toBeInTheDocument();
    expect(screen.queryByTitle(/practised$/)).not.toBeInTheDocument();
  });

  it("keeps the retry filter in the URL state", () => {
    expect(parseExplorerState({ retry: "1" }).retryOnly).toBe(true);
    expect(serializeExplorerState({ ...state(false), retryOnly: true }).toString()).toBe("retry=1");
  });

  it("lists questions to retry (latest result partly right or wrong) and badges each card with its result", () => {
    const list = questions();
    const results = { [list[0].id]: { grade: "missed" as const, source: "self" as const }, [list[1].id]: { grade: "partly" as const, source: "pepper" as const, earned: 2, available: 5 }, [list[2].id]: { grade: "got" as const, source: "self" as const } };
    render(<QuestionExplorer questions={list} bankSlug="ib-sl" access={fullAccess} studyState={{ savedIds: [], attemptedIds: list.slice(0, 3).map((q) => q.id), results }} initialState={{ ...state(false), retryOnly: true }} />);
    expect(count()).toBe("2 questions");
    expect(screen.getByRole("checkbox", { name: "To retry" })).toBeChecked();
    expect(screen.getByText("Wrong")).toBeInTheDocument();
    expect(screen.getByText("2 / 5 · Pepper")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove to retry filter" })).toBeInTheDocument();
  });

  it("hides the retry filter when results can't be read", () => {
    const list = questions();
    render(<QuestionExplorer questions={list} bankSlug="ib-sl" access={fullAccess} studyState={{ savedIds: [], attemptedIds: [], results: null }} />);
    expect(screen.queryByRole("checkbox", { name: "To retry" })).not.toBeInTheDocument();
  });
});

describe("GradeControl", () => {
  it("asks 'Did you get it right?' with Yes / Partly / No and marks the current pick", () => {
    const onGrade = vi.fn();
    render(<GradeControl result={{ grade: "partly", source: "self" }} onGrade={onGrade} />);
    const group = screen.getByRole("group", { name: "Did you get it right?" });
    expect(within(group).getByRole("button", { name: "Partly" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(group).getByRole("button", { name: "No" }));
    expect(onGrade).toHaveBeenCalledWith("missed");
  });

  it("leads with Pepper's mark when Pepper marked it", () => {
    render(<GradeControl result={{ grade: "partly", source: "pepper", earned: 4, available: 5 }} onGrade={() => {}} />);
    expect(screen.getByText("4 / 5 from Pepper. Did you get it right?")).toBeInTheDocument();
  });
});
