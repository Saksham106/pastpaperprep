import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const track = vi.hoisted(() => vi.fn());
vi.mock("@/lib/product-analytics", async (importOriginal) => ({ ...(await importOriginal<object>()), trackProductEvent: track }));
// A two-question set limit keeps the test small: five picked questions split into 2 + 2 + 1.
vi.mock("@/lib/export-limits", async (importOriginal) => ({ ...(await importOriginal<object>()), MAX_PDF_QUESTIONS: 2, LARGE_PDF_QUESTIONS: 99 }));

import { QuestionExplorer } from "@/components/QuestionExplorer";
import { prepareQuestionsForDelivery } from "@/lib/question-delivery";
import { loadBankQuestions } from "@/lib/question-fixtures";

const fullAccess = { authenticated: true, bankAccess: true, canExportPdf: true };
const paid = [{ productId: "bank_ib_sl" as const, status: "active" as const, startsAt: "2026-01-01T00:00:00Z", expiresAt: null }];
type Split = { bank: string; name: string; contentMode: string; parts: string[][]; operationId: string; source?: { id: string; revision: number } };

/** Scripted /api/worksheets/split responses, in order; the last one repeats. */
function stubFetch(splits: Split[], responses: Array<{ status: number; error?: string }> = [{ status: 201 }], saved?: { id: string; ids: string[] }) {
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url === "/api/worksheets" && method === "GET") return Response.json({ worksheets: [] });
    if (url === "/api/worksheets/split") {
      const body = JSON.parse(String(init?.body)) as Split;
      splits.push(body);
      const scripted = responses[Math.min(splits.length - 1, responses.length - 1)];
      if (scripted.status >= 400) return Response.json({ error: scripted.error ?? "Worksheets could not be saved" }, { status: scripted.status });
      const count = body.parts.length;
      return Response.json({ worksheets: body.parts.map((questionIds, index) => ({ id: index === 0 && body.source ? body.source.id : `wk-${index + 1}`, bank_slug: "ib-sl", title: `${body.name.trim()} (${index + 1} of ${count})`, question_ids: questionIds, content_mode: body.contentMode, revision: index === 0 && body.source ? body.source.revision + 1 : 1 })) }, { status: 201 });
    }
    if (url.startsWith("/api/worksheets/") && method === "GET" && saved) return Response.json({ worksheet: { id: saved.id, bank_slug: "ib-sl", title: "Big set", question_ids: saved.ids, content_mode: "questions", revision: 3 } });
    if (url === "/api/study-state") return new Response("{}", { status: 200 });
    return Response.json({ expiresIn: 600, assets: [] });
  }));
}

function pickFive() {
  const questions = prepareQuestionsForDelivery(loadBankQuestions("ib-sl").slice(0, 8), paid);
  window.history.replaceState({}, "", "/banks/ib-sl");
  render(<QuestionExplorer questions={questions} bankSlug="ib-sl" access={fullAccess} />);
  const boxes = screen.getAllByRole("checkbox", { name: /add question/i });
  for (const box of boxes.slice(0, 5)) fireEvent.click(box);
  fireEvent.click(screen.getByRole("button", { name: "Save PDF (5 selected)" }));
  const dialog = screen.getByRole("dialog", { name: /save 5 questions as 3 sets/i });
  fireEvent.change(within(dialog).getByRole("textbox", { name: "PDF name" }), { target: { value: "Mixed revision" } });
  return { dialog, questions };
}

function openEditedSet(splits: Split[], responses?: Array<{ status: number; error?: string }>) {
  const questions = prepareQuestionsForDelivery(loadBankQuestions("ib-sl").slice(0, 4), paid);
  const ids = [questions[0].id, questions[1].id];
  stubFetch(splits, responses, { id: "wk-big", ids });
  window.history.replaceState({}, "", "/banks/ib-sl?worksheet=wk-big&mode=edit");
  render(<QuestionExplorer questions={questions} bankSlug="ib-sl" access={fullAccess} />);
  return { questions, ids };
}
async function growPastLimit(questions: ReturnType<typeof prepareQuestionsForDelivery>) {
  await waitFor(() => expect(screen.getByRole("textbox", { name: "Worksheet name" })).toHaveValue("Big set"));
  fireEvent.click(screen.getByRole("button", { name: "+ Add questions" }));
  fireEvent.click(screen.getAllByRole("checkbox", { name: /add question/i })[2]);
  fireEvent.click(screen.getByRole("button", { name: "Done adding" }));
  return questions[2].id;
}

describe("QuestionExplorer split into sets", () => {
  afterEach(() => { vi.unstubAllGlobals(); track.mockClear(); });

  it("offers to split a selection bigger than one set and saves even sets in one request", async () => {
    const splits: Split[] = [];
    stubFetch(splits);
    const { dialog } = pickFive();
    expect(within(dialog).getByText(/split these into 3 sets of 2, 2 and 1/i)).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Download PDF without saving" })).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Save 3 sets" }));
    await waitFor(() => expect(screen.getByText("Saved “Mixed revision” as 3 sets in My Worksheets")).toBeInTheDocument());
    expect(splits).toHaveLength(1);
    expect(splits[0].parts.map((part) => part.length)).toEqual([2, 2, 1]);
    expect(new Set(splits[0].parts.flat()).size).toBe(5);
    expect(splits[0].name).toBe("Mixed revision");
    expect(splits[0]).not.toHaveProperty("source");
    expect(screen.getByRole("link", { name: "Open" })).toHaveAttribute("href", "/banks/ib-sl?worksheet=wk-1");
    expect(track).toHaveBeenCalledWith("worksheet_split_save", expect.objectContaining({ questionCount: 5, sets: 3, source: "save_dialog" }));
  });

  it("keeps everything as it was after a failure and retries the same operation", async () => {
    const splits: Split[] = [];
    stubFetch(splits, [{ status: 503 }, { status: 201 }]);
    const { dialog } = pickFive();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save 3 sets" }));
    expect(await within(dialog).findByText("Worksheets could not be saved")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: /save 5 questions as 3 sets/i })).toBe(dialog);
    expect(within(dialog).getByRole("textbox", { name: "PDF name" })).toHaveValue("Mixed revision");

    fireEvent.click(within(dialog).getByRole("button", { name: "Save 3 sets" }));
    await waitFor(() => expect(screen.getByText("Saved “Mixed revision” as 3 sets in My Worksheets")).toBeInTheDocument());
    expect(splits).toHaveLength(2);
    expect(splits[1].operationId).toBe(splits[0].operationId);
    expect(splits[1].parts).toEqual(splits[0].parts);
  });

  it("asks before splitting an edited set and sends it as part 1 at its loaded revision", async () => {
    const splits: Split[] = [];
    const { questions, ids } = openEditedSet(splits);
    const added = await growPastLimit(questions);
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    const prompt = screen.getByRole("dialog", { name: "Split into 2 sets?" });
    expect(splits).toHaveLength(0);
    fireEvent.click(within(prompt).getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByRole("dialog", { name: "Split into 2 sets?" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Split into 2 sets?" })).getByRole("button", { name: "Split into 2 sets" }));
    await waitFor(() => expect(splits).toHaveLength(1));
    expect(splits[0]).toEqual(expect.objectContaining({ name: "Big set", parts: [ids, [added]], source: { id: "wk-big", revision: 3 } }));
    expect(await screen.findByText("Saved as 2 sets. The other one is in My Worksheets.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Worksheet name" })).toHaveValue("Big set (1 of 2)");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("keeps the prompt, the draft and the unsaved warning when the edited set changed elsewhere", async () => {
    const splits: Split[] = [];
    const { questions } = openEditedSet(splits, [{ status: 409, error: "Worksheet changed elsewhere; reload before saving" }]);
    await growPastLimit(questions);
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    const prompt = screen.getByRole("dialog", { name: "Split into 2 sets?" });
    fireEvent.click(within(prompt).getByRole("button", { name: "Split into 2 sets" }));
    expect(await within(prompt).findByText("Worksheet changed elsewhere; reload before saving")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Split into 2 sets?" })).toBe(prompt);

    fireEvent.click(within(prompt).getByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("textbox", { name: "Worksheet name" })).toHaveValue("Big set");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    expect(document.querySelectorAll(".worksheet-edit-list li")).toHaveLength(3);
  });
});
