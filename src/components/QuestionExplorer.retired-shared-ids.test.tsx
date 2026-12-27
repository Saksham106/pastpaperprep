import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QuestionExplorer } from "@/components/QuestionExplorer";
import { prepareQuestionsForDelivery } from "@/lib/question-delivery";
import { loadBankQuestions } from "@/lib/question-fixtures";
import { toPublicQuestionMetadata } from "@/lib/question-index";
import { freeAssetResponse, isFreeAssetRequest } from "../../test/free-asset-fetch";

type AliasModule = typeof import("@/lib/question-id-aliases");
const RETIRED = "m26-math-aasl-p1-c-q3";
const LIVE = "2026-may-p1-tz3-q3";
const paid = [{ productId: "bank_ib_sl" as const, status: "active" as const, startsAt: "2026-01-01T00:00:00Z", expiresAt: null }];
const bank = loadBankQuestions("ib-sl");
const live = bank.find((question) => question.id === LIVE)!;
const others = bank.filter((question) => question.id !== LIVE).slice(0, 2);
const questions = prepareQuestionsForDelivery([...others, live], paid);
const [first, second] = others.map((question) => question.id);
const INDEX_URL = "/bank-index/ib-sl.v1-test.json";

const cardIds = () => [...document.querySelectorAll<HTMLElement>(".question-list > .question-card")].map((card) => card.dataset.questionId);
const setParam = () => new URLSearchParams(window.location.search).get("set");
const isPending = () => document.querySelector(".explorer-results")!.classList.contains("is-set-pending");
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });

/** Answers each load of the retired-id map in turn (the last answer repeats) and counts them. */
function mockAliasMap(...answers: Array<() => Promise<AliasModule>>) {
  const load = vi.fn(() => answers[Math.min(load.mock.calls.length, answers.length) - 1]());
  vi.doMock("@/lib/question-id-aliases", load);
  return load;
}
const realMap = () => vi.importActual<AliasModule>("@/lib/question-id-aliases");

function openSet(ids: string[], indexUrl?: string) {
  window.history.replaceState({}, "", `/banks/ib-sl?set=${encodeURIComponent(ids.join(","))}`);
  render(<QuestionExplorer questions={indexUrl ? questions.slice(0, 1) : questions} bankSlug="ib-sl" indexUrl={indexUrl} access={{ authenticated: true, bankAccess: true, canExportPdf: true }} hydrateFromLocation />);
}

describe("shared links with retired question ids", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === INDEX_URL) return Response.json({ version: 1, bank: "ib-sl", questions: [...others, live].map(toPublicQuestionMetadata) });
      if (isFreeAssetRequest(input)) return freeAssetResponse(input);
      const { requests = [] } = JSON.parse(String(init?.body)) as { requests?: Array<{ questionId: string; kind: string }> };
      return Response.json({ expiresIn: 600, assets: requests.map((request) => ({ ...request, urls: [`https://assets.example/${request.questionId}-${request.kind}.webp`] })) });
    }));
  });
  afterEach(() => {
    vi.doUnmock("@/lib/question-id-aliases");
    vi.unstubAllGlobals();
    window.history.replaceState({}, "", "/");
  });

  it("shows the current question for a retired id, in the set's order", async () => {
    mockAliasMap(realMap);
    openSet([second, RETIRED, first]);
    await waitFor(() => expect(cardIds()).toEqual([second, LIVE, first]));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows one card, in the first one's place, when a link holds a retired id and its current id", async () => {
    mockAliasMap(realMap);
    openSet([RETIRED, first, LIVE]);
    await waitFor(() => expect(cardIds()).toEqual([LIVE, first]));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("still says a question is gone when its id is neither current nor retired", async () => {
    const load = mockAliasMap(realMap);
    openSet([first, RETIRED, "missing-id"]);
    expect(await screen.findByRole("alert")).toHaveTextContent("1 shared question is no longer available.");
    expect(cardIds()).toEqual([]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("stays pending, without the notice and with ?set= in the address, until the map arrives", async () => {
    let arrive!: () => void;
    const arrived = new Promise<void>((resolve) => { arrive = resolve; });
    const load = mockAliasMap(async () => { await arrived; return realMap(); });
    openSet([first, RETIRED]);
    await waitFor(() => expect(load).toHaveBeenCalled());
    await settle();
    expect(screen.getByText("Shared question set")).toBeInTheDocument();
    expect(isPending()).toBe(true);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(setParam()).toBe(`${first},${RETIRED}`);

    arrive();
    await waitFor(() => expect(cardIds()).toEqual([first, LIVE]));
    expect(isPending()).toBe(false);
    expect(setParam()).toBe(`${first},${RETIRED}`);
  });

  it("offers a retry when the map can't load, without saying the questions are gone", async () => {
    const load = mockAliasMap(async () => { throw new Error("Failed to load chunk"); }, realMap);
    openSet([first, RETIRED]);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This question set could not load.");
    expect(alert).not.toHaveTextContent("no longer available");
    expect(screen.getByText("Shared question set")).toBeInTheDocument();
    expect(setParam()).toBe(`${first},${RETIRED}`);
    expect(load).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(cardIds()).toEqual([first, LIVE]));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("never loads the map for a link with only current ids, even before the bank index is in", async () => {
    const load = mockAliasMap(realMap);
    openSet([second, LIVE, first], INDEX_URL);
    await waitFor(() => expect(cardIds()).toEqual([second, LIVE, first]));
    await settle();
    expect(load).not.toHaveBeenCalled();
  });
});
