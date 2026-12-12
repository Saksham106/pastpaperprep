import { describe, expect, it } from "vitest";
import { isPreviewQuestion } from "@/lib/access";
import { loadBankExplorer } from "@/lib/bank-explorer";
import { FIRST_SCREEN_SIGN_LIMIT } from "@/lib/signed-assets";

describe("a member's first screen from the server", () => {
  // Guests' HTML lists free questions only (2026-12-12 review: 24 of 24 initial IB Chemistry rows were free), so the
  // paid rows a member sees first come from the server's ordering before the free-only filter.
  it("lists the paid questions among the first rows of the member view, never free ones", async () => {
    const explorer = (await loadBankExplorer("ib-sl"))!;
    expect(explorer.initialQuestions.every((question) => isPreviewQuestion("ib-sl", question.id))).toBe(true);
    expect(explorer.memberFirstScreenIds.length).toBeGreaterThan(0);
    expect(explorer.memberFirstScreenIds.length).toBeLessThanOrEqual(FIRST_SCREEN_SIGN_LIMIT);
    expect(explorer.memberFirstScreenIds.some((id) => isPreviewQuestion("ib-sl", id))).toBe(false);
    const memberOrder = explorer.routeMatches.slice(0, FIRST_SCREEN_SIGN_LIMIT).map((question) => question.id);
    expect(explorer.memberFirstScreenIds.every((id) => memberOrder.includes(id))).toBe(true);
  });
});
