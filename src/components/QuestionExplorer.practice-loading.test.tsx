import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QuestionExplorer } from "@/components/QuestionExplorer";
import { loadBankQuestions } from "@/lib/question-fixtures";
import { isPreviewQuestion } from "@/lib/access";
import { toPublicQuestionMetadata } from "@/lib/question-index";
import { clearMemberCaches } from "@/lib/member-session-cache";
import { setSessionHint } from "@/lib/supabase/auth-cookie";

const paid = { authenticated: true, bankAccess: true, canExportPdf: true };
const questions = loadBankQuestions("igcse").filter((q) => !isPreviewQuestion(q.bankSlug, q.id)).slice(0, 3);
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
function deferred() { let resolve!: (r: Response) => void; const promise = new Promise<Response>((r) => { resolve = r; }); return { promise, resolve }; }
function signed(init: RequestInit | undefined) {
  const { requests } = JSON.parse(String(init?.body));
  return response({ expiresIn: 600, assets: requests.map((r: object) => ({ ...r, urls: ["https://assets.example/q.webp"], details: { summary: "s", accessibleText: "s", solution: "s", sourceQuestionUrl: null, sourceMarkSchemeUrl: null } })) });
}
const unseenState = { search: "", sort: "paper" as const, filters: {}, freeOnly: false, savedOnly: false, unseenOnly: true, courseRoute: "all" as const, visible: 24 };
const count = () => screen.getByText(/^\d+ questions?$/).textContent;

describe("QuestionExplorer practised list loading", () => {
  beforeEach(() => { clearMemberCaches(); document.cookie = "sb-practice-auth-token=A; path=/"; setSessionHint(true); window.history.replaceState({}, "", "/banks/igcse"); });
  afterEach(() => { cleanup(); document.cookie = "sb-practice-auth-token=; Max-Age=0; path=/"; setSessionHint(false); clearMemberCaches(); vi.unstubAllGlobals(); });

  it("lists nothing under 'Not practised yet' when the practised list fails, and offers Retry", async () => {
    let calls = 0;
    const fetcher = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      if (String(url) !== "/member") return signed(init);
      calls += 1;
      return calls === 1
        ? response({ access: paid, studyState: { savedIds: [], attemptedIds: [] }, studyStateUnavailable: true })
        : response({ access: paid, studyState: { savedIds: [], attemptedIds: [questions[0].id] } });
    });
    vi.stubGlobal("fetch", fetcher);
    render(<QuestionExplorer questions={questions} bankSlug="igcse" access={paid} bootstrapUrl="/member" initialState={unseenState} />);
    const retry = await screen.findByRole("button", { name: "Retry" });
    expect(count()).toBe("0 questions");
    fireEvent.click(retry);
    await waitFor(() => expect(count()).toBe(`${questions.length - 1} questions`));
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("holds the unseen list until the practised list arrives, instead of showing every row as new", async () => {
    const late = deferred();
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => String(url) === "/member" ? late.promise : signed(init)));
    render(<QuestionExplorer questions={questions} bankSlug="igcse" access={paid} bootstrapUrl="/member" initialState={unseenState} />);
    expect(count()).toBe("0 questions");
    await act(async () => late.resolve(response({ access: paid, studyState: { savedIds: [], attemptedIds: [questions[1].id] } })));
    await waitFor(() => expect(count()).toBe(`${questions.length - 1} questions`));
  });

  it("keeps a reveal saved before a slower practised list arrives", async () => {
    const late = deferred();
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      if (String(url) === "/member") return late.promise;
      if (String(url) === "/api/study-state") return response({ attempted: true });
      return signed(init);
    }));
    render(<QuestionExplorer questions={questions.slice(0, 1)} bankSlug="igcse" access={paid} bootstrapUrl="/member" />);
    fireEvent.click(await screen.findByRole("button", { name: "Show answer" }));
    await screen.findByText("Practised");
    // The member read started before the reveal, so it doesn't list it.
    await act(async () => late.resolve(response({ access: paid, studyState: { savedIds: [], attemptedIds: [] } })));
    expect(screen.getByText("Practised")).toBeTruthy();
  });

  it("shows no topic counts when the full question index fails to load", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      if (String(url) === "/member") return response({ access: paid, studyState: { savedIds: [], attemptedIds: [questions[0].id] } });
      if (String(url).includes("/index")) return response({}, 503);
      return signed(init);
    }));
    render(<QuestionExplorer questions={questions} bankSlug="igcse" access={paid} bootstrapUrl="/member" indexUrl="/index.json" />);
    await screen.findByRole("button", { name: "Retry question index" });
    expect(screen.queryByTitle(/practised$/)).toBeNull();
  });

  it("shows no topic progress while a retried index is still loading, so the first questions can't read as a finished topic", async () => {
    const all = loadBankQuestions("igcse");
    const topic = questions[0].primaryTopic;
    const inTopic = all.filter((q) => q.primaryTopic === topic);
    expect(inTopic.length).toBeGreaterThan(1);
    const retried = deferred();
    let indexCalls = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      if (String(url) === "/member") return response({ access: paid, studyState: { savedIds: [], attemptedIds: [questions[0].id] } });
      if (String(url).includes("/index")) { indexCalls += 1; return indexCalls === 1 ? response({}, 503) : retried.promise; }
      return signed(init);
    }));
    render(<QuestionExplorer questions={[questions[0]]} bankSlug="igcse" access={paid} bootstrapUrl="/member" indexUrl="/index.json" />);
    fireEvent.click(await screen.findByRole("button", { name: "Retry question index" }));
    await waitFor(() => expect(indexCalls).toBe(2));
    expect(screen.queryByTitle(/practised$/)).toBeNull();
    await act(async () => retried.resolve(response({ version: 1, bank: "igcse", questions: inTopic.map(toPublicQuestionMetadata) })));
    await waitFor(() => expect(screen.getByTitle(`1 of ${inTopic.length} practised`)).toBeTruthy());
  });
});
