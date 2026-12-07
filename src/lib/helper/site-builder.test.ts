import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { BuilderQuestion } from "@/lib/builder-topics";
import { parseBuilderState } from "@/lib/builder-url";
import { runSiteAgent } from "@/lib/helper/site-agent";
import { buildTopicIndex, selectionMatcher } from "@/lib/builder-topics";
import { deriveCourseRoute, matchesCourseRoute } from "@/lib/course-route";
import { allocatePerUnit, loadBuilderQuestions, planPracticeSet, type Unit } from "@/lib/helper/site-builder";
import { reconcileDraft } from "@/lib/paper-draft";
import { buildPracticeSetTool, siteDestinations, type SiteData } from "@/lib/helper/site-tools";

// The real IGCSE Maths public index (written by `npm run generate:bank-index`, which pretest runs).
let questions: BuilderQuestion[];
beforeAll(async () => {
  questions = (await loadBuilderQuestions("igcse"))!;
});

const base = {
  index: {
    version: 2 as const,
    subjects: [{ bank: "igcse", name: "IGCSE Maths 0580", qualification: "igcse" as const, practiceHref: "/banks/igcse?free=1", questionCount: 4174, papersHref: null, paperCount: 0, terms: ["igcse", "maths", "0580"] }],
    topics: [],
  },
  papers: { version: 2 as const, papers: [] },
  facets: { version: 2 as const, banks: {} },
  pages: [],
};
const DATA: SiteData = { ...base, destinations: siteDestinations(base) };
const algebra = { bank: "igcse", topics: ["Algebra and graphs"], subtopics: [], year_from: "2022", year_to: "2024", route: "extended", paper: "", size_kind: "questions", size_amount: 10 };
const context = (canBuild = true, navigations = 0) => ({ data: DATA, navigations, canBuild: () => canBuild, builderQuestions: async () => questions, seed: () => 42 });

describe("planPracticeSet (the paper builder's own logic)", () => {
  it("builds the set the builder will show from the link, reproducibly", () => {
    const input = { bank: "igcse" as const, topics: ["Algebra and graphs"], subtopics: [], yearFrom: 2022, yearTo: 2024, route: "extended" as const, size: { kind: "questions" as const, amount: 10 }, seed: 42 };
    const first = planPracticeSet(questions, input, "IGCSE Maths 0580");
    const again = planPracticeSet(questions, input, "IGCSE Maths 0580");
    expect(first).toEqual(again);
    expect(first).toMatchObject({ ok: true, questions: 10, years: [expect.any(Number), expect.any(Number)] });
    if (!first.ok) return;
    expect(first.years[0]).toBeGreaterThanOrEqual(2022);
    expect(first.years[1]).toBeLessThanOrEqual(2024);
    const state = parseBuilderState(new URL(first.path, "https://x").searchParams);
    expect(state).toMatchObject({ bank: "igcse", route: "extended", from: 2022, to: 2024, selection: ["t:Algebra and graphs"], target: { kind: "questions", amount: 10 }, seed: 42 });
    // The exact questions travel in the link, so the builder shows this set and these marks.
    expect(state.ids).toHaveLength(10);
    const byId = new Map(questions.map((question) => [question.id, question]));
    expect(state.ids.reduce((sum, id) => sum + (byId.get(id)?.marks ?? 0), 0)).toBe(first.marks);
    expect(state.ids.every((id) => byId.get(id)?.primaryTopic === "Algebra and graphs")).toBe(true);
    expect(first.label).toMatch(/^10 questions · Algebra and graphs · 2022–2024 · \d+ marks$/);
  });

  it("lets a subtopic narrow its own topic, as the builder does", () => {
    const set = planPracticeSet(questions, { bank: "igcse", topics: ["Number"], subtopics: ["Numerical indices"], yearFrom: 2017, yearTo: 2019, route: "extended", size: { kind: "questions", amount: 5 }, seed: 9 }, "IGCSE Maths 0580");
    expect(set.ok).toBe(true);
    if (!set.ok) return;
    const state = parseBuilderState(new URL(set.path, "https://x").searchParams);
    expect(state.selection.some((key) => key.startsWith("t:"))).toBe(false);
    const byId = new Map(questions.map((question) => [question.id, question]));
    expect(state.ids.every((id) => (byId.get(id)?.subtopics ?? []).some((label) => /indices/i.test(label)))).toBe(true);
    expect(set.label).not.toMatch(/Number,/);
  });

  it("builds a one-paper mock by marks", () => {
    const mock = planPracticeSet(questions, { bank: "igcse", topics: [], subtopics: [], yearFrom: 2024, yearTo: 2024, route: "extended", paper: 2, size: { kind: "marks", amount: 70 }, seed: 7 }, "IGCSE Maths 0580");
    expect(mock).toMatchObject({ ok: true, marks: 70, papers: [2] });
    if (mock.ok) expect(new URL(mock.path, "https://x").searchParams.get("papers")).toBe("2m70");
  });

  it("refuses an impossible target instead of underfilling", () => {
    const short = planPracticeSet(questions, { bank: "igcse", topics: ["Statistics"], subtopics: [], yearFrom: 2024, yearTo: 2024, route: "all", size: { kind: "questions", amount: 50 }, seed: 7 }, "IGCSE Maths 0580");
    expect(short).toMatchObject({ ok: false, error: expect.stringMatching(/^Only \d+ matching questions/) });
  });

  it("refuses topics the builder doesn't have, listing the real ones", () => {
    const unknown = planPracticeSet(questions, { bank: "igcse", topics: ["Quantum gravity"], subtopics: [], route: "all", size: { kind: "questions", amount: 5 }, seed: 1 }, "IGCSE Maths 0580");
    expect(unknown).toMatchObject({ ok: false, error: expect.stringContaining("Quantum gravity") });
    if (!unknown.ok) expect(unknown.error).toContain("Algebra and graphs");
  });

  it("keeps sets within the builder's limits", () => {
    expect(planPracticeSet(questions, { bank: "igcse", topics: [], subtopics: [], route: "all", size: { kind: "questions", amount: 51 }, seed: 1 }, "x").ok).toBe(false);
    expect(planPracticeSet(questions, { bank: "igcse", topics: [], subtopics: [], route: "all", size: { kind: "marks", amount: 201 }, seed: 1 }, "x").ok).toBe(false);
    expect(planPracticeSet(questions, { bank: "igcse", topics: [], subtopics: [], route: "extended", paper: 1, size: { kind: "marks", amount: 20 }, seed: 1 }, "x")).toMatchObject({ ok: false, error: expect.stringContaining("no Paper 1") });
  });
});

describe("planPracticeSet with bank-page names and per-unit counts", () => {
  const byId = () => new Map(questions.map((question) => [question.id, question]));
  const keyword: Record<string, RegExp> = { "3D trigonometry": /trigonometry|3d/i, "Circle theorems": /circle/i, Surds: /surd/i };
  const about = (question: BuilderQuestion | undefined, name: string) => [...(question?.subtopics ?? []), question?.primaryTopic ?? ""].some((label) => keyword[name].test(label));

  it("accepts a subtopic name from the bank page that the builder files under another label", () => {
    for (const name of ["3D trigonometry", "Circle theorems", "Surds"]) {
      const set = planPracticeSet(questions, { bank: "igcse", topics: [], subtopics: [name], route: "all", size: { kind: "questions", amount: 5 }, seed: 3 }, "IGCSE Maths 0580");
      expect(set, name).toMatchObject({ ok: true, questions: 5 });
      if (!set.ok) continue;
      const ids = parseBuilderState(new URL(set.path, "https://x").searchParams).ids;
      const lookup = byId();
      expect(ids.every((id) => about(lookup.get(id), name)), name).toBe(true);
      expect(set.label).toContain(name);
    }
  });

  it("opens in the builder as exactly the set Pepper describes (review of #625: Circle theorems lost two questions)", () => {
    const lookup = byId();
    for (const [name, seed] of [["Circle theorems", 3], ["Circle theorems", 11], ["Surds", 7], ["3D trigonometry", 5]] as const) {
      const set = planPracticeSet(questions, { bank: "igcse", topics: [], subtopics: [name], route: "all", size: { kind: "questions", amount: 5 }, seed }, "IGCSE Maths 0580");
      expect(set, name).toMatchObject({ ok: true });
      if (!set.ok) continue;
      // What the builder page does with the link on load (PaperBuilder: route and years, topic filters, reconcile).
      const state = parseBuilderState(new URL(set.path, "https://x").searchParams);
      const index = buildTopicIndex(questions, "igcse");
      const match = selectionMatcher(index, new Set(state.selection), "main");
      const pool = questions.filter((question) => (state.route === "all" || matchesCourseRoute(deriveCourseRoute("igcse", question.paper), state.route)) && match(question.id));
      const shown = reconcileDraft(state.ids, pool, state.target, state.seed ?? 0, false);
      expect(new Set(shown.ids), `${name} ${seed}`).toEqual(new Set(state.ids));
      expect(shown.totalMarks, `${name} ${seed}`).toBe(set.marks);
      expect(set.label).toContain(`${set.marks} marks`);
      expect(shown.ids.every((id) => about(lookup.get(id), name)), `${name} ${seed}`).toBe(true);
    }
  });

  it("shares questions out jointly, so the order units are named in never decides", () => {
    const q = (id: string, marks: number) => ({ id, marks, paper: 2, year: 2024 }) as BuilderQuestion;
    const pool = [q("both", 3), q("a-only", 3)];
    const a: Unit = { label: "Circle theorems", keys: [], match: () => true };
    const b: Unit = { label: "Angles and polygons", keys: [], match: (question) => question.id === "both" };
    for (const units of [[a, b], [b, a]]) {
      for (const kind of ["questions", "marks"] as const) {
        const result = allocatePerUnit(units, pool, kind, kind === "questions" ? 1 : 3, 1);
        expect(result, `${units[0].label} first, ${kind}`).toMatchObject({ ok: true });
        if (result.ok) expect(new Set(result.draft.ids)).toEqual(new Set(["both", "a-only"]));
      }
    }
    // A real shortage is still reported, naming the unit that runs short.
    expect(allocatePerUnit([a, b], pool, "questions", 2, 1)).toMatchObject({ ok: false });
  });

  it("takes N from each listed unit in one set", () => {
    const units = ["Circle theorems", "Surds", "3D trigonometry"];
    const set = planPracticeSet(questions, { bank: "igcse", topics: [], subtopics: units, route: "all", size: { kind: "questions", amount: 12 }, perUnit: 4, seed: 5 }, "IGCSE Maths 0580");
    expect(set).toMatchObject({ ok: true, questions: 12 });
    if (!set.ok) return;
    const ids = parseBuilderState(new URL(set.path, "https://x").searchParams).ids;
    expect(new Set(ids).size).toBe(12);
    const lookup = byId();
    for (const unit of units) {
      expect(ids.filter((id) => about(lookup.get(id), unit)).length, unit).toBeGreaterThanOrEqual(4);
    }
  });

  it("refuses per-unit counts that don't fit", () => {
    const input = { bank: "igcse" as const, topics: [], route: "all" as const, size: { kind: "questions" as const, amount: 5 }, seed: 1 };
    expect(planPracticeSet(questions, { ...input, subtopics: ["Surds"], perUnit: 5 }, "x").ok).toBe(false);
    expect(planPracticeSet(questions, { ...input, subtopics: ["Surds", "Circle theorems"], perUnit: 30 }, "x").ok).toBe(false);
    expect(planPracticeSet(questions, { ...input, subtopics: ["Surds", "Circle theorems"], paper: 2, perUnit: 3 }, "x").ok).toBe(false);
  });

  it("lists real subtopic names when one is unknown", () => {
    const set = planPracticeSet(questions, { bank: "igcse", topics: [], subtopics: ["Stem-and-leaf wizardry"], route: "all", size: { kind: "questions", amount: 5 }, seed: 1 }, "x");
    expect(set).toMatchObject({ ok: false, error: expect.stringContaining("Stem-and-leaf wizardry") });
  });
});

describe("build_practice_set tool", () => {
  it("opens the built set in the paper builder", async () => {
    const outcome = await buildPracticeSetTool(context(), algebra);
    expect(outcome.isError).toBeUndefined();
    expect(outcome.navigation).toMatchObject({ kind: "build", bank: "igcse", path: expect.stringMatching(/^\/worksheets\/build\?bank=igcse&route=extended&from=2022&to=2024&t=t%3AAlgebra\+and\+graphs&size=q10&seed=42(&q=[^&]+){10}$/) });
    expect(JSON.parse(outcome.content)).toMatchObject({ questions: 10, note: expect.stringContaining("saves it") });
  });

  it("never builds without a plan that covers the bank", async () => {
    const outcome = await buildPracticeSetTool(context(false), algebra);
    expect(outcome).toMatchObject({ isError: true, content: expect.stringContaining("part of a plan") });
    expect(outcome.navigation).toBeUndefined();
  });

  it("is one committed action per message", async () => {
    expect((await buildPracticeSetTool(context(true, 1), algebra)).isError).toBe(true);
  });

  it("checks every field again", async () => {
    for (const bad of [{ ...algebra, bank: "made-up" }, { ...algebra, size_kind: "pages" }, { ...algebra, route: "sideways" }, { ...algebra, paper: "two" }, { ...algebra, size_amount: 0 }]) {
      expect((await buildPracticeSetTool(context(), bad)).isError, JSON.stringify(bad)).toBe(true);
    }
  });

  it("runs inside the agent loop and sends a build navigation", async () => {
    const turns = [
      { tools: [{ name: "build_practice_set", input: algebra }], stop: "tool_use" },
      { text: "Built 10 algebra questions.", stop: "end_turn" },
    ];
    let call = 0;
    const api = { stream: () => {
      const turn = turns[call++];
      return {
        async *[Symbol.asyncIterator]() { if (turn.text) yield { type: "content_block_delta", delta: { type: "text_delta", text: turn.text } }; },
        finalMessage: async () => ({ model: "m", stop_reason: turn.stop, content: [...(turn.text ? [{ type: "text", text: turn.text }] : []), ...(turn.tools ?? []).map((tool, index) => ({ type: "tool_use", id: `t${index}`, name: tool.name, input: tool.input }))], usage: { input_tokens: 1, output_tokens: 1 } }),
      };
    } } as never;
    const events: Array<{ type: string; kind?: string }> = [];
    await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "10 algebra questions" }], send: (event) => events.push(event), tools: { canBuild: () => true, builderQuestions: async () => questions, seed: () => 42 } });
    expect(events.map((event) => event.type)).toEqual(["step", "navigate", "text"]);
    expect(events[1]).toMatchObject({ kind: "build" });
  });
});
