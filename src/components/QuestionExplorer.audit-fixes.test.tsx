import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QuestionExplorer } from "@/components/QuestionExplorer";
import { isPreviewQuestion } from "@/lib/access";
import { prepareQuestionsForDelivery } from "@/lib/question-delivery";
import { loadBankQuestions } from "@/lib/question-fixtures";

const bank = loadBankQuestions("ib-sl");
const free = bank.filter((q) => isPreviewQuestion("ib-sl", q.id)).slice(0, 2);
const locked = bank.find((q) => !isPreviewQuestion("ib-sl", q.id))!;
const cardIds = () => [...document.querySelectorAll<HTMLElement>(".question-list > .question-card")].map((card) => card.dataset.questionId);

afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });

describe("shared set order", () => {
  const mixed = [free[0], locked, free[1]];
  const setUrl = () => window.history.replaceState({}, "", `/banks/ib-sl?set=${encodeURIComponent(mixed.map((q) => q.id).join(","))}`);
  it("keeps the set's order for a member with the bank", async () => {
    const paid = [{ productId: "bank_ib_sl" as const, status: "active" as const, startsAt: "2026-01-01T00:00:00Z", expiresAt: null }];
    const questions = prepareQuestionsForDelivery(mixed, paid);
    setUrl();
    render(<QuestionExplorer questions={questions} bankSlug="ib-sl" access={{ authenticated: true, bankAccess: true, canExportPdf: true }} hydrateFromLocation />);
    await waitFor(() => expect(cardIds()).toHaveLength(3));
    expect(cardIds()).toEqual(mixed.map((q) => q.id));
  });
  it("keeps the set's order for a guest, with the locked question marked in place", async () => {
    const questions = prepareQuestionsForDelivery(mixed, []);
    setUrl();
    render(<QuestionExplorer questions={questions} bankSlug="ib-sl" access={{ authenticated: false, bankAccess: false, canExportPdf: false }} hydrateFromLocation />);
    await waitFor(() => expect(cardIds()).toHaveLength(3));
    expect(cardIds()).toEqual(mixed.map((q) => q.id));
    expect(screen.getByText("Paid plan required")).toBeInTheDocument();
  });
});

describe("returning from sign-in", () => {
  const paid = [{ productId: "bank_ib_sl" as const, status: "active" as const, startsAt: "2026-01-01T00:00:00Z", expiresAt: null }];
  it("does not take back a self-grade the account already holds, and drops the grade param from a shared set", async () => {
    const [question] = prepareQuestionsForDelivery([locked], paid);
    const bodies: Array<Record<string, unknown>> = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === "/api/study-state") { bodies.push(JSON.parse(String(init?.body))); return new Response("{}", { status: 200 }); }
      return Response.json({ expiresIn: 600, assets: [] });
    }));
    window.history.replaceState({}, "", `/banks/ib-sl?set=${encodeURIComponent(question.id)}&grade=${encodeURIComponent(`got:${question.id}`)}`);
    render(<QuestionExplorer questions={[question]} bankSlug="ib-sl" access={{ authenticated: true, bankAccess: true, canExportPdf: true }}
      studyState={{ savedIds: [], attemptedIds: [question.id], results: { [question.id]: { grade: "got", source: "self", stamp: "2026-12-06T10:00:00.123456+00:00" } } }} hydrateFromLocation />);
    await waitFor(() => expect(cardIds()).toHaveLength(1));
    await waitFor(() => expect(new URLSearchParams(window.location.search).has("grade")).toBe(false));
    expect(new URLSearchParams(window.location.search).has("set")).toBe(true);
    expect(bodies.filter((body) => body.action === "grade" || body.action === "ungrade")).toEqual([]);
  });
});

describe("Clear filters", () => {
  it("also switches To retry off", async () => {
    const paid = [{ productId: "bank_ib_sl" as const, status: "active" as const, startsAt: "2026-01-01T00:00:00Z", expiresAt: null }];
    const questions = prepareQuestionsForDelivery(bank.slice(0, 4), paid);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ expiresIn: 600, assets: [] })));
    window.history.replaceState({}, "", "/banks/ib-sl?retry=1");
    render(<QuestionExplorer questions={questions} bankSlug="ib-sl" access={{ authenticated: true, bankAccess: true, canExportPdf: true }} studyState={{ savedIds: [], attemptedIds: [], results: {} }} hydrateFromLocation />);
    const clear = (await screen.findAllByRole("button", { name: "Clear filters" }))[0];
    fireEvent.click(clear);
    await waitFor(() => expect(window.location.search).not.toContain("retry"));
  });
});
