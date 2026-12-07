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
    expect(asked).toEqual({ kind: "ask", reply: `${ASK_PREFIX} which time zone is it: TZ1, TZ2 or TZ3?`, options: ["TZ1", "TZ2", "TZ3"] });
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

  it("follows the syllabus code to its own subject, never another bank's question", async () => {
    // Physics 0625 is a release-gated bank: off, nothing attaches (not the Maths question on screen).
    const named = [user("0625/42/M/J/24 Q5 can I say the current is 2 A?")];
    expect(await resolveNamedQuestion({ messages: named, page: "/banks/igcse" })).toBeNull();
    vi.stubEnv("PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS", "true");
    vi.stubEnv("PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED", "true");
    try {
      const found = await resolveNamedQuestion({ messages: named, page: "/banks/igcse", recent: { bank: "igcse", questionId: "0580-2024-june-42-q5" } });
      expect(found).toMatchObject({ kind: "attach", bank: "igcse-physics-0625", questionId: expect.stringMatching(/^0625-2024-.*42-q5$/), onScreen: false });
    } finally {
      vi.unstubAllEnvs();
    }
    // A published bank by its code, asked from a page with no bank at all.
    expect(await resolveNamedQuestion({ messages: [user("0606 s24 p12 q3")], page: "/dashboard" })).toMatchObject({ kind: "attach", bank: "igcse-additional", questionId: expect.stringMatching(/^0606-2024-.*12-q3$/) });
  });

  it("keeps the student's reference through several clarifying questions", async () => {
    const first = user("2024 paper 2 question 3");
    const session = await resolveNamedQuestion({ messages: [first], page: "/banks/ib-physics-hl" });
    expect(session).toEqual({ kind: "ask", reply: `${ASK_PREFIX} which session is it: May or November?`, options: ["May", "November"] });
    const askSession = pepper(session?.kind === "ask" ? session.reply : "");
    const zone = await resolveNamedQuestion({ messages: [first, askSession, user("May")], page: "/banks/ib-physics-hl" });
    expect(zone).toMatchObject({ kind: "ask", reply: expect.stringContaining("which time zone") });
    const askZone = pepper(zone?.kind === "ask" ? zone.reply : "");
    const found = await resolveNamedQuestion({ messages: [first, askSession, user("May"), askZone, user("TZ1")], page: "/banks/ib-physics-hl" });
    expect(found).toMatchObject({ kind: "attach", questionId: "2024-may-tz1-hl-p2-q3" });
    // An answer that isn't one of the options leaves it to the model.
    expect(await resolveNamedQuestion({ messages: [first, askSession, user("not sure")], page: "/banks/ib-physics-hl" })).toBeNull();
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

describe("this question, with several on screen", () => {
  const ids = ["2026-may-tz1-hl-p2-q3", "2026-may-tz1-hl-p2-q4"];
  it("offers the questions on screen as cards", async () => {
    const found = await resolveNamedQuestion({ messages: [user("how do I do this question?")], page: "/banks/ib-physics-hl", visible: ids });
    expect(found).toEqual({ kind: "choose", reply: expect.stringContaining("Which one"), options: [
      { bank: "ib-physics-hl", questionId: ids[0], label: "2026 May · Paper 2 · TZ1 · Question 3" },
      { bank: "ib-physics-hl", questionId: ids[1], label: "2026 May · Paper 2 · TZ1 · Question 4" },
    ] });
  });

  it("attaches the only one on screen, and leaves a question they just worked on in charge", async () => {
    expect(await resolveNamedQuestion({ messages: [user("help with this question")], page: "/banks/ib-physics-hl", visible: ids.slice(0, 1) })).toMatchObject({ kind: "attach", questionId: ids[0], onScreen: true });
    expect(await resolveNamedQuestion({ messages: [user("help with this question")], page: "/banks/ib-physics-hl", visible: ids, recent: { bank: "ib-physics-hl", questionId: ids[1] } })).toMatchObject({ kind: "attach", questionId: ids[1] });
  });

  it("attaches a tapped card by its label", async () => {
    const found = await resolveNamedQuestion({ messages: [user("help with this question"), pepper("Which one do you mean?"), user("2026 May · Paper 2 · TZ1 · Question 4")], page: "/banks/ib-physics-hl" });
    expect(found).toMatchObject({ kind: "attach", questionId: ids[1] });
  });

  it("ignores on-screen questions when the student isn't pointing at one", async () => {
    expect(await resolveNamedQuestion({ messages: [user("what's on paper 2?")], page: "/banks/ib-physics-hl", visible: ids })).toBeNull();
  });
});
