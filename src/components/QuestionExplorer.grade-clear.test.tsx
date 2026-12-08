import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QuestionExplorer } from "@/components/QuestionExplorer";
import { isPreviewQuestion, type AccessEntitlement } from "@/lib/access";
import { prepareQuestionsForDelivery } from "@/lib/question-delivery";
import { loadBankQuestions } from "@/lib/question-fixtures";
import type { QuestionResult } from "@/lib/practice-results";

const access = { authenticated: true, bankAccess: true, canExportPdf: true };
const entitlement: AccessEntitlement[] = [{ productId: "bundle_all", status: "active", startsAt: "2026-01-01T00:00:00Z", expiresAt: null }];
const [question] = prepareQuestionsForDelivery(
  [loadBankQuestions("ib-sl").find((item) => !isPreviewQuestion("ib-sl", item.id) && item.markschemeImageCount > 0)!],
  entitlement,
);

const STAMP = "2026-12-06T10:00:00.123456+00:00";

function stubFetch(ungrade: { status: number; result?: QuestionResult | null }, graded?: QuestionResult) {
  const studyBodies: Array<Record<string, unknown>> = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === "/api/study-state") {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      studyBodies.push(body);
      if (body.action === "ungrade") return new Response(JSON.stringify({ saved: false, attempted: true, result: ungrade.result ?? null }), { status: ungrade.status });
      if (body.action === "grade") return new Response(JSON.stringify({ saved: false, attempted: true, result: graded ?? { grade: body.grade, source: "self" } }), { status: 200 });
      return new Response("{}", { status: 200 });
    }
    if (url === "/api/assets/sign") {
      const body = JSON.parse(String(init?.body)) as { requests: Array<{ questionId: string; kind: string }> };
      return new Response(JSON.stringify({
        expiresIn: 600,
        assets: body.requests.map((request) => request.kind === "answer"
          ? { ...request, urls: [], mcqAnswer: { answers: ["B"], note: null } }
          : { ...request, urls: [`https://assets.example/${request.questionId}-${request.kind}.webp`] }),
      }), { status: 200 });
    }
    return new Response("{}", { status: 404 });
  }));
  return studyBodies;
}

async function openGrades(result: QuestionResult) {
  render(<QuestionExplorer questions={[question]} bankSlug="ib-sl" access={access} studyState={{ savedIds: [], attemptedIds: [question.id], results: { [question.id]: result } }} />);
  const card = document.querySelector(".question-card") as HTMLElement;
  fireEvent.click(within(card).getByRole("button", { name: "Show answer" }));
  return { card, group: await screen.findByRole("group", { name: /Did you get it right\?/ }) };
}

describe("QuestionExplorer: taking back a grade", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("clears your own pick when you tap it again, and the card falls back to the result before it", async () => {
    const bodies = stubFetch({ status: 200, result: { grade: "missed", source: "self" } });
    const { card, group } = await openGrades({ grade: "partly", source: "self", stamp: STAMP });
    const partly = within(group).getByRole("button", { name: "Partly" });
    expect(partly).toHaveAttribute("aria-pressed", "true");
    expect(partly).toHaveAttribute("title", "Tap again to clear");
    fireEvent.click(partly);
    await waitFor(() => expect(within(group).getByRole("button", { name: "No" })).toHaveAttribute("aria-pressed", "true"));
    expect(partly).toHaveAttribute("aria-pressed", "false");
    expect(within(card).getByText("Wrong")).toBeInTheDocument();
    expect(bodies).toContainEqual({ bank: "ib-sl", questionId: question.id, action: "ungrade", grade: "partly", stamp: STAMP });
  });

  it("shows Practised once the only pick is cleared", async () => {
    stubFetch({ status: 200, result: null });
    const { card, group } = await openGrades({ grade: "got", source: "self", stamp: STAMP });
    fireEvent.click(within(group).getByRole("button", { name: "Yes" }));
    await waitFor(() => expect(within(card).queryByText("Right")).not.toBeInTheDocument());
    expect(within(group).getAllByRole("button").every((button) => button.getAttribute("aria-pressed") === "false")).toBe(true);
    expect(within(card).getByText("Practised")).toBeInTheDocument();
  });

  it("keeps the pick when the server can't clear it", async () => {
    stubFetch({ status: 503 });
    const { group } = await openGrades({ grade: "partly", source: "self", stamp: STAMP });
    fireEvent.click(within(group).getByRole("button", { name: "Partly" }));
    await waitFor(() => expect(within(group).getByRole("button", { name: "Partly" })).toHaveAttribute("aria-pressed", "true"));
    expect(await screen.findByText("That result couldn't be changed. Try again.")).toBeInTheDocument();
  });

  it("shows the newer pick instead when another tab changed it (the server kept it)", async () => {
    const newer = { grade: "got", source: "self", stamp: "2026-12-07T09:00:00.5+00:00" } as const;
    stubFetch({ status: 200, result: newer });
    const { card, group } = await openGrades({ grade: "missed", source: "self", stamp: STAMP });
    fireEvent.click(within(group).getByRole("button", { name: "No" }));
    await waitFor(() => expect(within(group).getByRole("button", { name: "Yes" })).toHaveAttribute("aria-pressed", "true"));
    expect(within(card).getByText("Right")).toBeInTheDocument();
  });

  it("keeps the saved row's stamp after a pick, so tapping it again can clear it", async () => {
    const bodies = stubFetch({ status: 200, result: null }, { grade: "got", source: "self", stamp: STAMP });
    const { group } = await openGrades({ grade: "missed", source: "self", stamp: "2026-12-01T08:00:00+00:00" });
    fireEvent.click(within(group).getByRole("button", { name: "Yes" }));
    await waitFor(() => expect(bodies).toContainEqual({ bank: "ib-sl", questionId: question.id, action: "grade", grade: "got" }));
    await waitFor(() => expect(within(group).getByRole("button", { name: "Yes" })).not.toBeDisabled());
    fireEvent.click(within(group).getByRole("button", { name: "Yes" }));
    await waitFor(() => expect(bodies).toContainEqual({ bank: "ib-sl", questionId: question.id, action: "ungrade", grade: "got", stamp: STAMP }));
  });

  it("leaves a Pepper mark alone when its pill is tapped", async () => {
    const bodies = stubFetch({ status: 200 });
    const { group } = await openGrades({ grade: "got", source: "pepper", earned: 1, available: 1 });
    const yes = within(group).getByRole("button", { name: "Yes" });
    expect(yes).toHaveAttribute("title", "From Pepper's marking");
    fireEvent.click(yes);
    expect(yes).toHaveAttribute("aria-pressed", "true");
    expect(bodies.filter((body) => body.action === "ungrade" || body.action === "grade")).toEqual([]);
  });
});
