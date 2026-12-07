import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { LAST_ROUND_NOTE, LoopGuard, runSiteAgent, toolFingerprint, WIND_DOWN_NOTE, withoutPlaceholderLine } from "@/lib/helper/site-agent";
import { siteDestinations, type SiteData } from "@/lib/helper/site-tools";

const base = { index: { version: 2 as const, subjects: [], topics: [] }, papers: { version: 2 as const, papers: [] }, facets: { version: 2 as const, banks: {} }, pages: [] };
const DATA: SiteData = { ...base, destinations: siteDestinations(base) };
const build = { bank: "igcse", topics: ["Algebra and graphs"], subtopics: [], year_from: "", year_to: "", route: "all", paper: "", size_kind: "questions", size_amount: 5, per_unit_amount: 0 };

/** tool: true calls build_practice_set with `build`; or name the tool and its input. */
type Turn = { deltas?: string[]; tool?: boolean | { name: string; input: Record<string, unknown> } };
/** A fake model: each call plays the next turn, and records the messages it was sent. */
function fakeApi(turns: Turn[]) {
  const sent: unknown[] = [];
  let call = 0;
  const api = { stream: (params: { messages: unknown[] }) => {
    sent.push(JSON.parse(JSON.stringify({ messages: params.messages, toolsOff: "tool_choice" in params })));
    const turn = turns[Math.min(call++, turns.length - 1)];
    const tool = turn.tool === true ? { name: "build_practice_set", input: build } : turn.tool || null;
    const text = (turn.deltas ?? []).join("");
    return {
      async *[Symbol.asyncIterator]() { for (const delta of turn.deltas ?? []) yield { type: "content_block_delta", delta: { type: "text_delta", text: delta } }; },
      finalMessage: async () => ({ model: "m", stop_reason: tool ? "tool_use" : "end_turn", content: [...(text ? [{ type: "text", text }] : []), ...(tool ? [{ type: "tool_use", id: `t${call}`, ...tool }] : [])], usage: { input_tokens: 1, output_tokens: 1 } }),
    };
  } } as never;
  return { api, sent };
}
const textOf = (events: Array<{ type: string; text?: string }>) => events.filter((event) => event.type === "text").map((event) => event.text).join("");

describe("site agent", () => {
  it("drops a placeholder token line that opens a reply, even split across deltas", async () => {
    const { api } = fakeApi([{ deltas: ["DRAFT_", "PLACEHOLDER\n", "Here is ", "your set."] }]);
    const events: Array<{ type: string; text?: string }> = [];
    await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "hi" }], send: (event) => events.push(event) });
    expect(textOf(events)).toBe("Here is your set.");
  });

  it("keeps ordinary openings, including short replies and capitalised words", async () => {
    const { api } = fakeApi([{ deltas: ["OK"] }]);
    const events: Array<{ type: string; text?: string }> = [];
    await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "hi" }], send: (event) => events.push(event) });
    expect(textOf(events)).toBe("OK");
    expect(withoutPlaceholderLine("IGCSE Maths has 4 papers.")).toBe("IGCSE Maths has 4 papers.");
    expect(withoutPlaceholderLine("TODO_REPLY\n\nSure.")).toBe("Sure.");
  });

  it("keeps a held opening line when the connection drops before the line ends", async () => {
    const dropAfter = (deltas: string[]) => ({ stream: () => ({
      async *[Symbol.asyncIterator]() { for (const delta of deltas) yield { type: "content_block_delta", delta: { type: "text_delta", text: delta } }; throw new Error("socket hang up"); },
      finalMessage: async () => { throw new Error("unreachable"); },
    }) }) as never;
    const events: Array<{ type: string; text?: string }> = [];
    await expect(runSiteAgent({ api: dropAfter(["Integrate by ", "parts: let u = x"]), model: "m", data: DATA, messages: [{ role: "user", content: "hi" }], send: (event) => events.push(event) })).rejects.toThrow("socket hang up");
    expect(textOf(events)).toBe("Integrate by parts: let u = x");
    // A line that is only a placeholder token stays hidden even then.
    const hidden: Array<{ type: string; text?: string }> = [];
    await expect(runSiteAgent({ api: dropAfter(["DRAFT_PLACEHOLDER"]), model: "m", data: DATA, messages: [{ role: "user", content: "hi" }], send: (event) => hidden.push(event) })).rejects.toThrow();
    expect(textOf(hidden)).toBe("");
  });

  it("stops a loop of the same failing call, and tells the model before its last round", async () => {
    const { api, sent } = fakeApi([{ tool: true }, { tool: true }, { tool: true }, { deltas: ["I couldn't build it: sets need a plan."] }]);
    const events: Array<{ type: string; text?: string }> = [];
    const result = await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "build a set" }], send: (event) => events.push(event), tools: { canBuild: () => false, builderQuestions: async () => null, seed: () => 1 } });
    expect(sent).toHaveLength(4);
    expect(result).toMatchObject({ stopped: "loop", rounds: 4, toolCalls: 3, repeats: 2 });
    const hasNote = (call: unknown) => JSON.stringify(call).includes(JSON.stringify(LAST_ROUND_NOTE).slice(1, -1));
    expect(sent.slice(0, -1).some(hasNote)).toBe(false);
    expect(hasNote(sent.at(-1))).toBe(true);
    expect((sent.at(-1) as { toolsOff: boolean }).toolsOff).toBe(true);
    expect(textOf(events)).toBe("I couldn't build it: sets need a plan.");
  });

  it("lets different calls run on, warns near the end, and stops at the backstop", async () => {
    const search = (query: string) => ({ tool: { name: "search_site", input: { query, bank: "" } } });
    const { api, sent } = fakeApi([search("a"), search("b"), search("c"), search("d"), search("e"), search("f"), { deltas: ["Here's what I found."] }]);
    const result = await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "find things" }], send: () => {}, limits: { maxRounds: 6, windDownRound: 4 } });
    expect(sent).toHaveLength(6);
    expect(result).toMatchObject({ stopped: "rounds", toolCalls: 5, toolErrors: 0, repeats: 0 });
    // Each call's newest message: the history repeats earlier notes.
    const has = (note: string) => (call: unknown) => JSON.stringify((call as { messages: unknown[] }).messages.at(-1)).includes(JSON.stringify(note).slice(1, -1));
    expect(sent.map(has(WIND_DOWN_NOTE))).toEqual([false, false, false, true, true, false]);
    expect(has(LAST_ROUND_NOTE)(sent[5])).toBe(true);
  });

  it("finishes without a stop when the model answers on its own", async () => {
    const { api, sent } = fakeApi([{ tool: { name: "search_site", input: { query: "vectors", bank: "" } } }, { deltas: ["Done."] }]);
    const result = await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "vectors" }], send: () => {} });
    expect(sent).toHaveLength(2);
    expect(result).toMatchObject({ stopped: null, rounds: 2, toolCalls: 1 });
  });

  it("winds down a long-running message on time", async () => {
    let clock = 0;
    const search = (query: string) => ({ tool: { name: "search_site", input: { query, bank: "" } } });
    const { api, sent } = fakeApi([search("a"), search("b"), { deltas: ["That took a while."] }]);
    const result = await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "x" }], send: () => {}, limits: { windDownMs: 100, now: () => (clock += 60) } });
    expect(result.stopped).toBe("time");
    expect(sent).toHaveLength(3);
  });

  it("shows offered pages as cards and replies as buttons, never opening them", async () => {
    const { api } = fakeApi([{ tool: { name: "suggest_options", input: { pages: [{ path: "/pricing", label: "Plans" }, { path: "/made-up", label: "Nope" }], replies: ["SL", "HL"] } } }, { deltas: ["Which level?"] }]);
    const events: Array<Record<string, unknown>> = [];
    await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "biology" }], send: (event) => events.push(event as never) });
    expect(events).toContainEqual({ type: "navigate", kind: "page", path: "/pricing", label: "Plans", offer: true });
    expect(events).toContainEqual({ type: "replies", options: ["SL", "HL"] });
    expect(events.some((event) => event.path === "/made-up")).toBe(false);
  });
});

describe("syllabus codes in the agent", () => {
  it("looks up D2.1 and opens the bank filtered to exactly that code", async () => {
    const subject = { bank: "ib-biology-sl", name: "IB Biology SL", qualification: "ib", practiceHref: "/banks/ib-biology-sl", questionCount: 2, papersHref: null, paperCount: 0, terms: [] };
    const withBank = { ...base, index: { ...base.index, subjects: [subject] } } as never as Omit<SiteData, "destinations">;
    const data: SiteData = { ...withBank, destinations: siteDestinations(withBank) };
    const link = "/banks/ib-biology-sl?officialCode=D2.1";
    const { api, sent } = fakeApi([
      { tool: { name: "open_page", input: { path: link, label: "D2.1" } } },
      { tool: { name: "syllabus_code", input: { bank: "ib-biology-sl", code: "d2.1" } } },
      { tool: { name: "open_page", input: { path: link, label: "D2.1 Cell and nuclear division" } } },
      { deltas: ["Opened D2.1."] },
    ]);
    const events: Array<Record<string, unknown>> = [];
    const bankQuestions = async () => [{ id: "q1", officialCodeRefs: ["D2.1"], subtopics: ["Cell division and inheritance"], primaryTopic: "Information" }] as never;
    await runSiteAgent({ api, model: "m", data, messages: [{ role: "user", content: "filter d2.1" }], send: (event) => events.push(event as never), tools: { bankQuestions } });
    // Before the lookup the link is unknown and refused; after it, it opens.
    expect(JSON.stringify(sent[1])).toContain("syllabus_code first");
    expect(JSON.stringify(sent[2])).toContain(JSON.stringify(link).slice(1, -1));
    expect(events.filter((event) => event.type === "navigate")).toEqual([{ type: "navigate", kind: "page", path: link, label: "D2.1 Cell and nuclear division", bank: "ib-biology-sl" }]);
  });
});

describe("loop guard", () => {
  it("treats key order and case as the same call", () => {
    expect(toolFingerprint("open_bank", { bank: "IGCSE", years: ["2023"] })).toBe(toolFingerprint("open_bank", { years: ["2023"], bank: " igcse " }));
  });

  it("blocks an exact repeat of a failed call, and counts three failures in a row", () => {
    const guard = new LoopGuard();
    expect(guard.before("a")).toBeNull();
    guard.after("a", "No bank.");
    expect(guard.before("a")).toContain("No bank.");
    expect(guard.stuck).toBeNull();
    for (const fingerprint of ["b", "c"]) { guard.before(fingerprint); guard.after(fingerprint, "Bad."); }
    expect(guard.stuck).toBe("errors");
  });

  it("lets a successful call run twice before calling it a loop", () => {
    const guard = new LoopGuard();
    for (let count = 0; count < 2; count += 1) { expect(guard.before("a")).toBeNull(); guard.after("a", null); }
    expect(guard.stuck).toBeNull();
    guard.before("a");
    expect(guard.stuck).toBe("loop");
  });
});
