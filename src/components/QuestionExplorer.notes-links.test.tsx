import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QuestionExplorer } from "@/components/QuestionExplorer";
import { loadBankQuestions } from "@/lib/question-fixtures";
import { prepareQuestionsForDelivery } from "@/lib/question-delivery";

const fullAccess = { authenticated: true, bankAccess: true, canExportPdf: true };
const entitlements = [{ productId: "bank_ib_sl" as const, status: "active" as const, startsAt: "2026-01-01T00:00:00Z", expiresAt: null }];

describe("QuestionExplorer notes links", () => {
  afterEach(() => vi.unstubAllGlobals());
  const questions = () => prepareQuestionsForDelivery(loadBankQuestions("ib-sl").filter((q) => q.subtopics.length).slice(0, 3), entitlements);

  it("links a card to the lesson for its first subtopic that has one", () => {
    const list = questions();
    const name = list[0].subtopics[0];
    render(<QuestionExplorer questions={list.slice(0, 1)} bankSlug="ib-sl" access={fullAccess} notesLinks={{ [name]: { href: "/revision-notes/ib-math-aa/calculus/5-16-x", label: "Lesson X" } }} />);
    expect(screen.getByRole("link", { name: "Learn this topic" })).toHaveAttribute("href", "/revision-notes/ib-math-aa/calculus/5-16-x");
  });

  it("shows no notes link when no lookup is passed (course unpublished) or no subtopic matches", () => {
    const list = questions();
    const view = render(<QuestionExplorer questions={list.slice(0, 1)} bankSlug="ib-sl" access={fullAccess} />);
    expect(screen.queryByRole("link", { name: "Learn this topic" })).not.toBeInTheDocument();
    view.unmount();
    render(<QuestionExplorer questions={list.slice(0, 1)} bankSlug="ib-sl" access={fullAccess} notesLinks={{ "Not a subtopic": { href: "/x", label: "x" } }} />);
    expect(screen.queryByRole("link", { name: "Learn this topic" })).not.toBeInTheDocument();
  });

  it("links a question tagged 1.11 and 5.15 to the first item that has a written lesson", () => {
    const [question] = questions();
    const tagged = { ...question, officialItems: ["1.11", "5.15"] };
    render(<QuestionExplorer questions={[tagged]} bankSlug="ib-sl" access={fullAccess} notesLinks={{
      "5.15": { href: "/revision-notes/ib-math-aa/calculus/5-15-x", label: "Lesson 5.15" },
      [question.subtopics[0]]: { href: "/group-fallback", label: "Group" },
    }} />);
    expect(screen.getByRole("link", { name: "Learn this topic" })).toHaveAttribute("href", "/revision-notes/ib-math-aa/calculus/5-15-x");
  });

  it("prefers the earlier item when both have lessons, and falls back to the group when no item does", () => {
    const [question] = questions();
    const links = { "1.11": { href: "/one", label: "1.11" }, "5.15": { href: "/five", label: "5.15" } };
    const first = render(<QuestionExplorer questions={[{ ...question, officialItems: ["1.11", "5.15"] }]} bankSlug="ib-sl" access={fullAccess} notesLinks={links} />);
    expect(screen.getByRole("link", { name: "Learn this topic" })).toHaveAttribute("href", "/one");
    first.unmount();
    render(<QuestionExplorer questions={[{ ...question, officialItems: ["3.3"] }]} bankSlug="ib-sl" access={fullAccess} notesLinks={{ [question.subtopics[0]]: { href: "/group-fallback", label: "Group" } }} />);
    expect(screen.getByRole("link", { name: "Learn this topic" })).toHaveAttribute("href", "/group-fallback");
  });

  it("links a 0580 question to its section's lesson by official code (the explanation's Revise link uses the same lookup)", () => {
    const igcseAccess = [{ productId: "bank_igcse" as const, status: "active" as const, startsAt: "2026-01-01T00:00:00Z", expiresAt: null }];
    const [question] = prepareQuestionsForDelivery(loadBankQuestions("igcse").filter((q) => q.officialCodeRefs?.includes("current_2025:C1.1")).slice(0, 1), igcseAccess);
    expect(question).toBeDefined();
    render(<QuestionExplorer questions={[question]} bankSlug="igcse" access={fullAccess} notesLinks={{ "current_2025:C1.1": { href: "/revision-notes/igcse-maths-0580/number/1-1-types-of-number", label: "Types of number" } }} />);
    expect(screen.getByRole("link", { name: "Learn this topic" })).toHaveAttribute("href", "/revision-notes/igcse-maths-0580/number/1-1-types-of-number");
  });
});

describe("QuestionExplorer notes card and answer revise strip", () => {
  afterEach(() => { vi.unstubAllGlobals(); window.sessionStorage.clear(); });
  const list = () => prepareQuestionsForDelivery(loadBankQuestions("ib-sl").filter((q) => q.subtopics.length).slice(0, 1), entitlements);
  const state = (subtopics: string[]) => ({ search: "", sort: "paper" as const, filters: { subtopics }, freeOnly: false, savedOnly: false, courseRoute: "all" as const, visible: 24 });

  it("shows the picked subtopic's lessons above the questions and hides them for the session when closed", async () => {
    const [question] = list();
    const name = question.subtopics[0];
    const notesCard = { courseHref: "/revision-notes/ib-math-aa", courseName: "IB Maths AA", lessons: [{ href: "/l/1", item: "2.6", title: "Quadratics", minutes: 18 }], subtopics: { [name]: [0] }, topics: {} };
    const view = render(<QuestionExplorer questions={[question]} bankSlug="ib-sl" access={fullAccess} initialState={state([name])} notesLinks={{ [name]: { href: "/l/1", label: "Quadratics" } }} notesCard={notesCard} notesTone="math" />);
    const card = screen.getByRole("region", { name: "Revise this topic" });
    expect(card).toHaveAttribute("data-subject-tone", "math");
    expect(screen.getByRole("link", { name: /2\.6\s*Quadratics\s*18 min/ })).toHaveAttribute("href", "/l/1");
    screen.getByRole("button", { name: "Hide revision notes" }).click();
    expect(await screen.findByText("Learn this topic")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Revise this topic" })).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem("ppp-notes-card-hidden:ib-sl")).toBe("1");
    expect(document.activeElement).toHaveClass("results-heading");
    view.unmount();
    render(<QuestionExplorer questions={[question]} bankSlug="ib-sl" access={fullAccess} initialState={state([name])} notesCard={notesCard} />);
    expect(screen.queryByRole("region", { name: "Revise this topic" })).not.toBeInTheDocument();
  });

  it("shows no card without notes or without a topic choice", () => {
    const [question] = list();
    const notesCard = { courseHref: "/n", courseName: "Course", lessons: [{ href: "/l/1", item: "2.6", title: "Quadratics", minutes: 18 }], subtopics: { [question.subtopics[0]]: [0] }, topics: {} };
    const view = render(<QuestionExplorer questions={[question]} bankSlug="ib-sl" access={fullAccess} initialState={state([question.subtopics[0]])} />);
    expect(screen.queryByRole("region", { name: "Revise this topic" })).not.toBeInTheDocument();
    view.unmount();
    render(<QuestionExplorer questions={[question]} bankSlug="ib-sl" access={fullAccess} initialState={state([])} notesCard={notesCard} />);
    expect(screen.queryByRole("region", { name: "Revise this topic" })).not.toBeInTheDocument();
  });
});
