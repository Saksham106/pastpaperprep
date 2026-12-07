import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => { throw new Error("no admin client in tests"); } }));

import { isPreviewQuestion } from "@/lib/access";
import { loadIndexQuestions } from "@/lib/practice-progress-server";
import { clearPracticeResult, currentPracticeResult, loadBankResults, loadPracticeResults, progressResults, questionTopic, recordPracticeResult, type ResultsReader, type ResultsWriter } from "@/lib/practice-results-server";
import type { PracticeResultRow } from "@/lib/practice-results";

function reader(rows: unknown[] | null, error: unknown = null) {
  const calls: Array<[string, string]> = [];
  const chain = {
    eq: (column: string, value: string) => { calls.push([column, value]); return chain; },
    gte: (column: string, value: string) => { calls.push([column, value]); return chain; },
    order: () => ({ range: () => Promise.resolve({ data: rows, error }) }),
  };
  const client: ResultsReader = { from: () => ({ select: () => chain }) } as never;
  return { client, calls };
}

describe("practice results server", () => {
  it("writes a result through the service-role function with the question's main topic", async () => {
    const [question] = await loadIndexQuestions("ib-sl");
    const rpc = vi.fn(async () => ({ error: null }));
    expect(await recordPracticeResult({ userId: "u1", bank: "ib-sl", questionId: question.id, source: "self", grade: "got" }, rpc)).toBe(true);
    expect(rpc).toHaveBeenCalledWith("record_practice_result", expect.objectContaining({
      p_user_id: "u1", p_bank_slug: "ib-sl", p_question_id: question.id, p_source: "self", p_grade: "got",
      p_topic: await questionTopic("ib-sl", question.id), p_marks_earned: null, p_marks_available: null, p_mark_points: null,
    }));
    expect(await questionTopic("ib-sl", question.id)).toEqual(expect.any(String));
    expect(await recordPracticeResult({ userId: "u1", bank: "ib-sl", questionId: question.id, source: "self", grade: "got" }, async () => ({ error: { message: "boom" } }))).toBe(false);
  });

  it("reads the latest result per question for the explorer, and fails closed", async () => {
    const { client, calls } = reader([
      { bank_slug: "ib-sl", question_id: "q1", topic: "A", source: "self", grade: "missed", marks_earned: null, marks_available: null, created_at: "2026-12-01T10:00:00Z" },
      { bank_slug: "ib-sl", question_id: "q2", topic: "A", source: "pepper", grade: "partly", marks_earned: 2, marks_available: 5, created_at: "2026-12-01T11:00:00Z" },
    ]);
    expect(await loadBankResults(client, "u1", "ib-sl")).toEqual({ q1: { grade: "missed", source: "self", stamp: "2026-12-01T10:00:00Z" }, q2: { grade: "partly", source: "pepper", earned: 2, available: 5 } });
    expect(calls).toEqual([["user_id", "u1"], ["bank_slug", "ib-sl"]]);
    expect(await loadBankResults(reader(null, { message: "no view" }).client, "u1", "ib-sl")).toBeNull();
    expect(await loadPracticeResults(reader(null, { message: "no table" }).client, "u1")).toBeNull();
  });

  it("builds /progress results: right this week, weak topics with retry links, recent practice", async () => {
    const questions = await loadIndexQuestions("ib-sl");
    const topic = await questionTopic("ib-sl", questions[0].id);
    const same = [];
    for (const question of questions) if ((await questionTopic("ib-sl", question.id)) === topic) same.push(question);
    // One free and one locked question to retry, and one right.
    const a = same.find((question) => isPreviewQuestion("ib-sl", question.id))!;
    const b = same.find((question) => !isPreviewQuestion("ib-sl", question.id))!;
    const c = same.find((question) => question !== a && question !== b)!;
    const result = (questionId: string, grade: PracticeResultRow["grade"], at: string): PracticeResultRow => ({ bank: "ib-sl", questionId, topic, source: "self", grade, marksEarned: null, marksAvailable: null, at: new Date(at) });
    const rows = [result(a.id, "missed", "2026-12-01T10:00:00Z"), result(b.id, "partly", "2026-12-01T11:00:00Z"), result(c.id, "got", "2026-11-20T10:00:00Z")];
    const attempts = [{ bank: "ib-sl", questionId: a.id, at: new Date("2026-12-01T09:00:00Z") }, { bank: "ib-sl", questionId: "retired-id", at: new Date("2026-12-02T09:00:00Z") }];

    const inPlan = await progressResults(rows, attempts, { today: "2026-12-02", timeZone: "UTC", includedBanks: ["ib-sl"] });
    expect(inPlan.rightThisWeek).toEqual({ rate: 0.25, graded: 2 });
    expect(inPlan.weak).toEqual([expect.objectContaining({ topic, graded: 3, right: 1, retry: 2, bankName: expect.any(String), href: expect.stringContaining("retry=1") })]);
    expect(inPlan.weak[0].href).not.toContain("free=1");

    // Outside the plan the link opens free questions only, so Retry counts only those; the history stays.
    const ended = await progressResults(rows, attempts, { today: "2026-12-02", timeZone: "UTC", includedBanks: [] });
    expect(ended.weak).toEqual([expect.objectContaining({ topic, graded: 3, right: 1, retry: 1 })]);
    expect(ended.weak[0].href).toContain("free=1");

    // Newest first; an id the index doesn't know is skipped.
    expect(inPlan.recent.map((item) => item.questionId)).toEqual([b.id, a.id, c.id]);
    expect(inPlan.recent[0]).toMatchObject({ topic, day: "2026-12-01", result: { grade: "partly", source: "self" } });
  });
});

describe("clearPracticeResult", () => {
  const OLD = "2026-12-05T10:00:00.111111+00:00";
  const NEW = "2026-12-06T10:00:00.222222+00:00";
  const row = (id: number, source: "self" | "pepper", grade: string, created_at = NEW, extra: Record<string, unknown> = {}) => ({ id, bank_slug: "ib-sl", question_id: "q1", topic: "A", source, grade, marks_earned: null, marks_available: null, created_at, ...extra });
  /** A stub that applies the delete's filters to its rows, like the database would. */
  function writer(rows: Array<Record<string, unknown>>, deleteError: unknown = null) {
    const deleted: Array<Array<[string, unknown]>> = [];
    const client: ResultsWriter = {
      from: () => ({
        select: () => {
          const query = { eq: () => query, order: () => query, limit: async () => ({ data: rows.slice(0, 1), error: null }) };
          return query as never;
        },
        delete: () => {
          const filters: Array<[string, unknown]> = [];
          deleted.push(filters);
          const query = {
            eq: (column: string, value: unknown) => { filters.push([column, value]); return query; },
            then: (resolve: (value: { error: unknown }) => void) => {
              if (!deleteError) rows = rows.filter((entry) => !filters.every(([column, value]) => column === "user_id" || entry[column] === value)); // rows are all u1's
              resolve({ error: deleteError });
            },
          };
          return query as never;
        },
      }),
    };
    return { client, deleted, rows: () => rows };
  }
  const target = { userId: "u1", bank: "ib-sl" as const, questionId: "q1" };

  it("removes the pick the card showed and returns the result before it", async () => {
    const { client, deleted } = writer([row(9, "self", "partly"), row(7, "pepper", "got", OLD, { marks_earned: 1, marks_available: 1 })]);
    expect(await clearPracticeResult({ ...target, grade: "partly", stamp: NEW }, client)).toEqual({ ok: true, result: { grade: "got", source: "pepper", earned: 1, available: 1 } });
    expect(deleted).toEqual([[["id", 9], ["user_id", "u1"], ["source", "self"], ["grade", "partly"], ["created_at", NEW]]]);
  });

  it("changes nothing for a stale tab: a newer pick, or the same row changed to another grade, stays", async () => {
    // Another tab added a newer Yes; this tab still shows the older No.
    const newer = writer([row(9, "self", "got", NEW), row(8, "self", "missed", OLD)]);
    expect(await clearPracticeResult({ ...target, grade: "missed", stamp: OLD }, newer.client)).toEqual({ ok: true, result: { grade: "got", source: "self", stamp: NEW } });
    expect(newer.deleted).toEqual([]);
    // Another tab changed the same row from No to Yes within the edit window.
    const edited = writer([row(9, "self", "got", NEW)]);
    expect(await clearPracticeResult({ ...target, grade: "missed", stamp: NEW }, edited.client)).toEqual({ ok: true, result: { grade: "got", source: "self", stamp: NEW } });
    expect(edited.deleted).toEqual([]);
    // A card that never got the stamp only gets the saved result back.
    const unstamped = writer([row(9, "self", "got", NEW)]);
    expect(await clearPracticeResult({ ...target, grade: "got" }, unstamped.client)).toEqual({ ok: true, result: { grade: "got", source: "self", stamp: NEW } });
    expect(unstamped.deleted).toEqual([]);
  });

  it("is a no-op when repeated: the older pick under it stays, even with the same grade", async () => {
    const stub = writer([row(9, "self", "missed", NEW), row(8, "self", "missed", OLD)]);
    const request = { ...target, grade: "missed" as const, stamp: NEW };
    expect(await clearPracticeResult(request, stub.client)).toEqual({ ok: true, result: { grade: "missed", source: "self", stamp: OLD } });
    expect(await clearPracticeResult(request, stub.client)).toEqual({ ok: true, result: { grade: "missed", source: "self", stamp: OLD } });
    expect(stub.deleted).toHaveLength(1);
    expect(stub.rows().map((entry) => entry.id)).toEqual([8]);
  });

  it("leaves a Pepper mark in place, and reports nothing to clear", async () => {
    const pepper = writer([row(7, "pepper", "got", NEW, { marks_earned: 1, marks_available: 1 })]);
    expect(await clearPracticeResult({ ...target, grade: "got", stamp: NEW }, pepper.client)).toEqual({ ok: true, result: { grade: "got", source: "pepper", earned: 1, available: 1 } });
    expect(pepper.deleted).toEqual([]);
    expect(await clearPracticeResult({ ...target, grade: "got", stamp: NEW }, writer([]).client)).toEqual({ ok: true, result: null });
    expect(await clearPracticeResult({ ...target, grade: "got", stamp: NEW }, writer([row(9, "self", "got")]).client)).toEqual({ ok: true, result: null });
  });

  it("fails closed when the delete fails", async () => {
    expect(await clearPracticeResult({ ...target, grade: "got", stamp: NEW }, writer([row(9, "self", "got")], { message: "boom" }).client)).toEqual({ ok: false, result: null });
  });

  it("reads the saved result back with its stamp", async () => {
    expect(await currentPracticeResult(target, writer([row(9, "self", "partly")]).client)).toEqual({ grade: "partly", source: "self", stamp: NEW });
    expect(await currentPracticeResult(target, writer([]).client)).toBeNull();
  });
});
