import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QuestionExplorer } from "@/components/QuestionExplorer";
import { isPreviewQuestion } from "@/lib/access";
import { prepareQuestionsForDelivery } from "@/lib/question-delivery";
import { loadBankQuestions } from "@/lib/question-fixtures";
import { freeAssetResponse, isFreeAssetRequest } from "../../test/free-asset-fetch";

const questions = prepareQuestionsForDelivery(loadBankQuestions("igcse").slice(0, 200), []);
// A year with questions but none of them free: "free only" plus this year is the common dead end.
const paidYear = [...new Set(questions.map((question) => question.year))]
  .find((year) => questions.some((q) => q.year === year) && !questions.some((q) => q.year === year && isPreviewQuestion("igcse", q.id)))!;

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, "", "/banks/igcse");
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => isFreeAssetRequest(input) ? freeAssetResponse(input) : new Response("{}", { status: 200 })));
});
afterEach(() => vi.unstubAllGlobals());

it("offers the matching paid questions when free-only filters leave nothing", async () => {
  expect(paidYear).toBeDefined();
  const matching = questions.filter((question) => question.year === paidYear).length;
  render(<QuestionExplorer questions={questions} bankSlug="igcse" access={{ authenticated: false, bankAccess: false, canExportPdf: false }}
    initialState={{ search: "", sort: "paper", filters: { years: [String(paidYear)] }, freeOnly: true, savedOnly: false, courseRoute: "all", visible: 24 }} />);
  expect(await screen.findByText("No free questions match these filters.")).toBeInTheDocument();
  expect(screen.getByText(new RegExp(`^${matching.toLocaleString("en-US")} questions? outside the free years match`))).toBeInTheDocument();
  // The conversion moment: the plan that holds them, tracked as its own placement.
  expect(screen.getByRole("link", { name: /^Unlock (it|them)$/ })).toHaveAttribute("href", "/pricing?product=bank_igcse&from=empty_results");
  fireEvent.click(screen.getByRole("button", { name: /^Preview (it|them)$/ }));
  expect(screen.queryByText("No free questions match these filters.")).toBeNull();
  expect(screen.getByRole("checkbox", { name: "Free questions only" })).not.toBeChecked();
});
