import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClient, getClaims, from, savedUpsert, attemptUpsert, deleteEq, recordPracticeResult, clearPracticeResult, currentPracticeResult } = vi.hoisted(() => ({
  recordPracticeResult: vi.fn(),
  clearPracticeResult: vi.fn(),
  currentPracticeResult: vi.fn(),
  createClient: vi.fn(),
  getClaims: vi.fn(),
  from: vi.fn(),
  savedUpsert: vi.fn(),
  attemptUpsert: vi.fn(),
  deleteEq: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/practice-results-server", () => ({ recordPracticeResult, clearPracticeResult, currentPracticeResult }));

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

  it("records a self-grade as practised plus a result written by the server, and returns the saved row", async () => {
    currentPracticeResult.mockResolvedValueOnce({ grade: "partly", source: "self", stamp: "2026-12-07T10:00:00.123456+00:00" });
    const response = await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "grade", grade: "partly" }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ saved: false, attempted: true, result: { grade: "partly", source: "self", stamp: "2026-12-07T10:00:00.123456+00:00" } });
    // If the saved row can't be read back, the tap itself is returned.
    currentPracticeResult.mockRejectedValueOnce(new Error("read"));
    expect(await (await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "grade", grade: "got" }))).json()).toEqual({ saved: false, attempted: true, result: { grade: "got", source: "self" } });
    // The SQL function already records the attempt in the same transaction, so the route doesn't upsert it again.
    expect(attemptUpsert).not.toHaveBeenCalled();
    expect(recordPracticeResult).toHaveBeenCalledWith({ userId: "user-id", bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", source: "self", grade: "partly" });
  });

  it("makes two database calls per grade: the result function and the read-back", async () => {
    currentPracticeResult.mockResolvedValueOnce({ grade: "got", source: "self" });
    await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "grade", grade: "got" }));

    expect(from).not.toHaveBeenCalled();
    expect(attemptUpsert.mock.calls.length + recordPracticeResult.mock.calls.length + currentPracticeResult.mock.calls.length).toBe(2);
  });

  it("takes back the student's own pick and returns the result now shown", async () => {
    clearPracticeResult.mockResolvedValueOnce({ ok: true, result: { grade: "missed", source: "self" } });
    const shown = { grade: "partly", stamp: "2026-12-07T10:00:00.123456+00:00" };
    const response = await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "ungrade", ...shown }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ saved: false, attempted: true, result: { grade: "missed", source: "self" } });
    expect(clearPracticeResult).toHaveBeenCalledWith({ userId: "user-id", bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", ...shown });
    expect(attemptUpsert).not.toHaveBeenCalled();
    clearPracticeResult.mockResolvedValueOnce({ ok: false, result: null });
    expect((await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "ungrade", ...shown }))).status).toBe(503);
    getClaims.mockResolvedValueOnce({ data: { claims: {} } });
    expect((await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "ungrade", ...shown }))).status).toBe(401);
  });

  it("refuses a clear that doesn't name the pick it saw", async () => {
    for (const body of [{}, { stamp: "2026-12-07T10:00:00+00:00" }, { grade: "perfect", stamp: "2026-12-07T10:00:00+00:00" }, { grade: "got", stamp: "" }, { grade: "got", stamp: "x".repeat(65) }]) {
      expect((await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "ungrade", ...body }))).status).toBe(400);
    }
    expect(clearPracticeResult).not.toHaveBeenCalled();
    // Without a stamp (it couldn't be read back) the server is still asked, and only sends the saved result back.
    clearPracticeResult.mockResolvedValueOnce({ ok: true, result: { grade: "partly", source: "self", stamp: "2026-12-07T10:00:00+00:00" } });
    expect((await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "ungrade", grade: "partly" }))).status).toBe(200);
    expect(clearPracticeResult).toHaveBeenCalledWith(expect.objectContaining({ grade: "partly", stamp: undefined }));
  });

  it("rejects a missing or unknown grade, and reports a result that couldn't be saved", async () => {
    expect((await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "grade" }))).status).toBe(400);
    expect((await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "grade", grade: "perfect" }))).status).toBe(400);
    recordPracticeResult.mockResolvedValueOnce(false);
    expect((await POST(request({ bank: "ib-sl", questionId: "2026-may-p1-tz1-q1", action: "grade", grade: "got" }))).status).toBe(503);
    expect(attemptUpsert).not.toHaveBeenCalled();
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
