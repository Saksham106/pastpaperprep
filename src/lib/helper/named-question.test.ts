import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { resolveNamedQuestion } from "./named-question";
import { fullPaperHrefs, fullPaperQuestionHref } from "@/lib/paper-question-links";
import { getWholePaperSummaries } from "@/lib/whole-paper-archive";
import { ASK_PREFIX } from "./question-reference";

const user = (text: string) => ({ role: "user" as const, text });
const pepper = (text: string) => ({ role: "assistant" as const, text });
// The message from the 2026-12-04 trace that started this: a paying student on the IB Physics HL bank.
const TRACE = "in this question 2026may paper 2 question 3 tz1  part a can I say a gaseous atom absorbs a photon with a corresponding energy equal to the energy between the energy levels";

describe("resolveNamedQuestion (real bank data)", () => {
  it("attaches the exact question the student named on the bank page", async () => {
    const found = await resolveNamedQuestion({ messages: [user(TRACE)], page: "/banks/ib-physics-hl" });
    expect(found).toEqual({
      kind: "attach", bank: "ib-physics-hl", bankTitle: expect.stringContaining("Physics"), questionId: "2026-may-tz1-hl-p2-q3", number: 3, label: "2026 May · Paper 2 · TZ1 · Question 3",
      focusPath: "/banks/ib-physics-hl?year=2026&session=May&paper=2&zone=TZ1&focus=2026-may-tz1-hl-p2-q3", onScreen: false,
    });
  });

  it("knows it's already on screen when the student just revealed it", async () => {
    const found = await resolveNamedQuestion({ messages: [user(TRACE)], page: "/banks/ib-physics-hl", recent: { bank: "ib-physics-hl", questionId: "2026-may-tz1-hl-p2-q3" } });
    expect(found).toMatchObject({ kind: "attach", questionId: "2026-may-tz1-hl-p2-q3", onScreen: true });
  });

  it("asks for the time zone when it's left out, then uses the answer", async () => {
    const first = user("2026 may paper 2 question 3 can I say the electron absorbs a photon");
    const asked = await resolveNamedQuestion({ messages: [first], page: "/banks/ib-physics-hl" });
    expect(asked).toEqual({ kind: "ask", reply: `${ASK_PREFIX} which time zone is it: TZ1, TZ2 or TZ3?` });
    const reply = asked?.kind === "ask" ? asked.reply : "";
    const found = await resolveNamedQuestion({ messages: [first, pepper(reply), user("tz1")], page: "/banks/ib-physics-hl" });
    expect(found).toMatchObject({ kind: "attach", questionId: "2026-may-tz1-hl-p2-q3" });
  });

  it("doesn't ask when the question on screen is one of the candidates", async () => {
    const found = await resolveNamedQuestion({ messages: [user("2026 may paper 2 question 3, can I say this?")], page: "/banks/ib-physics-hl", recent: { bank: "ib-physics-hl", questionId: "2026-may-tz2-hl-p2-q3" } });
    expect(found).toMatchObject({ kind: "attach", questionId: "2026-may-tz2-hl-p2-q3", onScreen: true });
  });

  it("answers 'this question' with the one the student was just on", async () => {
    const found = await resolveNamedQuestion({ messages: [user("can I say the photon energy matches the gap?")], page: "/banks/ib-physics-hl", recent: { bank: "ib-physics-hl", questionId: "2026-may-tz1-hl-p2-q3" } });
    expect(found).toMatchObject({ kind: "attach", questionId: "2026-may-tz1-hl-p2-q3", onScreen: true });
  });

  it("finds Cambridge questions by their code", async () => {
    const found = await resolveNamedQuestion({ messages: [user("0580/42/M/J/24 question 2, would this get the mark?")], page: "/banks/igcse" });
    expect(found).toMatchObject({ kind: "attach", bank: "igcse", questionId: expect.stringMatching(/^0580-2024-.*42-q2$/), label: "2024 May/June · Paper 42 · Question 2" });
  });

  it("links the question in its free full past paper", async () => {
    const summaries = getWholePaperSummaries("ib-physics-hl");
    if (!summaries.length) return; // The paper archive manifest isn't in this checkout.
    expect(fullPaperQuestionHref(fullPaperHrefs(summaries), "2026-may-tz1-hl-p2-q3", 3)).toMatch(/^\/past-papers\/[a-z0-9-]+\/[a-z0-9-]+#q3$/);
  });

  it("leaves everything else to the model", async () => {
    expect(await resolveNamedQuestion({ messages: [user("explain the photoelectric effect")], page: "/banks/ib-physics-hl", recent: { bank: "ib-physics-hl", questionId: "2026-may-tz1-hl-p2-q3" } })).toBeNull();
    // Not on a bank page and nothing recent: no bank to look in.
    expect(await resolveNamedQuestion({ messages: [user(TRACE)], page: "/dashboard" })).toBeNull();
    // A recent question from another bank's page doesn't count here.
    expect(await resolveNamedQuestion({ messages: [user("can I say this?")], page: "/banks/igcse", recent: { bank: "ib-physics-hl", questionId: "2026-may-tz1-hl-p2-q3" } })).toBeNull();
  });
});
