import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => { throw new Error("no admin client in tests"); } }));

import { isPreviewQuestion } from "@/lib/access";
import { loadIndexQuestions } from "@/lib/practice-progress-server";
import { clearPracticeResult, loadBankResults, loadPracticeResults, progressResults, questionTopic, recordPracticeResult, type ResultsReader, type ResultsWriter } from "@/lib/practice-results-server";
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
    expect(await loadBankResults(client, "u1", "ib-sl")).toEqual({ q1: { grade: "missed", source: "self" }, q2: { grade: "partly", source: "pepper", earned: 2, available: 5 } });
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
  const row = (id: number, source: "self" | "pepper", grade: string, extra: Record<string, unknown> = {}) => ({ id, bank_slug: "ib-sl", question_id: "q1", topic: "A", source, grade, marks_earned: null, marks_available: null, created_at: "2026-12-06T10:00:00Z", ...extra });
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
          const query = { eq: (column: string, value: unknown) => { filters.push([column, value]); if (column === "id") rows = rows.filter((entry) => entry.id !== value); return query; }, then: (resolve: (value: { error: unknown }) => void) => resolve({ error: deleteError }) };
          return query as never;
        },
      }),
    };
    return { client, deleted };
  }
  const target = { userId: "u1", bank: "ib-sl" as const, questionId: "q1" };

  it("removes the newest self pick and returns the result before it", async () => {
    const { client, deleted } = writer([row(9, "self", "partly"), row(7, "pepper", "got", { marks_earned: 1, marks_available: 1 })]);
    expect(await clearPracticeResult(target, client)).toEqual({ ok: true, result: { grade: "got", source: "pepper", earned: 1, available: 1 } });
    expect(deleted).toEqual([[["id", 9], ["user_id", "u1"], ["source", "self"]]]);
  });

  it("leaves a Pepper mark in place, and reports nothing to clear", async () => {
    const pepper = writer([row(7, "pepper", "got", { marks_earned: 1, marks_available: 1 })]);
    expect(await clearPracticeResult(target, pepper.client)).toEqual({ ok: true, result: { grade: "got", source: "pepper", earned: 1, available: 1 } });
    expect(pepper.deleted).toEqual([]);
    expect(await clearPracticeResult(target, writer([]).client)).toEqual({ ok: true, result: null });
    expect(await clearPracticeResult(target, writer([row(9, "self", "got")]).client)).toEqual({ ok: true, result: null });
  });

  it("fails closed when the delete fails", async () => {
    expect(await clearPracticeResult(target, writer([row(9, "self", "got")], { message: "boom" }).client)).toEqual({ ok: false, result: null });
  });
});
