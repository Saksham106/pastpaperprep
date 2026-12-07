import { afterEach, describe, expect, it, vi } from "vitest";

import { HelperStreamCutOff, parseSiteEvent, streamPepper, type SiteHelperEvent } from "@/lib/helper/site-events";

/** A fetch that answers with these NDJSON lines and then closes the stream. */
function serve(lines: string[]) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(new ReadableStream({
    start(controller) {
      for (const line of lines) controller.enqueue(new TextEncoder().encode(`${line}\n`));
      controller.close();
    },
  }), { status: 200 })));
}

const input = { messages: [{ role: "user" as const, text: "hi" }], page: "/" };

afterEach(() => vi.unstubAllGlobals());

describe("streamPepper", () => {
  it("treats a stream that stops without done or error as cut off, after passing on what arrived", async () => {
    serve([JSON.stringify({ type: "text", text: "Integrate by parts" })]);
    const events: SiteHelperEvent[] = [];
    await expect(streamPepper(input, (event) => events.push(event))).rejects.toBeInstanceOf(HelperStreamCutOff);
    expect(events).toEqual([{ type: "text", text: "Integrate by parts" }]);
  });

  it("finishes normally when the server ends the reply", async () => {
    serve([JSON.stringify({ type: "text", text: "Done." }), JSON.stringify({ type: "done", guest: { left: 3, limit: 15 } })]);
    await expect(streamPepper(input, () => {})).resolves.toBeUndefined();
    serve([JSON.stringify({ type: "error", message: "Busy", status: 503 })]);
    await expect(streamPepper(input, () => {})).resolves.toBeUndefined();
  });
});

describe("visual events", () => {
  it("passes a checked visual through and drops a malformed one", () => {
    const artifact = { kind: "svg", title: "Circle", content: "<svg viewBox=\"0 0 1 1\"></svg>" };
    expect(parseSiteEvent(JSON.stringify({ type: "artifact", artifact }))).toEqual({ type: "artifact", artifact });
    expect(parseSiteEvent(JSON.stringify({ type: "artifact", artifact: { ...artifact, kind: "script" } }))).toBeNull();
    expect(parseSiteEvent(JSON.stringify({ type: "artifact", artifact: { ...artifact, content: "<p>not svg</p>" } }))).toBeNull();
    expect(parseSiteEvent(JSON.stringify({ type: "artifact" }))).toBeNull();
  });
});

describe("source events", () => {
  it("keeps allowed web links and drops the rest", () => {
    const line = JSON.stringify({ type: "sources", sources: [{ url: "https://www.ibo.org/a", title: "IB" }, { url: "https://revisionvillage.com/x", title: "R" }, { url: "data:text/html,x", title: "D" }] });
    expect(parseSiteEvent(line)).toEqual({ type: "sources", sources: [{ url: "https://www.ibo.org/a", title: "IB" }] });
    expect(parseSiteEvent(JSON.stringify({ type: "sources", sources: [{ url: "https://savemyexams.com/" }] }))).toBeNull();
  });
});
