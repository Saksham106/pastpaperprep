import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// These tests cover banner mode (ANALYTICS_CONSENT_REQUIRED = true), the path a revert brings back.
vi.mock("@/lib/analytics-consent", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/analytics-consent")>()), ANALYTICS_CONSENT_REQUIRED: true }));

const mocks = vi.hoisted(() => ({
  getClaims: vi.fn(),
  rpc: vi.fn(),
  adminRpc: vi.fn(),
  fetchAccessEntitlements: vi.fn(),
  loadHelperContext: vi.fn(),
  fetchHelperContext: vi.fn(async (access: unknown) => access),
  stream: vi.fn(),
  after: vi.fn(),
  capture: vi.fn<(input: unknown) => Promise<void>>(async () => {}),
  billingNote: vi.fn<(userId: string) => Promise<string | null>>(async () => null),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: mocks.after }));
vi.mock("@/lib/helper/llm-analytics", () => ({ captureHelperGenerations: mocks.capture }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getClaims: mocks.getClaims }, rpc: mocks.rpc }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: mocks.adminRpc }) }));
vi.mock("@/lib/helper/account-note", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/helper/account-note")>()), billingNote: mocks.billingNote }));
vi.mock("@/lib/custom-bundle-access", () => ({ fetchAccessEntitlements: mocks.fetchAccessEntitlements }));
vi.mock("@/lib/helper/context", () => {
  class HelperAccessError extends Error {}
  // The access check stands in for the whole load: what it resolves is what the download returns.
  return { HelperAccessError, authorizeHelperContext: (...args: unknown[]) => mocks.loadHelperContext(...args), fetchHelperContext: mocks.fetchHelperContext };
});
vi.mock("@/lib/helper/site-tools", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/helper/site-tools")>();
  const base = {
    index: { version: 2 as const, subjects: [{ bank: "igcse", name: "IGCSE Maths 0580", qualification: "igcse" as const, practiceHref: "/banks/igcse?free=1", questionCount: 1, papersHref: null, paperCount: 0, terms: ["igcse", "maths", "0580"] }], topics: [] },
    papers: { version: 2 as const, papers: [] },
    facets: { version: 2 as const, banks: {} },
    pages: [],
  };
  return { ...actual, loadSiteData: async () => ({ ...base, destinations: actual.siteDestinations(base) }) };
});
vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error { status?: number; constructor(status?: number) { super("api"); this.status = status; } }
  class RateLimitError extends APIError {}
  class Anthropic {
    static APIError = APIError;
    static RateLimitError = RateLimitError;
    beta = { messages: { stream: mocks.stream } };
  }
  return { default: Anthropic };
});

import { POST } from "@/app/api/helper/route";
import { HelperAccessError } from "@/lib/helper/context";
import { issueContinueTicket, readContinueTicket } from "@/lib/helper/continue-ticket";
import { HELPER_INCOMPLETE_MARKING, HELPER_MODE_INSTRUCTIONS } from "@/lib/helper/prompt";
import { HELPER_CONTINUE_TEXT, VISUAL_ONLY_TEXT } from "@/lib/helper/site-config";
import { blankPdf, pdfDataUrl } from "../../../../test/pdf-fixture";

const CHARGE = "11111111-1111-4111-8111-111111111111";
const charged = { status: "ok", charge_id: CHARGE, week_start: "2026-11-23", plan_left: 140, pack_left: 0 };
const credits = (tier: string, weekly: number, planLeft = 140, packLeft = 0) => ({ tier, weekly, planLeft, packLeft, resetsAt: expect.any(String) });
const consumeWith = (data: unknown) => mocks.adminRpc.mockImplementation(async (name: string) => name === "consume_helper_credits" ? { data, error: null } : { data: true, error: null });
const consumeCalls = () => mocks.adminRpc.mock.calls.filter(([name]) => name === "consume_helper_credits");
const siteBody = (text = "what is a vector?") => ({ page: "/", messages: [{ role: "user", text }] });
const questionBody = (mode = "hint", text = "Give me a hint.") => ({ page: "/banks/igcse", question: { bank: "igcse", questionId: "q1" }, mode, messages: [{ role: "user", text }] });
const request = (body: unknown) => new Request("https://pastpaperprep.com/api/helper", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});
const events = async (response: Response) => (await response.text()).trim().split("\n").map((line) => JSON.parse(line) as Record<string, unknown>);

function fakeStream(texts: string[], stop = "end_turn") {
  return {
    async *[Symbol.asyncIterator]() { for (const text of texts) yield { type: "content_block_delta", delta: { type: "text_delta", text } }; },
    finalMessage: async () => ({ model: "claude-sonnet-5-5", stop_reason: stop, content: texts.map((text) => ({ type: "text", text })), usage: { input_tokens: 1, output_tokens: 1 } }),
  };
}

describe("POST /api/helper (one Pepper for every surface)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.spyOn(console, "info").mockImplementation(() => {});
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "user-1" } } });
    mocks.fetchAccessEntitlements.mockResolvedValue({ rows: [], error: null });
    consumeWith(charged);
    mocks.loadHelperContext.mockResolvedValue({
      bank: "igcse", questionId: "q1", freePreview: true, label: "L", subject: "Maths", qualification: "Cambridge IGCSE",
      marks: 3, questionImages: [], markschemeImages: ["ms"], explanation: null, omitted: { question: 0, markscheme: 0 },
    });
    mocks.stream.mockImplementation(() => fakeStream(["Try ", "expanding."]));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("is unavailable without an API key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect((await POST(request(siteBody()))).status).toBe(503);
  });

  it("rejects malformed requests before anything else", async () => {
    expect((await POST(request({ ...questionBody(), mode: "essay" }))).status).toBe(400);
    expect((await POST(request({ ...questionBody(), question: { bank: "not-a-bank", questionId: "q1" } }))).status).toBe(400);
    expect((await POST(request({ ...siteBody(), mode: "hint" }))).status).toBe(400);
    expect(mocks.getClaims).not.toHaveBeenCalled();
  });

  it("needs a sign-in for a photo, and answer access for an attached question", async () => {
    mocks.getClaims.mockResolvedValue({ data: { claims: null } });
    const photo = `data:image/jpeg;base64,${"A".repeat(40)}`;
    expect((await POST(request({ ...questionBody("mark", ""), image: photo }))).status).toBe(401);
    expect(mocks.loadHelperContext).not.toHaveBeenCalled();
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "user-1" } } });
    mocks.loadHelperContext.mockRejectedValueOnce(new HelperAccessError("no"));
    expect((await POST(request(questionBody()))).status).toBe(403);
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });

  it("downloads crops only after the message is charged, and gives the credits back when the download fails", async () => {
    consumeWith({ status: "limit", reason: "week", plan_left: 0, pack_left: 0, week_start: "2026-11-23" });
    expect((await POST(request(questionBody()))).status).toBe(429);
    expect(mocks.fetchHelperContext).not.toHaveBeenCalled();
    consumeWith(charged);
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.fetchHelperContext.mockRejectedValueOnce(new Error("Asset fetch failed: 500"));
    expect((await POST(request(questionBody()))).status).toBe(503);
    expect(mocks.adminRpc).toHaveBeenCalledWith("release_helper_credits", { p_user_id: "user-1", p_charge_id: CHARGE });
    expect(mocks.stream).not.toHaveBeenCalled();
  });


  it("uses one shared cached prefix: the same system prompt and tools with or without a question, bar web search", async () => {
    await (await POST(request(siteBody()))).text();
    await (await POST(request(questionBody()))).text();
    const [site, question] = mocks.stream.mock.calls.map(([params]) => params as Record<string, unknown>);
    expect(site.system).toEqual(question.system);
    // Web search is for public facts only: not with an attached question (or the student's own files).
    const names = (tools: unknown) => (tools as Array<{ name: string }>).map((tool) => tool.name);
    expect(names(site.tools).at(-1)).toBe("web_search");
    expect(names(question.tools)).toEqual(names(site.tools).slice(0, -1));
    expect(site).toMatchObject({ model: "claude-sonnet-5-5", output_config: { effort: "medium" }, cache_control: { type: "ephemeral" } });
    // The question's materials come after the shared prefix, as their own cached block.
    const first = (question.messages as Array<{ role: string; content: unknown }>)[0];
    expect(first.role).toBe("user");
    expect(JSON.stringify(first.content)).toContain("ephemeral");
    expect(JSON.stringify((site.messages as unknown[])[0])).not.toContain("Official question paper");
  });

  it("streams a question reply with the mode instruction and the credits left", async () => {
    const response = await POST(request(questionBody("hint")));
    expect(response.headers.get("X-Helper-Free-Preview")).toBe("1");
    // The opening line is held back until it's whole (so a stray placeholder token never shows), then streams.
    expect(await events(response)).toEqual([{ type: "text", text: "Try expanding." }, { type: "done", credits: credits("free", 300), cost: 10 }]);
    const messages = mocks.stream.mock.calls[0][0].messages as Array<{ role: string; content: unknown }>;
    expect(String(messages.at(-1)!.content)).toContain(HELPER_MODE_INSTRUCTIONS.hint);
  });

  it("never asks for a score when the mark scheme was cut short", async () => {
    mocks.loadHelperContext.mockResolvedValueOnce({
      bank: "igcse", questionId: "q1", freePreview: true, label: "L", subject: "Maths", qualification: "Cambridge IGCSE",
      marks: 3, questionImages: [], markschemeImages: ["ms"], explanation: null, omitted: { question: 0, markscheme: 1 },
    });
    await (await POST(request(questionBody("mark", "x = 4")))).text();
    const note = String((mocks.stream.mock.calls[0][0].messages as Array<{ content: unknown }>).at(-1)!.content);
    expect(note).toContain(HELPER_INCOMPLETE_MARKING);
    expect(note).not.toContain(HELPER_MODE_INSTRUCTIONS.mark);
  });

  it("charges the plan's weekly credits, worked out on the server from entitlements", async () => {
    await (await POST(request(siteBody()))).text();
    expect(consumeCalls()[0][1]).toEqual({ p_user_id: "user-1", p_weekly_credits: 300, p_cost: 10 });
    const allAccess = { productId: "bundle_all", status: "active", startsAt: "2020-01-01T00:00:00Z", expiresAt: null };
    mocks.fetchAccessEntitlements.mockResolvedValue({ rows: [allAccess], error: null });
    await (await POST(request(siteBody()))).text();
    expect(consumeCalls()[1][1]).toEqual({ p_user_id: "user-1", p_weekly_credits: 3000, p_cost: 10 });
  });

  it("maps the charge: paused and busy are 503, out of credits is 429 with the balance, all without calling the model", async () => {
    for (const [status, code] of [["disabled", 503], ["busy", 503]] as const) {
      consumeWith({ status });
      expect((await POST(request(questionBody()))).status, status).toBe(code);
    }
    consumeWith({ status: "limit", reason: "week", week_start: "2026-11-23", plan_left: 0, pack_left: 0 });
    const limited = await POST(request(questionBody()));
    expect(limited.status).toBe(429);
    expect(await limited.json()).toEqual({ error: "You've used this week's credits.", reason: "week", cost: 10, credits: credits("free", 300, 0, 0) });
    consumeWith({ status: "limit", reason: "day", week_start: "2026-11-23", plan_left: 0, pack_left: 500 });
    expect((await (await POST(request(questionBody()))).json()).error).toContain("today's limit");
    expect(mocks.stream).not.toHaveBeenCalled();
  });

  it("fails closed when the credit check errors or answers in an unknown shape", async () => {
    for (const data of [null, { status: "ok" }, { status: "ok", charge_id: "not-a-uuid", plan_left: 1, pack_left: 0 }, { status: "limit", reason: "month", plan_left: 0, pack_left: 0 }]) {
      consumeWith(data);
      expect((await POST(request(siteBody()))).status).toBe(503);
    }
    mocks.adminRpc.mockResolvedValueOnce({ data: null, error: { code: "PGRST202" } });
    expect((await POST(request(siteBody()))).status).toBe(503);
    expect(mocks.stream).not.toHaveBeenCalled();
  });

  it("charges once and refunds that charge only when no words reached the student", async () => {
    mocks.stream.mockImplementation(() => fakeStream([], "refusal"));
    expect((await events(await POST(request(questionBody())))).at(-1)).toMatchObject({ type: "error", status: 422 });
    expect(consumeCalls()).toHaveLength(1);
    expect(mocks.adminRpc).toHaveBeenCalledWith("release_helper_credits", { p_user_id: "user-1", p_charge_id: CHARGE });

    mocks.adminRpc.mockClear();
    mocks.stream.mockImplementation(() => fakeStream(["Partly "], "max_tokens"));
    await (await POST(request(questionBody()))).text();
    expect(mocks.adminRpc.mock.calls.map(([name]) => name)).toEqual(["consume_helper_credits"]);
  });

  it("answers exact site requests by rules without spending credits", async () => {
    expect(await events(await POST(request(siteBody("IGCSE Maths 0580"))))).toEqual([
      { type: "navigate", kind: "bank", path: "/banks/igcse?free=1", label: "IGCSE Maths 0580", bank: "igcse" },
      { type: "text", text: expect.any(String) },
      { type: "done", rules: true },
    ]);
    expect(mocks.adminRpc).not.toHaveBeenCalled();
    expect(mocks.stream).not.toHaveBeenCalled();
  });

  it("never uses the rules shortcut with a question attached", async () => {
    await (await POST(request({ ...questionBody("chat", "IGCSE Maths 0580") }))).text();
    expect(mocks.stream).toHaveBeenCalled();
  });

  it("logs counts only, never message text", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await (await POST(request(questionBody("hint", "my secret working")))).text();
    const logged = info.mock.calls.map(([line]) => String(line)).join("\n");
    expect(logged).toContain('"surface":"question"');
    expect(logged).not.toContain("secret");
  });

  it("takes photos and PDFs in the site chat: charged like a photo, past the free rules, logged by kind and count only", async () => {
    const files = [{ name: "Ravi Paper 2.pdf", dataUrl: pdfDataUrl(blankPdf(2)) }];
    // "IGCSE Maths" alone would open the bank by the rules; with a file it goes to Pepper.
    await events(await POST(request({ page: "/", messages: [{ role: "user", text: "IGCSE Maths" }], files })));
    expect(consumeCalls()[0][1]).toMatchObject({ p_cost: 20 });
    const sent = JSON.stringify(mocks.stream.mock.calls[0][0].messages);
    expect((mocks.stream.mock.calls[0][0].tools as Array<{ name: string }>).some((tool) => tool.name === "web_search")).toBe(false);
    expect(sent).toContain('"type":"document"');
    expect(sent).toContain("Ravi Paper 2.pdf");
    await mocks.after.mock.calls[0][0];
    const arg = mocks.capture.mock.calls[0][0] as { meta: Record<string, unknown>; conversation: { input: Array<{ text: string }> } };
    expect(arg.meta).toMatchObject({ files: 1, pdfs: 1 });
    expect(arg.conversation.input.at(-1)!.text).toBe("[1 PDF] IGCSE Maths");
    expect(JSON.stringify(arg)).not.toContain("Ravi");
    // Guests are asked to sign in, before anything is charged or sent.
    mocks.getClaims.mockResolvedValue({ data: { claims: null } });
    mocks.stream.mockClear();
    expect((await POST(request({ page: "/", messages: [{ role: "user", text: "look" }], files }))).status).toBe(401);
    expect(mocks.stream).not.toHaveBeenCalled();
  });

  it("refuses a PDF over the page limit or one it can't open, saying why, before charging", async () => {
    const long = await POST(request({ page: "/", messages: [{ role: "user", text: "read this" }], files: [{ name: "Textbook.pdf", dataUrl: pdfDataUrl(blankPdf(31)) }] }));
    expect(long.status).toBe(400);
    expect((await long.json()).error).toContain('"Textbook.pdf" has 31 pages');
    const broken = await POST(request({ page: "/", messages: [{ role: "user", text: "read this" }], files: [{ name: "scan.pdf", dataUrl: pdfDataUrl(Buffer.from("%PDF-1.7\nbroken")) }] }));
    expect(broken.status).toBe(400);
    expect((await broken.json()).error).toContain("couldn't be read");
    expect(consumeCalls()).toHaveLength(0);
    expect(mocks.stream).not.toHaveBeenCalled();
  });

  it("schedules one analytics capture with after(), carrying per-round counts and the exchange's text", async () => {
    const response = await POST(request(siteBody()));
    await events(response);
    expect(mocks.after).toHaveBeenCalledTimes(1);
    await mocks.after.mock.calls[0][0];
    expect(mocks.capture).toHaveBeenCalledTimes(1);
    const arg = mocks.capture.mock.calls[0][0] as { userId: string; browserConsent: boolean; rounds: Array<Record<string, unknown>>; meta: Record<string, unknown> };
    expect(arg.userId).toBe("user-1");
    expect(arg.rounds).toHaveLength(1);
    expect(arg.rounds[0]).toMatchObject({ round: 0, stopReason: "end_turn", inputTokens: 1, outputTokens: 1, error: false });
    expect(arg.meta).toMatchObject({ surface: "site", photo: false, refused: false, navigated: false, creditsReserved: expect.any(Number), creditsSpent: expect.any(Number) });
    expect(arg.browserConsent).toBe(false);
    expect((arg as { conversation?: unknown }).conversation).toEqual({ input: [{ role: "user", text: "what is a vector?" }], output: "Try expanding." });
  });

  it("passes this browser's analytics choice, read from its consent cookie", async () => {
    for (const [cookie, expected] of [["ppp_analytics_consent=v2.accepted", true], ["ppp_analytics_consent=v2.rejected", false], ["ppp_analytics_consent=v1.accepted", false]] as const) {
      mocks.capture.mockClear(); mocks.after.mockClear();
      const base = request(siteBody());
      const withCookie = new Request(base, { headers: { "content-type": "application/json", cookie: `other=1; ${cookie}` } });
      await events(await POST(withCookie));
      await mocks.after.mock.calls[0][0];
      expect((mocks.capture.mock.calls[0][0] as { browserConsent: boolean }).browserConsent, cookie).toBe(expected);
    }
  });

  it("still resolves the capture when the model call fails, flagging the round as an error", async () => {
    mocks.stream.mockImplementation(() => { throw Object.assign(new Error("api"), { status: 529 }); });
    await events(await POST(request(siteBody())));
    await mocks.after.mock.calls[0][0];
    const arg = mocks.capture.mock.calls[0][0] as { rounds: Array<Record<string, unknown>> };
    expect(arg.rounds).toEqual([expect.objectContaining({ error: true, httpStatus: 529 })]);
  });

  it("logs rule answers as a free, model-free exchange", async () => {
    await POST(request({ page: "/", messages: [{ role: "user", text: "igcse maths 0580" }] }));
    expect(mocks.capture).toHaveBeenCalledTimes(1);
    const arg = mocks.capture.mock.calls[0][0] as { rounds: Array<{ model: string }>; meta: Record<string, unknown>; conversation: { input: unknown[]; output: string } };
    expect(arg.rounds[0].model).toBe("rules");
    expect(arg.meta).toMatchObject({ rules: true, creditsSpent: 0, guest: false });
    expect(arg.conversation.input).toEqual([{ role: "user", text: "igcse maths 0580" }]);
    expect(consumeCalls()).toHaveLength(0);
    expect(mocks.stream).not.toHaveBeenCalled();
  });

  it("tells Pepper the student's plan and credits, and reads billing only for billing questions", async () => {
    await (await POST(request(siteBody()))).text();
    expect(mocks.billingNote).not.toHaveBeenCalled();
    const note = String((mocks.stream.mock.calls[0][0].messages as Array<{ content: unknown }>).at(-1)!.content);
    expect(note).toContain("Plan: free account");
    expect(note).toContain("Pepper credits left after this message: 140 of 300");

    mocks.stream.mockClear();
    mocks.billingNote.mockResolvedValueOnce("A renewal payment of 9.99 USD failed.");
    await (await POST(request(siteBody("why did my payment fail?")))).text();
    expect(mocks.billingNote).toHaveBeenCalledWith("user-1");
    expect(JSON.stringify(mocks.stream.mock.calls[0][0].messages)).toContain("A renewal payment of 9.99 USD failed.");
  });
});

describe("POST /api/helper Continue", () => {
  const EARLIER = "22222222-2222-4222-8222-222222222222";
  /** A model that makes the same failing call until the loop guard stops it, then answers. */
  const looping = () => {
    let call = 0;
    mocks.stream.mockImplementation(() => {
      call += 1;
      if (call > 3) return fakeStream(["Here's how far I got."]);
      return {
        async *[Symbol.asyncIterator]() { /* no text */ },
        finalMessage: async () => ({ model: "claude-sonnet-5-5", stop_reason: "tool_use", content: [{ type: "tool_use", id: `t${call}`, name: "open_page", input: { path: "/made-up", label: "Nope" } }], usage: { input_tokens: 1, output_tokens: 1 } }),
      };
    });
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubEnv("SUPABASE_SECRET_KEY", "test-secret");
    vi.spyOn(console, "info").mockImplementation(() => {});
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "user-1" } } });
    mocks.fetchAccessEntitlements.mockResolvedValue({ rows: [], error: null });
    consumeWith(charged);
    mocks.stream.mockImplementation(() => fakeStream(["Picking up: step 3."]));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("never charges a reply that was only a visual, and says what it's for", async () => {
    let call = 0;
    mocks.stream.mockImplementation(() => {
      call += 1;
      if (call > 1) return { async *[Symbol.asyncIterator]() { /* no words */ }, finalMessage: async () => ({ model: "claude-sonnet-5-5", stop_reason: "end_turn", content: [], usage: { input_tokens: 1, output_tokens: 1 } }) };
      return {
        async *[Symbol.asyncIterator]() { /* no words */ },
        finalMessage: async () => ({ model: "claude-sonnet-5-5", stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "show_artifact", input: { kind: "mermaid", title: "Cycle", content: "flowchart TD\n  A -->" } }], usage: { input_tokens: 1, output_tokens: 1 } }),
      };
    });
    const sent = await events(await POST(request(siteBody("draw the water cycle"))));
    expect(sent.map((event) => event.type)).toEqual(expect.arrayContaining(["artifact", "text", "done"]));
    expect(sent.find((event) => event.type === "text")).toMatchObject({ text: VISUAL_ONLY_TEXT });
    expect(sent.some((event) => event.type === "error")).toBe(false);
    expect(mocks.adminRpc).toHaveBeenCalledWith("release_helper_credits", { p_user_id: "user-1", p_charge_id: CHARGE });
  });

  it("gives a wound-down reply a ticket that only the server can read", async () => {
    looping();
    const done = (await events(await POST(request(siteBody("build five sets"))))).at(-1)!;
    expect(done).toMatchObject({ type: "done", more: true, ticket: expect.stringMatching(new RegExp(`^${CHARGE}\\.`)) });
    expect(readContinueTicket(done.ticket as string, "user-1")).toBe(CHARGE);
  });

  it("gives back the wound-down reply's charge once the continuation arrives, so the pair costs one message", async () => {
    const body = { page: "/", messages: [{ role: "user", text: "build five sets" }, { role: "assistant", text: "Two done." }, { role: "user", text: HELPER_CONTINUE_TEXT }], continueTicket: issueContinueTicket("user-1", EARLIER) };
    await (await POST(request(body))).text();
    expect(mocks.adminRpc).toHaveBeenCalledWith("release_helper_credits", { p_user_id: "user-1", p_charge_id: EARLIER });
    // Not for another user's ticket, an ordinary message, or when the continuation never arrives.
    mocks.adminRpc.mockClear();
    await (await POST(request({ ...body, continueTicket: issueContinueTicket("user-2", EARLIER) }))).text();
    await (await POST(request({ ...body, messages: [...body.messages.slice(0, -1), { role: "user", text: "and two more" }] }))).text();
    mocks.stream.mockImplementation(() => { throw new Error("down"); });
    await (await POST(request(body))).text();
    expect(mocks.adminRpc.mock.calls.filter(([, args]) => (args as { p_charge_id?: string }).p_charge_id === EARLIER)).toHaveLength(0);
  });
});

describe("POST /api/helper for signed-out visitors", () => {
  const GUEST = "22222222-2222-4222-8222-222222222222";
  const guestOk = { status: "ok", left: 4, week_start: "2026-11-30", usage_date: "2026-12-02" };
  const guestCalls = (name: string) => mocks.adminRpc.mock.calls.filter(([called]) => called === name);
  const guestRequest = (body: unknown, cookie?: string) => new Request("https://pastpaperprep.com/api/helper", {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": "203.0.113.9", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
  const guestRpc = (data: unknown) => mocks.adminRpc.mockImplementation(async (name: string) => name === "consume_helper_guest" ? { data, error: null } : { data: null, error: null });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubEnv("SUPABASE_SECRET_KEY", "test-secret");
    vi.spyOn(console, "info").mockImplementation(() => {});
    mocks.getClaims.mockResolvedValue({ data: { claims: null } });
    guestRpc(guestOk);
    mocks.stream.mockImplementation(() => fakeStream(["Every past paper ", "is free."]));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("answers on the same model as accounts, counts the message by hashed keys, and sets the browser cookie once", async () => {
    const response = await POST(guestRequest(siteBody("what's free?")));
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toMatch(/^ppp_pepper_guest=[0-9a-f-]{36}; Path=\/api\/helper; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax$/);
    expect((await events(response)).at(-1)).toEqual({ type: "done", guest: { left: 4, limit: 15 } });
    const [, args] = guestCalls("consume_helper_guest")[0] as [string, Record<string, unknown>];
    expect(args.p_guest_key).toMatch(/^[0-9a-f]{64}$/);
    expect(args.p_network_key).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(args)).not.toContain("203.0.113.9");
    expect(args).toMatchObject({ p_guest_limit: 15, p_network_limit: 200 });
    const call = mocks.stream.mock.calls[0][0] as { model: string; messages: unknown[]; tools: Array<{ name: string }> };
    expect(call.model).toBe("claude-sonnet-5-5");
    expect(JSON.stringify(call.messages)).toContain("The student is not signed in");
    expect(mocks.fetchAccessEntitlements).not.toHaveBeenCalled();
    expect(mocks.billingNote).not.toHaveBeenCalled();

    const again = await POST(guestRequest(siteBody("and plans?"), `ppp_pepper_guest=${GUEST}`));
    expect(again.headers.get("set-cookie")).toBeNull();
    await again.text();
    const [, second] = guestCalls("consume_helper_guest")[1] as [string, Record<string, unknown>];
    expect(second.p_network_key).toBe(args.p_network_key);
    expect(second.p_guest_key).not.toBe(args.p_guest_key);
  });

  it("asks a guest who has used the week's messages to sign up", async () => {
    guestRpc({ status: "limit", reason: "guest" });
    const response = await POST(guestRequest(siteBody(), `ppp_pepper_guest=${GUEST}`));
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ signIn: true, reason: "guest", guest: { left: 0, limit: 15 } });
    expect(mocks.stream).not.toHaveBeenCalled();
  });

  it("falls back to the sign-in panel when guest messages are off, unreadable or unkeyed", async () => {
    for (const data of [{ status: "disabled" }, null]) {
      guestRpc(data);
      const response = await POST(guestRequest(siteBody()));
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ signIn: true });
    }
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    mocks.adminRpc.mockClear();
    expect((await POST(guestRequest(siteBody()))).status).toBe(401);
    expect(guestCalls("consume_helper_guest")).toHaveLength(0);
    expect(mocks.stream).not.toHaveBeenCalled();
  });

  it("gives the message back when no words reached the guest", async () => {
    mocks.stream.mockImplementation(() => fakeStream([], "refusal"));
    await (await POST(guestRequest(siteBody(), `ppp_pepper_guest=${GUEST}`))).text();
    const [, args] = guestCalls("release_helper_guest")[0] as [string, Record<string, unknown>];
    expect(args).toMatchObject({ p_week_start: "2026-11-30", p_usage_date: "2026-12-02" });
    expect(args.p_guest_key).toMatch(/^[0-9a-f]{64}$/);
  });

  it("opens exact pages by the rules for free, without counting a message", async () => {
    const lines = await events(await POST(guestRequest({ page: "/", messages: [{ role: "user", text: "igcse maths 0580" }] })));
    expect(lines.at(-1)).toEqual({ type: "done", rules: true });
    expect(guestCalls("consume_helper_guest")).toHaveLength(0);
    expect((mocks.capture.mock.calls[0][0] as { meta: Record<string, unknown>; userId: unknown }).meta).toMatchObject({ guest: true, rules: true });
  });
});
