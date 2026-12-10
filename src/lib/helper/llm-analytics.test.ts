import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ consent: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server-conversion-analytics", () => ({ hasCurrentConsent: mocks.consent }));

import { buildGenerationProperties, replyTotalProperties, captureHelperGenerations, conversationProperties, type HelperRoundStats } from "@/lib/helper/llm-analytics";

const round: HelperRoundStats = { round: 0, model: "claude-sonnet-5-5", stopReason: "end_turn", inputTokens: 10, outputTokens: 20, cacheReadTokens: 5, cacheWriteTokens: 2, latencyMs: 1234, error: false };
const meta = { surface: "question" as const, mode: "hint", photo: true, bank: "igcse", refused: false, navigated: false, creditsReserved: 20, creditsSpent: 20, tier: "free" };
const fetchMock = vi.fn();
const sent = () => JSON.parse(fetchMock.mock.calls[0][1].body as string) as { api_key: string; batch: Array<{ event: string; distinct_id: string; properties: Record<string, unknown> }> };

describe("helper LLM analytics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("POSTHOG_PROJECT_TOKEN", "phc_test");
    vi.stubEnv("POSTHOG_HOST", "");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "");
    vi.stubGlobal("fetch", fetchMock.mockResolvedValue(new Response("{}")));
    mocks.consent.mockResolvedValue(false);
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("uses PostHog's documented $ai_generation property names", () => {
    const p = buildGenerationProperties("trace", { ...round, httpStatus: 529, error: true }, 2, meta, false);
    expect(p).toMatchObject({
      $ai_trace_id: "trace", $ai_model: "claude-sonnet-5-5", $ai_provider: "anthropic", $ai_input_tokens: 10, $ai_output_tokens: 20,
      $ai_cache_read_input_tokens: 5, $ai_cache_creation_input_tokens: 2, $ai_latency: 1.234, $ai_stop_reason: "end_turn",
      $ai_is_error: true, $ai_http_status: 529, $geoip_disable: true, $process_person_profile: false,
      surface: "question", mode: "hint", photo: true, bank: "igcse", round: 0, rounds_total: 2, refused: false, navigated: false, credits_reserved: 20, credits_spent: 20, tier: "free",
    });
  });

  it("records why a reply was wound down, its tool counts and a Continue press, and drops bad values", () => {
    const p = buildGenerationProperties("t", round, 1, { ...meta, stopped: "loop", toolCalls: 4, toolErrors: 1, toolRepeats: 2, continued: true }, false);
    expect(p).toMatchObject({ stopped: "loop", tool_calls: 4, tool_errors: 1, tool_repeats: 2, continued: true });
    const bad = buildGenerationProperties("t", round, 1, { ...meta, stopped: "whatever", toolCalls: -1, toolErrors: 1.5, continued: false } as never, false);
    for (const key of ["stopped", "tool_calls", "tool_errors", "continued"]) expect(bad).not.toHaveProperty(key);
  });

  it("counts a round's web searches, and drops bad counts", () => {
    expect(buildGenerationProperties("t", { ...round, webSearches: 2 }, 1, meta, false)).toMatchObject({ web_searches: 2 });
    for (const webSearches of [0, -1, 1.5, 1001]) expect(buildGenerationProperties("t", { ...round, webSearches }, 1, meta, false)).not.toHaveProperty("web_searches");
  });

  it("counts a reply's attached files and PDFs, and drops bad counts", () => {
    expect(buildGenerationProperties("t", round, 1, { ...meta, files: 2, pdfs: 1 }, false)).toMatchObject({ files: 2, pdfs: 1 });
    for (const visuals of [0, -1, 1.5, 11]) expect(replyTotalProperties({ ...meta, visuals })).toEqual({});
  });

  it("never carries content fields, even when passed", () => {
    const dirty = { ...round, $ai_input: "secret", prompt: "secret", text: "secret" } as unknown as HelperRoundStats;
    const dirtyMeta = { ...meta, reply: "secret", question: "secret", bank: "secret question text!" } as never;
    const p = buildGenerationProperties("t", dirty, 1, dirtyMeta, false);
    expect(JSON.stringify(p)).not.toContain("secret");
    for (const key of ["$ai_input", "$ai_output_choices", "$ai_output", "prompt", "text", "reply", "question", "bank"]) expect(p).not.toHaveProperty(key);
  });

  it("sends a reply's visuals once, on its last round, so a sum counts each visual once", async () => {
    await captureHelperGenerations({ userId: "u1", browserConsent: false, rounds: [round, { ...round, round: 1 }, { ...round, round: 2 }], meta: { ...meta, visuals: 1 } });
    const visuals = sent().batch.map((e) => e.properties.visuals);
    expect(visuals).toEqual([undefined, undefined, 1]);
  });

  it("ties events to the account only when this browser opted in and the account's acceptance is current", async () => {
    mocks.consent.mockResolvedValue(true);
    await captureHelperGenerations({ userId: "u1", browserConsent: true, rounds: [round, { ...round, round: 1 }], meta });
    expect(mocks.consent).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe("https://us.i.posthog.com/batch/");
    const body = sent();
    expect(body.api_key).toBe("phc_test");
    expect(body.batch).toHaveLength(2);
    expect(body.batch.every((e) => e.event === "$ai_generation" && e.distinct_id === "account:u1" && e.properties.$process_person_profile === true)).toBe(true);
    expect(new Set(body.batch.map((e) => e.properties.$ai_trace_id)).size).toBe(1);
  });

  it("stays anonymous when this browser hasn't opted in, even if the account once accepted (no lookup)", async () => {
    mocks.consent.mockResolvedValue(true);
    await captureHelperGenerations({ userId: "u1", browserConsent: false, rounds: [round], meta });
    expect(mocks.consent).not.toHaveBeenCalled();
    const [event] = sent().batch;
    expect(event.distinct_id).toMatch(/^anon:[0-9a-f-]{36}$/);
    expect(event.properties.$process_person_profile).toBe(false);
    expect(event.properties.user_id).toBe("u1");
  });

  it("links a guest's events to their browser's analytics id only when the browser allows analytics", async () => {
    const id = "0192f6a4-1c2b-7d3e-8f40-123456789abc";
    await captureHelperGenerations({ userId: null, browserConsent: true, guestAnalyticsId: id, rounds: [round], meta });
    expect(sent().batch[0]).toMatchObject({ distinct_id: id, properties: { $process_person_profile: false } });
    for (const input of [
      { userId: null, browserConsent: false, guestAnalyticsId: id },
      { userId: null, browserConsent: true, guestAnalyticsId: "account:u1" },
      { userId: "u1", browserConsent: true, guestAnalyticsId: id },
    ]) {
      fetchMock.mockClear();
      await captureHelperGenerations({ ...input, rounds: [round], meta });
      expect(sent().batch[0].distinct_id, JSON.stringify(input)).toMatch(/^anon:[0-9a-f-]{36}$/);
    }
  });

  it("counts a reply the student stopped as cancelled, not as a model error", () => {
    const p = buildGenerationProperties("t", { ...round, error: false, cancelled: true }, 1, { ...meta, creditsSpent: 20 }, false);
    expect(p).toMatchObject({ $ai_is_error: false, cancelled: true, credits_reserved: 20, credits_spent: 20 });
    expect(buildGenerationProperties("t", round, 1, { ...meta, creditsSpent: 0 }, false)).toMatchObject({ credits_reserved: 20, credits_spent: 0 });
  });

  it("carries the account id but no person profile without consent", async () => {
    await captureHelperGenerations({ userId: "u1", browserConsent: true, rounds: [round], meta });
    const [event] = sent().batch;
    expect(event.distinct_id).toMatch(/^anon:[0-9a-f-]{36}$/);
    expect(event.properties.user_id).toBe("u1");
    expect(JSON.stringify(event)).not.toContain("account:");
    expect(event.properties.$process_person_profile).toBe(false);
  });

  it("does nothing without a token and swallows fetch failures", async () => {
    vi.stubEnv("POSTHOG_PROJECT_TOKEN", "");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "");
    await captureHelperGenerations({ userId: "u1", browserConsent: true, rounds: [round], meta });
    expect(fetchMock).not.toHaveBeenCalled();
    vi.stubEnv("POSTHOG_PROJECT_TOKEN", "phc_test");
    fetchMock.mockRejectedValue(new Error("down"));
    await expect(captureHelperGenerations({ userId: "u1", browserConsent: true, rounds: [round], meta })).resolves.toBeUndefined();
  });

  it("logs the exchange's text on the last round only, with photos reduced to a marker", async () => {
    await captureHelperGenerations({
      userId: null,
      browserConsent: false,
      rounds: [round, { ...round, round: 1 }],
      meta: { surface: "site", guest: true },
      conversation: { input: [{ role: "user", text: "what's free? data:image/png;base64,AAAA" }], output: "Past papers." },
    });
    const { batch } = sent();
    expect(batch[0].properties.$ai_input).toBeUndefined();
    expect(batch[1].properties.$ai_input).toEqual([{ role: "user", content: "what's free? [photo]" }]);
    expect(batch[1].properties.$ai_output_choices).toEqual([{ role: "assistant", content: "Past papers." }]);
    expect(batch[1].properties.guest).toBe(true);
    expect(batch[1].properties.user_id).toBeUndefined();
  });

  it("keeps the logged text bounded, and logs none when switched off", () => {
    const long = { input: Array.from({ length: 20 }, (_, i) => ({ role: "user" as const, text: `${i} ${"x".repeat(5000)}` })), output: "ok" };
    const props = conversationProperties(long, true) as { $ai_input: Array<{ content: string }> };
    expect(props.$ai_input).toHaveLength(12);
    expect(props.$ai_input[0].content.startsWith("8 ")).toBe(true);
    expect(props.$ai_input[0].content.length).toBeLessThanOrEqual(4001);
    expect(conversationProperties(long, false)).toEqual({});
    expect(conversationProperties(undefined, true)).toEqual({});
  });

  it("groups a chat's messages into one PostHog session, only for a well-formed chat id", () => {
    const chat = "0f8fad5b-d9cb-469f-a165-70867728950e";
    expect(buildGenerationProperties("t", round, 1, { ...meta, chat }, false).$ai_session_id).toBe(chat);
    expect(buildGenerationProperties("t", round, 1, { ...meta, chat: "not-a-uuid <script>" }, false)).not.toHaveProperty("$ai_session_id");
    expect(buildGenerationProperties("t", round, 1, meta, false)).not.toHaveProperty("$ai_session_id");
  });
});
