import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { HELPER_SITE_TIME_CUT_OFF, LAST_ROUND_NOTE, PEPPER_WEB_SEARCH, pendingServerTool, SKIPPED_TOOL_RESULT, LoopGuard, runSiteAgent, toolFingerprint, WIND_DOWN_NOTE, withoutPlaceholderLine } from "@/lib/helper/site-agent";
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

  it("winds down a long-running message on time, skipping tools once it's late", async () => {
    let clock = 0;
    const search = (query: string) => ({ tool: { name: "search_site", input: { query, bank: "" } } });
    const { api, sent } = fakeApi([search("a"), search("b"), { deltas: ["That took a while."] }]);
    // Each model call takes 70 ms of the 100 ms wind-down: the second call's tool is already late.
    const slow = { stream: (...args: unknown[]) => { clock += 70; return (api as { stream: (...a: unknown[]) => unknown }).stream(...args); } } as never;
    const events: Array<{ type: string; label?: string }> = [];
    const result = await runSiteAgent({ api: slow, model: "m", data: DATA, messages: [{ role: "user", content: "x" }], send: (event) => events.push(event as never), limits: { windDownMs: 100, now: () => clock } });
    expect(result.stopped).toBe("time");
    expect(sent).toHaveLength(3);
    expect(events.filter((event) => event.type === "step")).toHaveLength(1);
    expect(JSON.stringify(sent[2])).toContain(SKIPPED_TOOL_RESULT);
    expect(JSON.stringify(sent[2])).toContain(JSON.stringify(LAST_ROUND_NOTE).slice(1, -1));
  });

  it("stops a slow tool round at its hard limit and still answers in time", async () => {
    let call = 0;
    const api = { stream: (params: Record<string, unknown>, options: { signal: AbortSignal }) => {
      call += 1;
      const first = call === 1;
      return {
        async *[Symbol.asyncIterator]() {
          if (!first) { yield { type: "content_block_delta", delta: { type: "text_delta", text: "Here's what I have." } }; return; }
          await new Promise((_, reject) => options.signal.addEventListener("abort", () => reject(new Error("aborted"))));
        },
        finalMessage: async () => ({ model: "m", stop_reason: "end_turn", content: [{ type: "text", text: "Here's what I have." }], usage: { input_tokens: 1, output_tokens: 1 }, params }),
      };
    } } as never;
    const events: Array<{ type: string; text?: string }> = [];
    const rounds: Array<{ error: boolean }> = [];
    const result = await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "x" }], send: (event) => events.push(event), onRound: (stats) => rounds.push(stats), limits: { deadlineMs: 60, finalAnswerMs: 40 } });
    expect(result).toMatchObject({ stopped: "time", rounds: 2 });
    expect(textOf(events)).toBe("Here's what I have.");
    expect(rounds.map((round) => round.error)).toEqual([true, false]);
  });

  it("ends with a Continue note when even the final answer runs out of time", async () => {
    const api = { stream: (_params: unknown, options: { signal: AbortSignal }) => ({
      async *[Symbol.asyncIterator]() {
        yield { type: "content_block_delta", delta: { type: "text_delta", text: "The first two steps are\n" } };
        await new Promise((_, reject) => options.signal.addEventListener("abort", () => reject(new Error("aborted"))));
      },
      finalMessage: async () => { throw new Error("unreachable"); },
    }) } as never;
    const events: Array<{ type: string; text?: string }> = [];
    const result = await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "x" }], send: (event) => events.push(event), limits: { maxRounds: 1, deadlineMs: 30 } });
    expect(result.stopped).toBe("time");
    expect(textOf(events)).toBe(`The first two steps are\n${HELPER_SITE_TIME_CUT_OFF}`);
  });

  it("shows offered pages as cards and replies as buttons, never opening them", async () => {
    const { api } = fakeApi([{ tool: { name: "suggest_options", input: { pages: [{ path: "/pricing", label: "Plans" }, { path: "/made-up", label: "Nope" }], replies: ["SL", "HL"] } } }, { deltas: ["Which level?"] }]);
    const events: Array<Record<string, unknown>> = [];
    await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "biology" }], send: (event) => events.push(event as never) });
    expect(events).toContainEqual({ type: "navigate", kind: "page", path: "/pricing", label: "Plans", offer: true });
    expect(events).toContainEqual({ type: "replies", options: ["SL", "HL"] });
    expect(events.some((event) => event.path === "/made-up")).toBe(false);
  });

  it("sends a visual under the reply, counts it, and refuses more than two", async () => {
    const draw = (title: string) => ({ tool: { name: "show_artifact", input: { kind: "svg", title, content: "<svg viewBox=\"0 0 1 1\"></svg>" } } });
    const { api, sent } = fakeApi([draw("One"), draw("Two"), draw("Three"), { deltas: ["See the graphs below."] }]);
    const events: Array<Record<string, unknown>> = [];
    const result = await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "graph it" }], send: (event) => events.push(event as never) });
    expect(events.filter((event) => event.type === "artifact").map((event) => (event.artifact as { title: string }).title)).toEqual(["One", "Two"]);
    expect(events).toContainEqual({ type: "step", label: "Drawing One" });
    expect(result).toMatchObject({ visuals: 2, toolErrors: 1 });
    expect(JSON.stringify(sent[3])).toContain("already shown 2 visuals");
  });

  it("refuses a visual that breaks the rules, telling Pepper why", async () => {
    const { api, sent } = fakeApi([{ tool: { name: "show_artifact", input: { kind: "svg", title: "Bad", content: "<div>no</div>" } } }, { deltas: ["Sorry."] }]);
    const events: Array<Record<string, unknown>> = [];
    const result = await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "draw" }], send: (event) => events.push(event as never) });
    expect(events.some((event) => event.type === "artifact")).toBe(false);
    expect(result.visuals).toBe(0);
    expect(JSON.stringify(sent[1])).toContain("single <svg> element");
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
      // Exactly the call that failed before the lookup: the lookup's new link lets it run again.
      { tool: { name: "open_page", input: { path: link, label: "D2.1" } } },
      { deltas: ["Opened D2.1."] },
    ]);
    const events: Array<Record<string, unknown>> = [];
    const bankQuestions = async () => [{ id: "q1", officialCodeRefs: ["D2.1"], subtopics: ["Cell division and inheritance"], primaryTopic: "Information" }] as never;
    await runSiteAgent({ api, model: "m", data, messages: [{ role: "user", content: "filter d2.1" }], send: (event) => events.push(event as never), tools: { bankQuestions, canBuild: () => true } });
    // Before the lookup the link is unknown and refused; after it, it opens.
    expect(JSON.stringify(sent[1])).toContain("syllabus_code first");
    expect(JSON.stringify(sent[2])).toContain(JSON.stringify(link).slice(1, -1));
    expect(events.filter((event) => event.type === "navigate")).toEqual([{ type: "navigate", kind: "page", path: link, label: "D2.1", bank: "ib-biology-sl" }]);
  });

  it("offers the full papers and plans instead of a filter the student can't open", async () => {
    const subject = { bank: "ib-biology-sl", name: "IB Biology SL", qualification: "ib", practiceHref: "/banks/ib-biology-sl", questionCount: 2, papersHref: "/past-papers/ib-biology-sl", paperCount: 4, terms: [] };
    const withBank = { ...base, index: { ...base.index, subjects: [subject] } } as never as Omit<SiteData, "destinations">;
    const data: SiteData = { ...withBank, destinations: siteDestinations(withBank) };
    const link = "/banks/ib-biology-sl?officialCode=D2.1";
    const { api, sent } = fakeApi([
      { tool: { name: "syllabus_code", input: { bank: "ib-biology-sl", code: "D2.1" } } },
      { tool: { name: "open_page", input: { path: link, label: "D2.1" } } },
      { deltas: ["D2.1 is in the paid years."] },
    ]);
    const bankQuestions = async () => [{ id: "locked-1", officialCodeRefs: ["D2.1"], subtopics: ["Cell division"], primaryTopic: "Information" }] as never;
    const events: Array<Record<string, unknown>> = [];
    await runSiteAgent({ api, model: "m", data, messages: [{ role: "user", content: "d2.1" }], send: (event) => events.push(event as never), tools: { bankQuestions, canBuild: () => false } });
    const lookup = JSON.stringify(sent[1]);
    expect(lookup).toContain('\\"open\\":0');
    expect(lookup).toContain("/past-papers/ib-biology-sl");
    expect(lookup).toContain("/pricing");
    expect(lookup).not.toContain("officialCode=D2.1");
    // The filter was never registered, so it can't be opened.
    expect(events.some((event) => event.type === "navigate")).toBe(false);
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

  it("forgets earlier failures once a tool finds new links", () => {
    const guard = new LoopGuard();
    guard.before("open"); guard.after("open", "Unknown page.");
    guard.before("b"); guard.after("b", "Bad.");
    guard.forgetFailures();
    expect(guard.before("open")).toBeNull();
    guard.before("c"); guard.after("c", "Bad.");
    expect(guard.stuck).toBeNull();
  });

  it("lets a successful call run twice before calling it a loop", () => {
    const guard = new LoopGuard();
    for (let count = 0; count < 2; count += 1) { expect(guard.before("a")).toBeNull(); guard.after("a", null); }
    expect(guard.stuck).toBeNull();
    guard.before("a");
    expect(guard.stuck).toBe("loop");
  });
});

describe("web search in the agent", () => {
  type Played = { events: unknown[]; stop: string; content: unknown[]; searches?: number; drop?: boolean };
  /** A model that plays raw stream events, and records each call's tools and messages. */
  function scripted(calls: Played[]) {
    const params: Array<{ tools: Array<{ name?: string; type?: string; blocked_domains?: string[] }>; messages: unknown[]; tool_choice?: { type: string } }> = [];
    let call = 0;
    const api = { stream: (request: { tools: never; messages: unknown[]; tool_choice?: never }) => {
      params.push(JSON.parse(JSON.stringify({ tools: request.tools, messages: request.messages, tool_choice: request.tool_choice })));
      const played = calls[Math.min(call++, calls.length - 1)];
      return {
        async *[Symbol.asyncIterator]() {
          for (const event of played.events) yield event;
          if (played.drop) throw new Error("connection dropped");
        },
        finalMessage: async () => ({ model: "m", stop_reason: played.stop, content: played.content, usage: { input_tokens: 1, output_tokens: 1, ...(played.searches ? { server_tool_use: { web_search_requests: played.searches } } : {}) } }),
      };
    } } as never;
    return { api, params };
  }
  const search = { type: "content_block_start", index: 0, content_block: { type: "server_tool_use", id: "s1", name: "web_search", input: {} } };
  const cite = (url: string, title: string) => ({ type: "content_block_delta", index: 1, delta: { type: "citations_delta", citation: { type: "web_search_result_location", url, title, cited_text: "…", encrypted_index: "x" } } });
  const words = (text: string) => ({ type: "content_block_delta", index: 1, delta: { type: "text_delta", text } });

  it("offers web search last, with other revision sites blocked, and the basic tool on Haiku", async () => {
    const { api, params } = scripted([{ events: [words("Hi.")], stop: "end_turn", content: [{ type: "text", text: "Hi." }] }]);
    await runSiteAgent({ api, model: "claude-sonnet-5-5", data: DATA, messages: [{ role: "user", content: "hi" }], send: () => {} });
    const tool = params[0].tools.at(-1)!;
    expect(tool).toEqual(JSON.parse(JSON.stringify(PEPPER_WEB_SEARCH)));
    expect(tool).toMatchObject({ type: "web_search_20260209", name: "web_search" });
    // Direct calls, so replies carry citations (filtered results come back as uncitable code output).
    expect(tool).toMatchObject({ allowed_callers: ["direct"] });
    // No search limit of our own (owner decision 2026-12-07): the round backstop bounds a message.
    expect(tool).not.toHaveProperty("max_uses");
    expect(tool.blocked_domains).toContain("savemyexams.com");
    const haiku = scripted([{ events: [words("Hi.")], stop: "end_turn", content: [{ type: "text", text: "Hi." }] }]);
    await runSiteAgent({ api: haiku.api, model: "claude-haiku-5-5", data: DATA, messages: [{ role: "user", content: "hi" }], send: () => {} });
    expect(haiku.params[0].tools.at(-1)).toMatchObject({ type: "web_search_20250305", blocked_domains: expect.arrayContaining(["znotes.org"]) });
  });

  it("shows the search as a step, carries on after a pause, and sends each cited page once", async () => {
    const paused = [{ type: "server_tool_use", id: "s1", name: "web_search", input: { query: "IGCSE timetable 2027" } }];
    const { api, params } = scripted([
      { events: [search], stop: "pause_turn", content: paused, searches: 1 },
      { events: [cite("https://www.cambridgeinternational.org/timetable", "Timetables"), words("Paper 2 is on 4 May."), cite("https://www.cambridgeinternational.org/timetable", "Timetables"), cite("https://www.savemyexams.com/x", "Rival")], stop: "end_turn", content: [{ type: "text", text: "Paper 2 is on 4 May." }], searches: 1 },
    ]);
    const events: Array<Record<string, unknown>> = [];
    const result = await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "when is paper 2" }], send: (event) => events.push(event as never) });
    expect(events[0]).toEqual({ type: "step", label: "Searching the web" });
    // The paused turn goes back as the assistant's, so the model picks up where it stopped.
    expect(params[1].messages.at(-1)).toEqual({ role: "assistant", content: paused });
    expect(events.filter((event) => event.type === "sources")).toEqual([{ type: "sources", sources: [{ url: "https://www.cambridgeinternational.org/timetable", title: "Timetables" }] }]);
    expect(textOf(events as never)).toBe("Paper 2 is on 4 May.");
    expect(result).toMatchObject({ searches: 2, rounds: 2, stopped: null });
  });

  it("never shows a short line written before a search, and keeps the answer after it", async () => {
    const { api } = scripted([{ events: [words("Need official source."), search, words("Results come out on 18 August.\n"), words("Check with your school.")], stop: "end_turn", content: [] }]);
    const events: Array<Record<string, unknown>> = [];
    await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "results day" }], send: (event) => events.push(event as never) });
    expect(textOf(events as never)).toBe("Results come out on 18 August.\nCheck with your school.");
  });

  it("starts the answer after a search on a new paragraph when words were already on screen", async () => {
    const intro = "Here's what the exam board says about the June series.\n";
    const { api } = scripted([{ events: [words(intro), search, words("Results come out on 18 August.")], stop: "end_turn", content: [] }]);
    const events: Array<Record<string, unknown>> = [];
    await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "results day" }], send: (event) => events.push(event as never) });
    expect(textOf(events as never)).toBe(`${intro}\n\nResults come out on 18 August.`);
  });

  it("has no search limit: each paused search goes back exactly as it was, with nothing added after it", async () => {
    const paused = { events: [search], stop: "pause_turn", content: [{ type: "server_tool_use", id: "s", name: "web_search", input: {} }], searches: 4 };
    const { api, params } = scripted([paused, paused, paused, { events: [words("Here's what I found.")], stop: "end_turn", content: [{ type: "text", text: "Here's what I found." }] }]);
    const result = await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "search a lot" }], send: () => {} });
    expect(params).toHaveLength(4);
    for (const call of params.slice(1)) {
      expect(call.messages.at(-1)).toEqual({ role: "assistant", content: paused.content });
      expect(call.tools.at(-1)).toMatchObject({ name: "web_search" });
      expect(call.tool_choice).toBeUndefined();
    }
    expect(JSON.stringify(params)).not.toContain("Operator note");
    expect(result).toMatchObject({ searches: 12, sentText: true });
  });

  it("keeps the tools on for a final call that still has a search to run", async () => {
    // A search asked for alongside one of Pepper's own tools runs in the next call, even when that call is the last.
    const mixed = { events: [search], stop: "tool_use", content: [{ type: "server_tool_use", id: "s1", name: "web_search", input: {} }, { type: "tool_use", id: "t1", name: "open_page", input: { path: "/pricing", label: "Pricing" } }] };
    const { api, params } = scripted([mixed, { events: [words("Done.")], stop: "end_turn", content: [{ type: "text", text: "Done." }] }]);
    await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "x" }], send: () => {}, limits: { maxRounds: 2 } });
    expect(params[1].tool_choice).toBeUndefined();
    expect(pendingServerTool(mixed as never)).toBe(true);
    expect(pendingServerTool({ stop_reason: "tool_use", content: [...mixed.content, { type: "web_search_tool_result", tool_use_id: "s1", content: [] }] } as never)).toBe(false);
    expect(pendingServerTool({ stop_reason: "end_turn", content: [{ type: "text", text: "x" }] } as never)).toBe(false);
    // With nothing left to run, the last call answers with tools off.
    const plain = scripted([{ events: [], stop: "tool_use", content: [{ type: "tool_use", id: "t1", name: "open_page", input: { path: "/pricing", label: "Pricing" } }] }, { events: [words("Done.")], stop: "end_turn", content: [{ type: "text", text: "Done." }] }]);
    await runSiteAgent({ api: plain.api, model: "m", data: DATA, messages: [{ role: "user", content: "x" }], send: () => {}, limits: { maxRounds: 2 } });
    expect(plain.params[1].tool_choice).toEqual({ type: "none" });
  });

  it("still sends the cited pages when the connection drops mid-reply", async () => {
    const { api } = scripted([{ events: [search, cite("https://www.ibo.org/exam-schedule", "Exam schedule"), words("Paper 1 is on 5 May.\n")], stop: "end_turn", content: [], drop: true }]);
    const events: Array<Record<string, unknown>> = [];
    await expect(runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "when is paper 1" }], send: (event) => events.push(event as never) })).rejects.toThrow("connection dropped");
    expect(textOf(events as never)).toContain("Paper 1 is on 5 May.");
    expect(events.filter((event) => event.type === "sources")).toEqual([{ type: "sources", sources: [{ url: "https://www.ibo.org/exam-schedule", title: "Exam schedule" }] }]);
  });

  it("offers no search when the message has the student's files or an attached question", async () => {
    const { api, params } = scripted([{ events: [words("Hi.")], stop: "end_turn", content: [{ type: "text", text: "Hi." }] }]);
    await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "hi" }], send: () => {}, webSearch: false });
    expect(params[0].tools.some((tool) => tool.name === "web_search")).toBe(false);
  });
});
