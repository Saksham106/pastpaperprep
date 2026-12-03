import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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
    expect(within(group).getByRole("img", { name: `1 of ${total} practised` })).toHaveAttribute("title", `1 of ${total} practised`);
    expect(within(group).getAllByRole("img")).toHaveLength(1);
  });

  it("shows no counts or unseen filter when signed out", () => {
    const list = questions();
    render(<QuestionExplorer questions={list} bankSlug="ib-sl" access={{ authenticated: false, bankAccess: false, canExportPdf: false }} studyState={{ savedIds: [], attemptedIds: [list[0].id] }} />);
    expect(screen.queryByRole("checkbox", { name: "Not practised yet" })).not.toBeInTheDocument();
    expect(screen.queryByTitle(/practised$/)).not.toBeInTheDocument();
  });
});
