import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClient, getClaims, from, savedUpsert, attemptUpsert, deleteEq, recordPracticeResult, clearPracticeResult } = vi.hoisted(() => ({
  recordPracticeResult: vi.fn(),
  clearPracticeResult: vi.fn(),
  createClient: vi.fn(),
  getClaims: vi.fn(),
  from: vi.fn(),
  savedUpsert: vi.fn(),
  attemptUpsert: vi.fn(),
  deleteEq: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/practice-results-server", () => ({ recordPracticeResult, clearPracticeResult }));

import { POST } from "@/app/api/study-state/route";

const request = (body: unknown) => new Request("https://pastpaperprep.com/api/study-state", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

describe("POST /api/study-state", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getClaims.mockResolvedValue({ data: { claims: { sub: "user-id" } } });
    savedUpsert.mockResolvedValue({ error: null });
    attemptUpsert.mockResolvedValue({ error: null });
    deleteEq.mockResolvedValue({ error: null });
    recordPracticeResult.mockResolvedValue(true);
    from.mockImplementation((table: string) => {
      if (table === "saved_questions") {
        const deletion = { eq: vi.fn(() => deletion) };
        deletion.eq.mockImplementationOnce(() => deletion).mockImplementationOnce(() => deletion).mockImplementationOnce(deleteEq);
        return { upsert: savedUpsert, delete: vi.fn(() => deletion) };
      }
      if (table === "attempts") return { upsert: attemptUpsert };
      throw new Error(`Unexpected table ${table}`);
    });
    createClient.mockResolvedValue({ auth: { getClaims }, from });
  });

  it("rejects unauthenticated and non-canonical question mutations", async () => {
    getClaims.mockResolvedValueOnce({ data: { claims: {} } });
    const unauthenticated = await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "save" }));
    const invalid = await POST(request({ bank: "ib-sl", questionId: "made-up", action: "save" }));

    expect(unauthenticated.status).toBe(401);
    expect(invalid.status).toBe(400);
    expect(savedUpsert).not.toHaveBeenCalled();
  });

  it("records a self-grade as practised plus a result written by the server", async () => {
    const response = await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "grade", grade: "partly" }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ saved: false, attempted: true, result: { grade: "partly", source: "self" } });
    expect(attemptUpsert).toHaveBeenCalledWith({ user_id: "user-id", bank_slug: "ib-sl", question_id: "2026-may-p1-tz1-q1" }, expect.anything());
    expect(recordPracticeResult).toHaveBeenCalledWith({ userId: "user-id", bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", source: "self", grade: "partly" });
  });

  it("takes back the student's own pick and returns the result now shown", async () => {
    clearPracticeResult.mockResolvedValueOnce({ ok: true, result: { grade: "missed", source: "self" } });
    const response = await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "ungrade" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ saved: false, attempted: true, result: { grade: "missed", source: "self" } });
    expect(clearPracticeResult).toHaveBeenCalledWith({ userId: "user-id", bank: "ib-sl", questionId: "2026-may-p1-tz1-q1" });
    expect(attemptUpsert).not.toHaveBeenCalled();
    clearPracticeResult.mockResolvedValueOnce({ ok: false, result: null });
    expect((await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "ungrade" }))).status).toBe(503);
    getClaims.mockResolvedValueOnce({ data: { claims: {} } });
    expect((await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "ungrade" }))).status).toBe(401);
  });

  it("rejects a missing or unknown grade, and reports a result that couldn't be saved", async () => {
    expect((await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "grade" }))).status).toBe(400);
    expect((await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "grade", grade: "perfect" }))).status).toBe(400);
    recordPracticeResult.mockResolvedValueOnce(false);
    expect((await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "grade", grade: "got" }))).status).toBe(503);
  });

  it("rejects unknown questions before authentication", async () => {
    const response = await POST(request({ bank: "ib-sl", questionId: "not-a-question", action: "save" }));

    expect(response.status).toBe(400);
    expect(getClaims).not.toHaveBeenCalled();
  });

  it("saves a trusted question for the authenticated user", async () => {
    const response = await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "save" }));

    expect(response.status).toBe(200);
    expect(savedUpsert).toHaveBeenCalledWith({
      user_id: "user-id",
      bank_slug: "ib-sl",
      question_id: "2026-may-p1-tz1-q1",
    }, { onConflict: "user_id,bank_slug,question_id", ignoreDuplicates: true });
    await expect(response.json()).resolves.toEqual({ saved: true, attempted: false });
  });

  it("records at most one lightweight attempt per question", async () => {
    const response = await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "attempt" }));

    expect(response.status).toBe(200);
    expect(attemptUpsert).toHaveBeenCalledWith({
      user_id: "user-id",
      bank_slug: "ib-sl",
      question_id: "2026-may-p1-tz1-q1",
    }, { onConflict: "user_id,bank_slug,question_id", ignoreDuplicates: true });
    await expect(response.json()).resolves.toEqual({ saved: false, attempted: true });
  });
});
