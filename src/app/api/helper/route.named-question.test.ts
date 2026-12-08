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
  resolveNamedQuestion: vi.fn(),
  fullPaperLink: vi.fn<(...args: unknown[]) => Promise<string | null>>(async () => null),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: mocks.after }));
vi.mock("@/lib/helper/llm-analytics", () => ({ captureHelperGenerations: mocks.capture }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getClaims: mocks.getClaims }, rpc: mocks.rpc }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: mocks.adminRpc }) }));
vi.mock("@/lib/helper/account-note", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/helper/account-note")>()), billingNote: mocks.billingNote }));
vi.mock("@/lib/custom-bundle-access", () => ({ fetchAccessEntitlements: mocks.fetchAccessEntitlements }));
vi.mock("@/lib/helper/named-question", () => ({ resolveNamedQuestion: mocks.resolveNamedQuestion, fullPaperLink: mocks.fullPaperLink }));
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

const CHARGE = "11111111-1111-4111-8111-111111111111";
const charged = { status: "ok", charge_id: CHARGE, week_start: "2026-11-23", plan_left: 140, pack_left: 0 };
const consumeWith = (data: unknown) => mocks.adminRpc.mockImplementation(async (name: string) => name === "consume_helper_credits" ? { data, error: null } : { data: true, error: null });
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

const NAMED = { kind: "attach", bank: "igcse", bankTitle: "IGCSE Mathematics 0580", questionId: "q7", number: 2, label: "2024 May/June · Paper 42 · Question 2", focusPath: "/banks/igcse?year=2024&focus=q7", onScreen: false };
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
    // The reply comes first in the logged output (a marking reply's "Mark: x/y" line must stay first); the opened page after.
    const output = (mocks.capture.mock.calls[0][0] as { conversation: { output: string } }).conversation.output;
    expect(output.startsWith("Yes, that scores.")).toBe(true);
    expect(output).toContain(NAMED.focusPath);
  });

  it("saves Pepper's mark as a score for a named question it opened (attach → mark → save)", async () => {
    mocks.resolveNamedQuestion.mockResolvedValue(NAMED);
    mocks.stream.mockImplementation(() => fakeStream(["Mark: 2 / 3\n", "✓ M1 (a) right method\n", "✗ A1 (a) slip\n", "✓ B1 (b) correct"]));
    const lines = await events(await POST(request(bankBody("I got x = 4 and y = 2", { mode: "mark", named: true, question: { bank: "igcse", questionId: "q3" } }))));
    // The "[Opened …]" note goes ahead of the reply in the transcript, but the score is read from Pepper's words.
    expect(lines.map((line) => line.type)).toEqual(["attach", "navigate", "text", "text", "text", "text", "score", "done"]);
    expect(lines.at(-2)).toEqual({ type: "score", bank: "igcse", questionId: "q7", result: { grade: "partly", source: "pepper", earned: 2, available: 3 } });
    expect(mocks.adminRpc).toHaveBeenCalledWith("record_practice_result", expect.objectContaining({
      p_user_id: "user-1", p_bank_slug: "igcse", p_question_id: "q7", p_source: "pepper", p_grade: "partly", p_marks_earned: 2, p_marks_available: 3,
    }));
  });

  it("doesn't reopen a question that's already on the student's screen", async () => {
    mocks.resolveNamedQuestion.mockResolvedValue({ ...NAMED, onScreen: true });
    const lines = await events(await POST(request(bankBody("can I say x = 4?"))));
    expect(lines.map((line) => line.type)).toEqual(["attach", "text", "done"]);
  });

  it("asks for a missing piece by the rules, free and without the model", async () => {
    mocks.resolveNamedQuestion.mockResolvedValue({ kind: "ask", reply: "To pull up that exact question, which time zone is it: TZ1 or TZ2?" });
    const lines = await events(await POST(request(bankBody("2026 paper 2 question 3"))));
    expect(lines).toEqual([{ type: "text", text: "To pull up that exact question, which time zone is it: TZ1 or TZ2?" }, { type: "done", rules: true }]);
    expect(mocks.stream).not.toHaveBeenCalled();
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });

  it("offers the free full past paper or a plan when the plan doesn't cover a named question", async () => {
    mocks.resolveNamedQuestion.mockResolvedValue(NAMED);
    mocks.loadHelperContext.mockRejectedValueOnce(new HelperAccessError("no"));
    mocks.fullPaperLink.mockResolvedValueOnce("/past-papers/igcse-maths-0580/2024-may-june-paper-42#q2");
    const lines = await events(await POST(request(bankBody("0580/42/M/J/24 q2"))));
    expect(mocks.fullPaperLink).toHaveBeenCalledWith("igcse", "q7", 2);
    expect(lines).toEqual([
      { type: "text", text: "That's 2024 May/June · Paper 42 · Question 2. It isn't in your plan, so I can't use its mark scheme here. Open it in the full past paper to see it with its mark scheme for free, or unlock IGCSE Mathematics 0580 and I'll go through it with you here." },
      { type: "navigate", kind: "page", path: "/past-papers/igcse-maths-0580/2024-may-june-paper-42#q2", label: "Full past paper · Question 2", bank: "igcse", offer: true },
      { type: "navigate", kind: "page", path: expect.stringMatching(/^\/pricing\?(?:product=[^&]+&)?from=pepper_locked$/), label: "Plans for IGCSE Mathematics 0580", bank: "igcse", offer: true },
      { type: "done", rules: true },
    ]);
    expect(mocks.stream).not.toHaveBeenCalled();
    expect(mocks.adminRpc).not.toHaveBeenCalled();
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

  it("saves Pepper's mark for a question the student named in the site chat (with #602's practice results)", async () => {
    // 1. They name it: the rules attach it and it opens.
    mocks.resolveNamedQuestion.mockResolvedValue(NAMED);
    const named = await events(await POST(request(bankBody("0580/42/M/J/24 q2"))));
    expect(named.slice(0, 2).map((line) => line.type)).toEqual(["attach", "navigate"]);
    // 2. They send a photo of their working: the chat carries the attached question, Pepper marks it and the score saves.
    mocks.resolveNamedQuestion.mockClear();
    mocks.stream.mockImplementation(() => fakeStream(["Mark: 2/3\n", "✓ M1 method\n✗ A1 answer"]));
    const marked = await events(await POST(request({ ...bankBody("Mark my answer"), mode: "mark", question: { bank: "igcse", questionId: "q7" }, named: true, image: "data:image/png;base64,iVBORw0KGgo=" })));
    expect(mocks.resolveNamedQuestion).not.toHaveBeenCalled();
    expect(mocks.loadHelperContext).toHaveBeenLastCalledWith("igcse", "q7", []);
    expect(marked.find((line) => line.type === "score")).toMatchObject({ bank: "igcse", questionId: "q7", result: { source: "pepper", earned: 2, available: 3 } });
    expect(mocks.adminRpc).toHaveBeenCalledWith("record_practice_result", expect.objectContaining({ p_bank_slug: "igcse", p_question_id: "q7" }));
  });

  it("leaves Ask Pepper's own question alone", async () => {
    await (await POST(request(bankBody("question 3 2024", { question: { bank: "igcse", questionId: "q1" }, mode: "chat" })))).text();
    expect(mocks.resolveNamedQuestion).not.toHaveBeenCalled();
  });

  describe("signed-out visitors", () => {
    const guestRequest = (body: unknown) => new Request("https://pastpaperprep.com/api/helper", {
      method: "POST", headers: { "content-type": "application/json", "x-real-ip": "203.0.113.9" }, body: JSON.stringify(body),
    });
    beforeEach(() => {
      vi.stubEnv("SUPABASE_SECRET_KEY", "test-secret");
      mocks.getClaims.mockResolvedValue({ data: { claims: null } });
      mocks.adminRpc.mockImplementation(async (name: string) => name === "consume_helper_guest" ? { data: { status: "ok", left: 4, week_start: "2026-11-30", usage_date: "2026-12-04" }, error: null } : { data: null, error: null });
    });

    it("get a free-year question they name, answered from its mark scheme on their guest messages", async () => {
      mocks.resolveNamedQuestion.mockResolvedValue({ ...NAMED, onScreen: true });
      mocks.loadHelperContext.mockResolvedValueOnce({ ...(await mocks.loadHelperContext.getMockImplementation()?.()), freePreview: true });
      const lines = await events(await POST(guestRequest(bankBody("0580/42/M/J/24 q2 can I say x = 4?"))));
      expect(mocks.loadHelperContext).toHaveBeenCalledWith("igcse", "q7", []);
      expect(lines[0]).toMatchObject({ type: "attach", question: { questionId: "q7", freePreview: true } });
      expect(lines.at(-1)).toEqual({ type: "done", guest: { left: 4, limit: 15 } });

      // The follow-up carries the attached question.
      const followUp = await POST(guestRequest(bankBody("why?", { question: { bank: "igcse", questionId: "q7" }, named: true })));
      expect(followUp.status).toBe(200);
      await followUp.text();
    });

    it("can use Ask Pepper on a question they can open, on their guest messages; a photo still needs an account", async () => {
      const lines = await events(await POST(guestRequest(bankBody("why?", { question: { bank: "igcse", questionId: "q7" } }))));
      expect(mocks.loadHelperContext).toHaveBeenCalledWith("igcse", "q7", []);
      expect(mocks.resolveNamedQuestion).not.toHaveBeenCalled();
      expect(lines.at(-1)).toEqual({ type: "done", guest: { left: 4, limit: 15 } });
      const photo = `data:image/jpeg;base64,${"A".repeat(40)}`;
      expect((await POST(guestRequest(bankBody("mark this", { question: { bank: "igcse", questionId: "q7" }, mode: "mark", image: photo })))).status).toBe(401);
    });

    it("are refused a question they can't open from Ask Pepper", async () => {
      mocks.loadHelperContext.mockRejectedValueOnce(new HelperAccessError("no"));
      expect((await POST(guestRequest(bankBody("why?", { question: { bank: "igcse", questionId: "q9" } })))).status).toBe(403);
    });

    it("are offered the full past paper or plans for a question outside the free years", async () => {
      mocks.resolveNamedQuestion.mockResolvedValue(NAMED);
      mocks.loadHelperContext.mockRejectedValueOnce(new HelperAccessError("no"));
      const lines = await events(await POST(guestRequest(bankBody("0580/42/M/J/24 q2"))));
      expect(lines[0]).toEqual({ type: "text", text: "That's 2024 May/June · Paper 42 · Question 2. It isn't in the free years, so I can't use its mark scheme here. Unlock IGCSE Mathematics 0580 and I'll go through it with you here, mark scheme and all." });
      expect(lines.filter((line) => line.offer).map((line) => line.label)).toEqual(["Plans for IGCSE Mathematics 0580"]);
      expect(mocks.adminRpc).not.toHaveBeenCalled();
    });
  });
});
