import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QuestionExplorer } from "@/components/QuestionExplorer";
import { isPreviewQuestion, type AccessEntitlement } from "@/lib/access";
import { prepareQuestionsForDelivery } from "@/lib/question-delivery";
import { loadBankQuestions } from "@/lib/question-fixtures";

// Bank-page CLS (2026-12-09 audit): answer and explanation panels opened only after their fetch,
// outside the tap's 500 ms layout-shift grace window, so every card below shifted. They now open
// on the tap with a loading box, and close again if loading fails.

const access = { authenticated: true, bankAccess: true, canExportPdf: true };
const entitlement: AccessEntitlement[] = [{ productId: "bundle_all", status: "active", startsAt: "2026-01-01T00:00:00Z", expiresAt: null }];

function paidQuestion() {
  const question = loadBankQuestions("ib-sl").find((item) => !isPreviewQuestion("ib-sl", item.id) && item.markschemeImageCount > 0)!;
  return prepareQuestionsForDelivery([{ ...question, hasExplanation: true }], entitlement)[0];
}

const explanation = (questionId: string) => ({
  schemaVersion: 1, bank: "ib-sl", questionId, totalMarks: 2,
  parts: [{ label: "a", marks: 2, approach: "Differentiate term by term.", steps: [{ text: "So $f'(x) = 2x$.", math: "f'(x) = 2x", marks: ["A1"] }], answer: "$2x$", mistake: "Forgetting the constant rule." }],
});

/** Signing waits for `release`; `fail` answers it with a 503 instead. */
function gatedFetch(questionId: string, kind: "answer" | "explanation", fail = false) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === "/api/study-state") return new Response("{}", { status: 200 });
    if (url === "/api/assets/sign") {
      const body = JSON.parse(String(init?.body));
      if (body.requests.some((request: { kind: string }) => request.kind === kind)) {
        await gate;
        if (fail) return new Response("{}", { status: 503 });
      }
      return new Response(JSON.stringify({
        expiresIn: 600,
        assets: body.requests.map((request: { questionId: string; kind: string }) => ({
          ...request,
          urls: [request.kind === "explanation" ? `https://r2.example/explanations/ib-sl/${request.questionId}.json` : `https://assets.example/${request.questionId}-${request.kind}.webp`],
          ...(request.kind === "answer" ? { sizesPx: [[1000, 420]] } : {}),
        })),
      }), { status: 200 });
    }
    if (url.startsWith("https://r2.example/explanations/")) return new Response(JSON.stringify(explanation(questionId)), { status: 200 });
    return new Response("{}", { status: 404 });
  }));
  return () => release();
}

describe("QuestionExplorer reveal layout", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("opens the answer panel on the tap with a loading box, then shows the sized mark scheme", async () => {
    const question = paidQuestion();
    const release = gatedFetch(question.id, "answer");
    render(<QuestionExplorer questions={[question]} bankSlug="ib-sl" access={access} />);
    const card = document.querySelector(".question-card") as HTMLElement;

    fireEvent.click(within(card).getByRole("button", { name: "Show answer" }));
    const loading = card.querySelector(".answer-panel-loading") as HTMLElement;
    expect(loading).not.toBeNull();
    expect(within(loading).getByRole("status")).toHaveTextContent("Loading answer");
    expect(within(card).getByRole("button", { name: "Loading answer..." })).toHaveAttribute("aria-expanded", "true");

    release();
    expect(await within(card).findByRole("img", { name: "Official mark scheme page 1" })).toBeInTheDocument();
    expect(card.querySelector(".answer-panel-loading")).toBeNull();
    expect(within(card).getByRole("button", { name: "Hide answer" })).toHaveAttribute("aria-expanded", "true");
  });

  it("keeps the answer panel open with an inline retry when the answer cannot load", async () => {
    const question = paidQuestion();
    const release = gatedFetch(question.id, "answer", true);
    render(<QuestionExplorer questions={[question]} bankSlug="ib-sl" access={access} />);
    const card = document.querySelector(".question-card") as HTMLElement;

    fireEvent.click(within(card).getByRole("button", { name: "Show answer" }));
    expect(card.querySelector(".answer-panel-loading")).not.toBeNull();
    release();
    const alert = await within(card).findByRole("alert");
    // Same reserved box, now holding the error and its retry: a delayed failure moves nothing.
    expect(alert.closest(".answer-panel-loading .asset-placeholder")).not.toBeNull();
    expect(card.querySelectorAll(".answer-panel")).toHaveLength(1);
    expect(within(card).getByRole("button", { name: "Hide answer" })).toHaveAttribute("aria-expanded", "true");
    expect(within(card).getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("opens the explanation panel on the tap with a loading box", async () => {
    const question = paidQuestion();
    const release = gatedFetch(question.id, "explanation");
    render(<QuestionExplorer questions={[question]} bankSlug="ib-sl" access={access} />);
    const card = document.querySelector(".question-card") as HTMLElement;

    fireEvent.click(within(card).getByRole("button", { name: "Explanation" }));
    await waitFor(() => expect(card.querySelector(".explanation-panel.answer-panel-loading")).not.toBeNull());
    expect(within(card.querySelector(".explanation-panel") as HTMLElement).getByRole("status")).toHaveTextContent("Loading explanation");

    release();
    expect(await screen.findByText("Differentiate term by term.")).toBeInTheDocument();
    expect(card.querySelector(".answer-panel-loading")).toBeNull();
  });

  it("keeps the explanation panel open with an inline retry when the explanation cannot load", async () => {
    const question = paidQuestion();
    const release = gatedFetch(question.id, "explanation", true);
    render(<QuestionExplorer questions={[question]} bankSlug="ib-sl" access={access} />);
    const card = document.querySelector(".question-card") as HTMLElement;

    fireEvent.click(within(card).getByRole("button", { name: "Explanation" }));
    await waitFor(() => expect(card.querySelector(".explanation-panel")).not.toBeNull());
    release();
    const alert = await within(card).findByText("The explanation could not load. Try again.");
    expect(alert.closest(".explanation-panel .asset-placeholder")).not.toBeNull();
    expect(within(card).getByRole("button", { name: "Hide explanation" })).toHaveAttribute("aria-expanded", "true");
    expect(within(card).getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
