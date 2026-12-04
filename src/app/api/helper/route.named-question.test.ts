import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// These tests cover banner mode (ANALYTICS_CONSENT_REQUIRED = true), the path a revert brings back.
vi.mock("@/lib/analytics-consent", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/analytics-consent")>()), ANALYTICS_CONSENT_REQUIRED: true }));

const mocks = vi.hoisted(() => ({
  getClaims: vi.fn(),
  rpc: vi.fn(),
  adminRpc: vi.fn(),
  fetchAccessEntitlements: vi.fn(),
  loadHelperContext: vi.fn(),
  stream: vi.fn(),
  after: vi.fn(),
  capture: vi.fn<(input: unknown) => Promise<void>>(async () => {}),
  billingNote: vi.fn<(userId: string) => Promise<string | null>>(async () => null),
  resolveNamedQuestion: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: mocks.after }));
vi.mock("@/lib/helper/llm-analytics", () => ({ captureHelperGenerations: mocks.capture }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getClaims: mocks.getClaims }, rpc: mocks.rpc }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: mocks.adminRpc }) }));
vi.mock("@/lib/helper/account-note", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/helper/account-note")>()), billingNote: mocks.billingNote }));
vi.mock("@/lib/custom-bundle-access", () => ({ fetchAccessEntitlements: mocks.fetchAccessEntitlements }));
vi.mock("@/lib/helper/named-question", () => ({ resolveNamedQuestion: mocks.resolveNamedQuestion }));
vi.mock("@/lib/helper/context", () => {
  class HelperAccessError extends Error {}
  return { HelperAccessError, loadHelperContext: mocks.loadHelperContext };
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

const CHARGE = "11111111-1111-4111-8111-111111111111";
const charged = { status: "ok", charge_id: CHARGE, week_start: "2026-11-23", plan_left: 140, pack_left: 0 };
const consumeWith = (data: unknown) => mocks.adminRpc.mockImplementation(async (name: string) => name === "consume_helper_credits" ? { data, error: null } : { data: true, error: null });
const siteBody = (text = "what is a vector?") => ({ page: "/", messages: [{ role: "user", text }] });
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

const NAMED = { kind: "attach", bank: "igcse", questionId: "q7", label: "2024 May/June · Paper 42 · Question 2", focusPath: "/banks/igcse?year=2024&focus=q7", onScreen: false };
const bankBody = (text: string, extra: Record<string, unknown> = {}) => ({ page: "/banks/igcse", messages: [{ role: "user", text }], ...extra });

describe("POST /api/helper: a question the student names in the site chat", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.spyOn(console, "info").mockImplementation(() => {});
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "user-1" } } });
    mocks.fetchAccessEntitlements.mockResolvedValue({ rows: [], error: null });
    consumeWith(charged);
    mocks.loadHelperContext.mockResolvedValue({
      bank: "igcse", questionId: "q7", freePreview: false, label: "L", subject: "Maths", qualification: "Cambridge IGCSE",
      marks: 3, questionImages: [], markschemeImages: ["ms"], explanation: null, omitted: { question: 0, markscheme: 0 },
    });
    mocks.stream.mockImplementation(() => fakeStream(["Yes, ", "that scores."]));
    mocks.resolveNamedQuestion.mockResolvedValue(null);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("attaches the named question, opens it in the bank and answers from its mark scheme", async () => {
    mocks.resolveNamedQuestion.mockResolvedValue(NAMED);
    const lines = await events(await POST(request(bankBody("0580/42/M/J/24 q2 can I say x = 4?", { recent: { bank: "igcse", questionId: "q3" } }))));
    expect(mocks.resolveNamedQuestion).toHaveBeenCalledWith({ messages: [{ role: "user", text: "0580/42/M/J/24 q2 can I say x = 4?" }], page: "/banks/igcse", recent: { bank: "igcse", questionId: "q3" } });
    expect(mocks.loadHelperContext).toHaveBeenCalledWith("igcse", "q7", []);
    expect(lines.slice(0, 2)).toEqual([
      { type: "attach", question: { bank: "igcse", questionId: "q7", label: NAMED.label, freePreview: false } },
      { type: "navigate", kind: "bank", path: NAMED.focusPath, label: NAMED.label, bank: "igcse" },
    ]);
    expect(lines.at(-1)).toMatchObject({ type: "done", cost: 10 });
    const messages = mocks.stream.mock.calls[0][0].messages as Array<{ role: string; content: unknown }>;
    expect(JSON.stringify(messages[0].content)).toContain("ephemeral");
    expect(String(messages.at(-1)!.content)).toContain("don't say you can't see it");
    expect((mocks.capture.mock.calls[0][0] as { meta: Record<string, unknown> }).meta).toMatchObject({ surface: "question", named: true, navigated: true });
  });

  it("doesn't reopen a question that's already on the student's screen", async () => {
    mocks.resolveNamedQuestion.mockResolvedValue({ ...NAMED, onScreen: true });
    const lines = await events(await POST(request(bankBody("can I say x = 4?"))));
    expect(lines.map((line) => line.type)).toEqual(["attach", "text", "text", "done"]);
  });

  it("asks for a missing piece by the rules, free and without the model", async () => {
    mocks.resolveNamedQuestion.mockResolvedValue({ kind: "ask", reply: "To pull up that exact question, which time zone is it: TZ1 or TZ2?" });
    const lines = await events(await POST(request(bankBody("2026 paper 2 question 3"))));
    expect(lines).toEqual([{ type: "text", text: "To pull up that exact question, which time zone is it: TZ1 or TZ2?" }, { type: "done", rules: true }]);
    expect(mocks.stream).not.toHaveBeenCalled();
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });

  it("says where a named question is when the plan doesn't cover it", async () => {
    mocks.resolveNamedQuestion.mockResolvedValue(NAMED);
    mocks.loadHelperContext.mockRejectedValueOnce(new HelperAccessError("no"));
    const lines = await events(await POST(request(bankBody("0580/42/M/J/24 q2"))));
    expect(lines[0]).toEqual({ type: "navigate", kind: "bank", path: NAMED.focusPath, label: NAMED.label, bank: "igcse" });
    expect(lines[1]).toEqual({ type: "text", text: expect.stringContaining("isn't in your plan's years") });
    expect(mocks.stream).not.toHaveBeenCalled();
  });

  it("keeps the site chat's attached question for follow-ups, and swaps it when another is named", async () => {
    const followUp = bankBody("why does that work?", { question: { bank: "igcse", questionId: "q7" }, named: true });
    await (await POST(request(followUp))).text();
    expect(mocks.resolveNamedQuestion).toHaveBeenLastCalledWith(expect.objectContaining({ recent: { bank: "igcse", questionId: "q7" } }));
    expect(mocks.loadHelperContext).toHaveBeenLastCalledWith("igcse", "q7", []);

    mocks.resolveNamedQuestion.mockResolvedValue({ ...NAMED, questionId: "q8", focusPath: "/banks/igcse?focus=q8" });
    const lines = await events(await POST(request(followUp)));
    expect(mocks.loadHelperContext).toHaveBeenLastCalledWith("igcse", "q8", []);
    expect(lines[0]).toMatchObject({ type: "attach", question: { questionId: "q8" } });
  });

  it("leaves Ask Pepper's own question and guests alone", async () => {
    await (await POST(request(bankBody("question 3 2024", { question: { bank: "igcse", questionId: "q1" }, mode: "chat" })))).text();
    mocks.getClaims.mockResolvedValue({ data: { claims: null } });
    await (await POST(request(siteBody("0580/42/M/J/24 q2")))).text();
    expect(mocks.resolveNamedQuestion).not.toHaveBeenCalled();
  });
});
