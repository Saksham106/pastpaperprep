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
type Write = { method: string; url: string; body: { name: string; questionIds: string[]; revision?: number } };

function stubFetch(writes: Write[], { failPost = 0, saved }: { failPost?: number; saved?: { id: string; ids: string[] } } = {}) {
  let posts = 0;
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url === "/api/worksheets" && method === "GET") return Response.json({ worksheets: [] });
    if (url.startsWith("/api/worksheets")) {
      if (method === "GET" && saved) return Response.json({ worksheet: { id: saved.id, bank_slug: "ib-sl", title: "Big set", question_ids: saved.ids, content_mode: "questions", revision: 3 } });
      const body = JSON.parse(String(init?.body));
      writes.push({ method, url, body });
      if (method === "POST" && ++posts === failPost) return Response.json({ error: "Worksheet could not be saved" }, { status: 503 });
      const id = method === "PATCH" ? saved!.id : `wk-${writes.length}`;
      return Response.json({ worksheet: { id, bank_slug: "ib-sl", title: body.name.trim(), question_ids: body.questionIds, content_mode: body.contentMode, revision: 4 } }, { status: method === "POST" ? 201 : 200 });
    }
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

describe("QuestionExplorer split into sets", () => {
  afterEach(() => { vi.unstubAllGlobals(); track.mockClear(); });

  it("offers to split a selection bigger than one set and saves even sets in order", async () => {
    const writes: Write[] = [];
    stubFetch(writes);
    const { dialog } = pickFive();
    expect(within(dialog).getByText(/split these into 3 sets of 2, 2 and 1/i)).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Download PDF without saving" })).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Save 3 sets" }));
    await waitFor(() => expect(screen.getByText("Saved “Mixed revision” as 3 sets in My Worksheets")).toBeInTheDocument());
    expect(writes.map((write) => [write.method, write.body.name, write.body.questionIds.length])).toEqual([
      ["POST", "Mixed revision (1 of 3)", 2], ["POST", "Mixed revision (2 of 3)", 2], ["POST", "Mixed revision (3 of 3)", 1],
    ]);
    expect(new Set(writes.flatMap((write) => write.body.questionIds)).size).toBe(5);
    expect(screen.getByRole("link", { name: "Open" })).toHaveAttribute("href", "/banks/ib-sl?worksheet=wk-1");
    expect(track).toHaveBeenCalledWith("worksheet_split_save", expect.objectContaining({ questionCount: 5, sets: 3, source: "save_dialog" }));
  });

  it("keeps only the unsaved questions selected when a later set fails", async () => {
    const writes: Write[] = [];
    stubFetch(writes, { failPost: 2 });
    const { dialog } = pickFive();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save 3 sets" }));
    expect(await within(dialog).findByText(/saved 1 of 3 sets to my worksheets/i)).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: /save 3 questions as 2 sets/i })).toBe(dialog);
    const firstSaved = writes[0].body.questionIds;
    fireEvent.click(within(dialog).getByRole("button", { name: "Save 2 sets" }));
    await waitFor(() => expect(screen.getByText("Saved “Mixed revision” as 2 sets in My Worksheets")).toBeInTheDocument());
    const retried = writes.slice(2).flatMap((write) => write.body.questionIds);
    expect(retried).toHaveLength(3);
    expect(retried.some((id) => firstSaved.includes(id))).toBe(false);
  });

  it("asks before splitting an edited set, creating the new sets before updating this one", async () => {
    const questions = prepareQuestionsForDelivery(loadBankQuestions("ib-sl").slice(0, 4), paid);
    const ids = [questions[0].id, questions[1].id];
    const writes: Write[] = [];
    stubFetch(writes, { saved: { id: "wk-big", ids } });
    window.history.replaceState({}, "", "/banks/ib-sl?worksheet=wk-big&mode=edit");
    render(<QuestionExplorer questions={questions} bankSlug="ib-sl" access={fullAccess} />);
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Worksheet name" })).toHaveValue("Big set"));
    fireEvent.click(screen.getByRole("button", { name: "+ Add questions" }));
    fireEvent.click(screen.getAllByRole("checkbox", { name: /add question/i })[2]);
    fireEvent.click(screen.getByRole("button", { name: "Done adding" }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    const prompt = screen.getByRole("dialog", { name: "Split into 2 sets?" });
    expect(writes).toHaveLength(0);
    fireEvent.click(within(prompt).getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByRole("dialog", { name: "Split into 2 sets?" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Split into 2 sets?" })).getByRole("button", { name: "Split into 2 sets" }));
    await waitFor(() => expect(writes).toHaveLength(2));
    expect(writes.map((write) => [write.method, write.url, write.body.name, write.body.questionIds])).toEqual([
      ["POST", "/api/worksheets", "Big set (2 of 2)", [questions[2].id]],
      ["PATCH", "/api/worksheets/wk-big", "Big set (1 of 2)", ids],
    ]);
    expect(writes[1].body.revision).toBe(3);
    expect(await screen.findByText("Saved as 2 sets. The other one is in My Worksheets.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Worksheet name" })).toHaveValue("Big set (1 of 2)");
  });
});
