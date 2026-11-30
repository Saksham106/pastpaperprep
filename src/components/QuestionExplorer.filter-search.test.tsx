import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import physicsRuntime from "@/data/production/a-level-physics-9702.json";
import cbseRuntime from "@/data/production/cbse-10-science.json";
import { QuestionExplorer } from "@/components/QuestionExplorer";
import { loadBankQuestions } from "@/lib/question-fixtures";
import { normalizeBankQuestions } from "@/lib/questions";
import { prepareQuestionsForDelivery } from "@/lib/question-delivery";

const fullAccess = { authenticated: true, bankAccess: true, canExportPdf: true };
const search = () => screen.getByRole("searchbox", { name: "Search filters" });
const type = (value: string) => fireEvent.change(search(), { target: { value } });
const params = () => new URLSearchParams(window.location.search);

async function renderIgcse() {
  window.history.replaceState({}, "", "/banks/igcse");
  const bank = loadBankQuestions("igcse");
  const ratio = bank.find((question) => question.subtopics.includes("1.11 Ratio and proportion"))!;
  const others = bank.filter((question) => question.id !== ratio.id && question.year !== ratio.year).slice(0, 6);
  const questions = prepareQuestionsForDelivery([ratio, ...others], [{ productId: "bank_igcse", status: "active", startsAt: "2026-01-01T00:00:00Z", expiresAt: null }]);
  render(<QuestionExplorer questions={questions} bankSlug="igcse" access={fullAccess} hydrateFromLocation />);
  // Wait until the page has read its URL state, as a student's first click would.
  await waitFor(() => expect(params().get("route")).toBe("extended"));
  return { ratio, otherYear: String(others[0].year) };
}

describe("QuestionExplorer filter search", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ expiresIn: 600, assets: [] }), { status: 200, headers: { "content-type": "application/json" } })));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.replaceState({}, "", "/banks/ib-sl");
  });

  it("narrows topics, subtopics and years, showing a collapsed subtopic under its parent topic", async () => {
    const { ratio } = await renderIgcse();
    // Collapsed: no subtopic checkboxes until "Show all subtopics".
    expect(screen.getByRole("button", { name: "Show all subtopics" })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Subtopics: Ratio and proportion" })).not.toBeInTheDocument();

    type("RATIO");
    const subtopics = screen.getByRole("group", { name: "Subtopics" });
    const number = within(subtopics).getByRole("group", { name: "Number" });
    expect(within(number).getByRole("checkbox", { name: "Subtopics: Ratio and proportion" })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Topics: Number" })).not.toBeInTheDocument();
    // Word starts win: "ratio" doesn't also list Mensuration or The four operations.
    expect(screen.queryByRole("checkbox", { name: "Topics: Mensuration" })).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Subtopics: The four operations" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Years" })).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Saved questions only" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /more filters/i })).not.toBeInTheDocument();
    expect(screen.getByText(/^\d+ matching filters?$/)).toHaveAttribute("role", "status");

    // Official codes the label doesn't show (E1.11) and years both match.
    type("e1.11");
    expect(screen.getByRole("checkbox", { name: "Subtopics: Ratio and proportion" })).toBeInTheDocument();
    type(String(ratio.year));
    expect(within(screen.getByRole("group", { name: "Years" })).getByRole("checkbox", { name: `Years: ${ratio.year}` })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Subtopics" })).not.toBeInTheDocument();
    type("algebra");
    expect(screen.getByRole("checkbox", { name: "Topics: Algebra and graphs" })).toBeInTheDocument();
  });

  it("ticks a filtered match like the full list, keeps earlier selections, and clearing restores the panel", async () => {
    const { ratio, otherYear } = await renderIgcse();
    fireEvent.click(screen.getByRole("checkbox", { name: `Years: ${otherYear}` }));

    type("ratio");
    const match = screen.getByRole("checkbox", { name: "Subtopics: Ratio and proportion" });
    fireEvent.click(match);
    expect(match).toBeChecked();
    await waitFor(() => expect(params().getAll("subtopic")).toEqual(["1.11 Ratio and proportion"]));
    expect(params().getAll("year")).toEqual([otherYear]);

    fireEvent.click(screen.getByRole("button", { name: "Clear filter search" }));
    expect(search()).toHaveValue("");
    expect(search()).toHaveFocus();
    // Normal panel again, still collapsed, with both selections kept and the ticked subtopic visible.
    expect(screen.getByRole("button", { name: "Show all subtopics" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Subtopics: Ratio and proportion" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: `Years: ${otherYear}` })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: `Years: ${ratio.year}` })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Saved questions only" })).toBeInTheDocument();
  });

  it("keeps the expanded subtopic list expanded after a search, and Escape clears the box", async () => {
    await renderIgcse();
    fireEvent.click(screen.getByRole("button", { name: "Show all subtopics" }));
    type("sets");
    expect(screen.queryByRole("button", { name: "Hide subtopics" })).not.toBeInTheDocument();
    fireEvent.keyDown(search(), { key: "Escape" });
    expect(search()).toHaveValue("");
    expect(screen.getByRole("button", { name: "Hide subtopics" })).toBeInTheDocument();
  });

  it("in the mobile filter sheet, Escape clears the search before it closes the sheet", async () => {
    await renderIgcse();
    fireEvent.click(screen.getByRole("button", { name: /^filters/i }));
    expect(screen.getByRole("dialog", { name: "Filters" })).toBeInTheDocument();
    type("ratio");
    fireEvent.keyDown(search(), { key: "Escape" });
    expect(search()).toHaveValue("");
    expect(screen.getByRole("dialog", { name: "Filters" })).toBeInTheDocument();
    fireEvent.keyDown(search(), { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Filters" })).not.toBeInTheDocument();
  });

  it("shows a short empty state with a way back", async () => {
    await renderIgcse();
    type("zzzz");
    expect(screen.getByText("No filters match “zzzz”.")).toBeInTheDocument();
    expect(screen.getByText("No matching filters")).toHaveAttribute("aria-live", "polite");
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(search()).toHaveValue("");
    expect(screen.getByRole("group", { name: "Topics" })).toBeInTheDocument();
  });

  it("groups A Level and CBSE subtopic matches under their parent topics", () => {
    const physics = normalizeBankQuestions("a-level-physics-9702", physicsRuntime.questions as unknown as Array<Record<string, unknown>>);
    const { unmount } = render(<QuestionExplorer questions={physics} bankSlug="a-level-physics-9702" access={fullAccess} />);
    type("kirchhoff");
    const physicsGroups = within(screen.getByRole("group", { name: "Subtopics" })).getAllByRole("group");
    expect(physicsGroups.length).toBeGreaterThan(0);
    expect(within(physicsGroups[0]).getAllByRole("checkbox")[0]).toHaveAccessibleName(/Subtopics: .*Kirchhoff/i);
    unmount();

    const science = normalizeBankQuestions("cbse-10-science", cbseRuntime.questions as unknown as Array<Record<string, unknown>>);
    render(<QuestionExplorer questions={science} bankSlug="cbse-10-science" access={fullAccess} />);
    type("refraction");
    const subtopics = screen.getByRole("group", { name: "Subtopics" });
    const parent = within(subtopics).getAllByRole("group")[0];
    expect(parent).toHaveAccessibleName(/light/i);
    expect(within(parent).getByRole("checkbox", { name: "Subtopics: Refraction of Light" })).toBeInTheDocument();
  });
});
