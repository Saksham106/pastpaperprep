import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { LAST_ROUND_NOTE, runSiteAgent, withoutPlaceholderLine } from "@/lib/helper/site-agent";
import { HELPER_SITE_MAX_ROUNDS } from "@/lib/helper/site-config";
import { siteDestinations, type SiteData } from "@/lib/helper/site-tools";

const base = { index: { version: 2 as const, subjects: [], topics: [] }, papers: { version: 2 as const, papers: [] }, facets: { version: 2 as const, banks: {} }, pages: [] };
const DATA: SiteData = { ...base, destinations: siteDestinations(base) };
const build = { bank: "igcse", topics: ["Algebra and graphs"], subtopics: [], year_from: "", year_to: "", route: "all", paper: "", size_kind: "questions", size_amount: 5, per_unit_amount: 0 };

type Turn = { deltas?: string[]; tool?: boolean };
/** A fake model: each call plays the next turn, and records the messages it was sent. */
function fakeApi(turns: Turn[]) {
  const sent: unknown[][] = [];
  let call = 0;
  const api = { stream: (params: { messages: unknown[] }) => {
    sent.push(JSON.parse(JSON.stringify(params.messages)));
    const turn = turns[Math.min(call++, turns.length - 1)];
    const text = (turn.deltas ?? []).join("");
    return {
      async *[Symbol.asyncIterator]() { for (const delta of turn.deltas ?? []) yield { type: "content_block_delta", delta: { type: "text_delta", text: delta } }; },
      finalMessage: async () => ({ model: "m", stop_reason: turn.tool ? "tool_use" : "end_turn", content: [...(text ? [{ type: "text", text }] : []), ...(turn.tool ? [{ type: "tool_use", id: `t${call}`, name: "build_practice_set", input: build }] : [])], usage: { input_tokens: 1, output_tokens: 1 } }),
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

  it("tells the model before its last round that no more tools can run", async () => {
    const { api, sent } = fakeApi([{ tool: true }, { tool: true }, { tool: true }, { tool: true }, { deltas: ["I opened two of them."] }]);
    const events: Array<{ type: string; text?: string }> = [];
    await runSiteAgent({ api, model: "m", data: DATA, messages: [{ role: "user", content: "build five sets" }], send: (event) => events.push(event), tools: { canBuild: () => false, builderQuestions: async () => null, seed: () => 1 } });
    expect(sent).toHaveLength(HELPER_SITE_MAX_ROUNDS);
    const hasNote = (messages: unknown[]) => JSON.stringify(messages).includes(JSON.stringify(LAST_ROUND_NOTE).slice(1, -1));
    expect(sent.slice(0, -1).some(hasNote)).toBe(false);
    expect(hasNote(sent.at(-1)!)).toBe(true);
    expect(textOf(events)).toBe("I opened two of them.");
  });
});
