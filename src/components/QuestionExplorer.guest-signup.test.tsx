import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const track = vi.hoisted(() => vi.fn());
vi.mock("@/lib/product-analytics", async (importOriginal) => ({ ...(await importOriginal<object>()), trackProductEvent: track }));

import { QuestionExplorer } from "@/components/QuestionExplorer";
import { isPreviewQuestion } from "@/lib/access";
import { prepareQuestionsForDelivery } from "@/lib/question-delivery";
import { loadBankQuestions } from "@/lib/question-fixtures";
import { freeAssetResponse, isFreeAssetRequest } from "../../test/free-asset-fetch";

const guest = { authenticated: false, bankAccess: false, canExportPdf: false };
const freeAccount = { authenticated: true, bankAccess: false, canExportPdf: false };
const state = { search: "", sort: "paper" as const, filters: {}, freeOnly: true, savedOnly: false, courseRoute: "all" as const, visible: 24 };

const bank = loadBankQuestions("igcse");
const freeQuestions = bank.filter((question) => isPreviewQuestion("igcse", question.id));
const paidQuestions = bank.filter((question) => !isPreviewQuestion("igcse", question.id));
const answered = freeQuestions.filter((question) => question.markschemeImageCount > 0 || question.solution);
const nextParam = (href: string | null) => new URLSearchParams(new URL(decodeURIComponent(new URL(href!, "https://x.test").searchParams.get("next")!), "https://x.test").search);

describe("free-account prompts for guests", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    window.history.replaceState({}, "", "/banks/igcse");
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (isFreeAssetRequest(input)) return freeAssetResponse(input);
      if (String(input) === "/api/assets/sign") {
        const body = JSON.parse(String(init?.body));
        return new Response(JSON.stringify({ expiresIn: 600, assets: body.requests.map((request: { questionId: string; kind: string }) => ({ ...request, urls: [`https://assets.example/${request.questionId}-${request.kind}.webp`] })) }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); track.mockClear(); });

  async function revealAnswers(count: number) {
    const buttons = screen.getAllByRole("button", { name: "Show answer" });
    for (const button of buttons.slice(0, count)) { fireEvent.click(button); await waitFor(() => expect(button).toHaveTextContent("Hide answer")); }
    return buttons;
  }

  it("shows the account card in the list, returning the guest to the question under it", async () => {
    const questions = prepareQuestionsForDelivery(freeQuestions.slice(0, 30), []);
    render(<QuestionExplorer questions={questions} bankSlug="igcse" access={guest} initialState={state} />);
    const card = (await screen.findAllByRole("complementary", { name: "Free account" }))[0];
    const signup = within(card).getByRole("link", { name: "Create free account" });
    expect(signup.getAttribute("href")).toMatch(/^\/login\?mode=sign-up&next=/);
    const resume = card.nextElementSibling?.getAttribute("data-question-id");
    expect(resume).toBeTruthy();
    expect(nextParam(signup.getAttribute("href")).get("focus")).toBe(resume);
    expect(within(card).getByRole("link", { name: "Sign in" }).getAttribute("href")).toMatch(/^\/login\?next=/);
  });

  it("never shows free-account prompts to someone signed in", async () => {
    render(<QuestionExplorer questions={prepareQuestionsForDelivery(answered.slice(0, 12), [])} bankSlug="igcse" access={freeAccount} initialState={state} />);
    await revealAnswers(4);
    expect(screen.queryByRole("complementary", { name: "Free account" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Free account" })).toBeNull();
  });

  it("shows the bar after the third answer check, linking back to that question, and keeps it closed once closed", async () => {
    const questions = prepareQuestionsForDelivery(answered.slice(0, 12), []);
    const { unmount } = render(<QuestionExplorer questions={questions} bankSlug="igcse" access={guest} initialState={state} />);
    const buttons = await revealAnswers(2);
    expect(screen.queryByRole("region", { name: "Free account" })).toBeNull();
    fireEvent.click(buttons[2]);
    const bar = await screen.findByRole("region", { name: "Free account" });
    const third = buttons[2].closest("article")!.getAttribute("data-question-id");
    expect(nextParam(within(bar).getByRole("link", { name: "Create free account" }).getAttribute("href")).get("focus")).toBe(third);
    expect(track).toHaveBeenCalledWith("signup_prompt_view", { bank: "igcse", placement: "reveal_bar" });

    fireEvent.click(within(bar).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("region", { name: "Free account" })).toBeNull();
    expect(track).toHaveBeenCalledWith("signup_prompt_dismiss", { bank: "igcse", placement: "reveal_bar" });
    unmount();

    render(<QuestionExplorer questions={questions} bankSlug="igcse" access={guest} initialState={state} />);
    await revealAnswers(4);
    expect(screen.queryByRole("region", { name: "Free account" })).toBeNull();
  });

  it("sends a guest from the 20-question gate back to the next free question", async () => {
    const questions = prepareQuestionsForDelivery(freeQuestions.slice(0, 30), []);
    render(<QuestionExplorer questions={questions} bankSlug="igcse" access={guest} initialState={state} />);
    const gateLink = (await screen.findAllByRole("link", { name: "Create free account" })).find((link) => link.closest(".free-question-gate-copy"))!;
    const listed = [...document.querySelectorAll("article[data-question-id]")].map((node) => node.getAttribute("data-question-id"));
    const resume = nextParam(gateLink.getAttribute("href")).get("focus");
    expect(resume).toBeTruthy();
    expect(listed).not.toContain(resume);
    expect(questions.map((question) => question.id)).toContain(resume);
  });

  it("returns a guest who tried to save a question to that question", async () => {
    render(<QuestionExplorer questions={prepareQuestionsForDelivery(freeQuestions.slice(0, 10), [])} bankSlug="igcse" access={guest} initialState={state} />);
    const saveButtons = await screen.findAllByRole("button", { name: /^Save question/ });
    fireEvent.click(saveButtons[1]);
    const dialog = await screen.findByRole("dialog");
    const params = nextParam(within(dialog).getByRole("link", { name: "Create free account" }).getAttribute("href"));
    expect(params.get("focus")).toBe(saveButtons[1].closest("article")!.getAttribute("data-question-id"));
    expect(params.get("save")).toBe(params.get("focus"));
  });

  it("returns a guest from the gate in a mixed free and paid list to the free list, not a deep paid page", async () => {
    window.history.replaceState({}, "", "/banks/igcse?free=0");
    const questions = prepareQuestionsForDelivery([...paidQuestions.slice(0, 300), ...freeQuestions.slice(0, 30)], []);
    render(<QuestionExplorer questions={questions} bankSlug="igcse" access={guest} initialState={{ ...state, freeOnly: false }} hydrateFromLocation />);
    const gateLink = (await screen.findAllByRole("link", { name: "Create free account" })).find((link) => link.closest(".free-question-gate-copy"))!;
    const params = nextParam(gateLink.getAttribute("href"));
    expect(params.get("free")).toBe("1");
    expect(params.get("page")).toBeNull(); // the 21st free question is on the free list's first page
    expect(freeQuestions.slice(0, 30).map((question) => question.id)).toContain(params.get("focus"));
  });

  it("hides the bar when a filter takes its question off the list, and brings it back on the next check", async () => {
    const third = answered[2];
    const others = answered.filter((question) => question.year !== third.year).slice(0, 6);
    const questions = prepareQuestionsForDelivery([...answered.slice(0, 3), ...others], []);
    render(<QuestionExplorer questions={questions} bankSlug="igcse" access={guest} initialState={state} />);
    await revealAnswers(3);
    await screen.findByRole("region", { name: "Free account" });
    fireEvent.click(screen.getByRole("checkbox", { name: `Years: ${others[0].year}` }));
    await waitFor(() => expect(document.querySelector(`[data-question-id="${CSS.escape(third.id)}"]`)).toBeNull());
    expect(screen.queryByRole("region", { name: "Free account" })).toBeNull();
    const [next] = screen.getAllByRole("button", { name: "Show answer" });
    fireEvent.click(next);
    const bar = await screen.findByRole("region", { name: "Free account" });
    expect(nextParam(within(bar).getByRole("link", { name: "Create free account" }).getAttribute("href")).get("focus")).toBe(next.closest("article")!.getAttribute("data-question-id"));
  });
});
