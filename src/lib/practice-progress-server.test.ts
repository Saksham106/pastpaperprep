import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

import { BANK_CATALOG } from "@/lib/catalog";
import { summarizePractice } from "@/lib/practice-progress";
import { bankContinue, bankProgress, loadIndexQuestions, practisedTopic, loadPracticePreferences, loadPracticeRows, loadPracticeRowsOrThrow, type PracticeReader, type PreferencesReader } from "@/lib/practice-progress-server";

function reader(pages: Array<{ data: unknown[] | null; error: unknown }>) {
  const ranges: Array<[number, number]> = [];
  const client = {
    from: () => ({ select: () => ({ eq: () => ({ order: () => ({ range: (from: number, to: number) => { ranges.push([from, to]); return Promise.resolve(pages.shift() ?? { data: [], error: null }); } }) }) }) }),
  };
  return { client: client as unknown as PracticeReader, ranges };
}
const row = (i: number) => ({ bank_slug: "ib-hl", question_id: `q${i}`, created_at: "2026-11-30T10:00:00Z" });

describe("loadPracticeRows", () => {
  it("reads every page until a short one", async () => {
    const { client, ranges } = reader([{ data: Array.from({ length: 1000 }, (_, i) => row(i)), error: null }, { data: [row(1000)], error: null }]);
    const rows = await loadPracticeRows(client, "u1");
    expect(rows).toHaveLength(1001);
    expect(ranges).toEqual([[0, 999], [1000, 1999]]);
  });

  it("drops unknown banks and fails closed (null) on a read error", async () => {
    expect(await loadPracticeRows(reader([{ data: [{ ...row(1), bank_slug: "not-a-bank" }, row(2)], error: null }]).client, "u1")).toHaveLength(1);
    expect(await loadPracticeRows(reader([{ data: null, error: { message: "boom" } }]).client, "u1")).toBeNull();
  });
});

describe("loadPracticeRowsOrThrow", () => {
  it("returns the same rows, and throws the database error itself for jobs to log its code", async () => {
    expect(await loadPracticeRowsOrThrow(reader([{ data: [row(1)], error: null }]).client, "u1")).toHaveLength(1);
    const denied = { code: "42501", message: "permission denied" };
    await expect(loadPracticeRowsOrThrow(reader([{ data: null, error: denied }]).client, "u1")).rejects.toBe(denied);
  });
});

describe("loadPracticePreferences", () => {
  const prefs = (result: unknown) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(result) }) }) }) }) as unknown as PreferencesReader;
  it("hides streaks and tips when preferences can't be read, so a muted streak never comes back", async () => {
    expect(await loadPracticePreferences(prefs({ data: null, error: { code: "57014" } }), "u1")).toEqual({ available: false, examMonth: null, examAnswered: false, streaksOn: false, suggestionsOn: false });
    expect(await loadPracticePreferences(prefs(Promise.reject(new Error("offline"))), "u1")).toMatchObject({ available: false, streaksOn: false, suggestionsOn: false });
  });
  it("reads month-only exam dates and switches", async () => {
    expect(await loadPracticePreferences(prefs({ data: { exam_month: "2027-05-01", exam_prompt_answered_at: null, streaks_enabled: false, suggestions_enabled: true }, error: null }), "u1"))
      .toEqual({ available: true, examMonth: "2027-05", examAnswered: true, streaksOn: false, suggestionsOn: true });
    expect(await loadPracticePreferences(prefs({ data: null, error: null }), "u1")).toMatchObject({ available: true, examAnswered: false, streaksOn: true, suggestionsOn: true });
  });
});

describe("bankProgress on real banks", () => {
  // Topic totals use the explorer's main-topic rule; nearly every question must land in some listed topic.
  it.each(["ib-hl", "igcse", "igcse-additional", "ib-biology-hl", "ib-chemistry-sl"])("%s: topics cover the bank and the last topic is found", async (bank) => {
    const [first] = (await loadIndexQuestions(bank as never)).filter((question) => !/earlier syllabus|needing section review/i.test(question.primaryTopic));
    const progress = await bankProgress(bank, [first.id]);
    expect(progress).not.toBeNull();
    expect(progress!.lastTopic).toBeTruthy();
    expect(progress!.practised).toBe(1);
    const covered = progress!.topics.reduce((sum, row) => sum + row.total, 0);
    expect(progress!.topics.length).toBeGreaterThan(2);
    expect(covered).toBeGreaterThanOrEqual(progress!.questionCount * 0.8);
  });
});

describe("Continue and the subject row agree", () => {
  it("both follow a graded revisit of an older topic, not the last first reveal", async () => {
    const questions = await loadIndexQuestions("ib-hl");
    const listed = questions.filter((question) => !/earlier syllabus|needing section review/i.test(question.primaryTopic));
    const first = listed[0];
    const other = listed.find((question) => question.primaryTopic !== first.primaryTopic)!;
    const at = (iso: string) => new Date(iso);
    const summary = summarizePractice([
      { bank: "ib-hl", questionId: first.id, at: at("2026-12-01T09:00:00Z") },
      { bank: "ib-hl", questionId: other.id, at: at("2026-12-01T09:10:00Z") },
      { bank: "ib-hl", questionId: first.id, at: at("2026-12-01T09:20:00Z") },
    ], { now: at("2026-12-01T12:00:00Z") });
    const ids = summary.banks[0].questionIds;
    const topic = await practisedTopic("ib-hl", ids);
    expect(topic).toBeTruthy();
    expect(topic).not.toBe(await practisedTopic("ib-hl", [other.id]));
    expect((await bankContinue("ib-hl", ids, true))?.target.topic).toBe(topic);
    expect((await bankProgress("ib-hl", ids))?.lastTopic).toBe(topic);
  });
});

describe("attempts bank allowlist", () => {
  it("lets every catalog bank record practice (the latest attempts_bank constraint lists it)", () => {
    const dir = join(process.cwd(), "supabase/migrations");
    const latest = readdirSync(dir).filter((file) => file.endsWith(".sql")).sort()
      .map((file) => readFileSync(join(dir, file), "utf8"))
      .filter((sql) => sql.includes("add constraint attempts_bank check")).at(-1)!;
    const allowed = new Set([...latest.split("add constraint attempts_bank check")[1].split(");")[0].matchAll(/'([^']+)'/g)].map((match) => match[1]));
    expect(BANK_CATALOG.map((bank) => bank.slug).filter((slug) => !allowed.has(slug))).toEqual([]);
  });
});
