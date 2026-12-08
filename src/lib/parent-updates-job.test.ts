import { describe, expect, it, vi } from "vitest";
import { runParentUpdates, type ActiveUpdate, type ParentUpdatesDeps } from "@/lib/parent-updates-job";

const MONDAY = new Date("2026-12-07T07:13:00Z");
const update = (overrides: Partial<ActiveUpdate> = {}): ActiveUpdate => ({
  user_id: "u1", parent_email: "p@example.com", display_name: "Alex", time_zone: "Asia/Kolkata", unsubscribe_token: "x".repeat(43), empty_weeks: 0, quiet_week: null, ...overrides,
});
const practised = [{ bank: "ib-hl", questionId: "q1", at: new Date("2026-12-02T10:00:00Z") }];

function deps(overrides: Partial<ParentUpdatesDeps> = {}): ParentUpdatesDeps {
  return {
    listActive: vi.fn(async () => [update()]),
    practiceRows: vi.fn(async () => practised),
    streaksOn: vi.fn(async () => true),
    grades: vi.fn(async () => null),
    claim: vi.fn(async (_user, _week, payload) => payload),
    finish: vi.fn(async () => undefined),
    setEmptyWeeks: vi.fn(async () => undefined),
    stillWanted: vi.fn(async () => true),
    send: vi.fn(async () => ({ ok: true as const })),
    ...overrides,
  };
}
const run = (d: ParentUpdatesDeps, dryRun = false) => runParentUpdates(d, { now: MONDAY, dryRun, siteUrl: "https://pastpaperprep.com" });

describe("runParentUpdates", () => {
  it("claims, then sends once per student and week with a stable key", async () => {
    const d = deps();
    expect((await run(d)).counts).toEqual({ sent: 1 });
    expect(d.claim).toHaveBeenCalledWith("u1", "2026-11-30", expect.objectContaining({ to: "p@example.com", subject: "Alex's week: 1 question practised" }));
    expect(d.send).toHaveBeenCalledWith(expect.objectContaining({ idempotencyKey: "parent-update-u1-2026-11-30" }));
    const sent = vi.mocked(d.send).mock.calls[0][0];
    expect(sent.headers?.["List-Unsubscribe"]).toBe(`<https://pastpaperprep.com/api/parent-updates/unsubscribe?t=${"x".repeat(43)}>`);
    expect(d.finish).toHaveBeenCalledWith("u1", "2026-11-30", "sent");
  });

  it("a dry run writes and sends nothing", async () => {
    const d = deps();
    expect((await run(d, true)).counts).toEqual({ would_send: 1 });
    expect(d.claim).not.toHaveBeenCalled();
    expect(d.send).not.toHaveBeenCalled();
  });

  it("skips students whose Monday hasn't started, and claimed weeks", async () => {
    const d = deps({ listActive: vi.fn(async () => [update({ user_id: "la", time_zone: "America/Los_Angeles" }), update()]), claim: vi.fn(async () => null) });
    expect((await run(d)).counts).toEqual({ not_due: 1, already_sent: 1 });
    expect(d.send).not.toHaveBeenCalled();
  });

  it("pauses after three quiet weeks instead of sending", async () => {
    const d = deps({ listActive: vi.fn(async () => [update({ empty_weeks: 2 })]), practiceRows: vi.fn(async () => []) });
    expect((await run(d)).counts).toEqual({ paused: 1 });
    expect(d.setEmptyWeeks).toHaveBeenCalledWith("u1", 3, true, "2026-11-30");
    expect(d.send).not.toHaveBeenCalled();
  });

  it("revisiting old questions this week counts as practice, so it neither reads as quiet nor pauses", async () => {
    const earlier = [{ bank: "ib-hl", questionId: "q1", at: new Date("2026-11-10T10:00:00Z") }];
    const d = deps({
      listActive: vi.fn(async () => [update({ empty_weeks: 2 })]),
      practiceRows: vi.fn(async () => earlier),
      grades: vi.fn(async () => ({ got: 0, partly: 1, missed: 0, questions: [{ bank: "ib-hl", questionId: "q1", day: "2026-12-02" }] })),
    });
    expect((await run(d)).counts).toEqual({ sent: 1 });
    expect(d.setEmptyWeeks).not.toHaveBeenCalledWith("u1", 3, true, "2026-11-30");
    const sent = vi.mocked(d.send).mock.calls[0][0];
    expect(sent.subject).toBe("Alex's week: 1 question practised");
    expect(sent.text).not.toContain("didn't practise");
  });

  it("a quiet week still sends and is counted", async () => {
    const d = deps({ practiceRows: vi.fn(async () => []) });
    expect((await run(d)).counts).toEqual({ sent: 1 });
    expect(d.setEmptyWeeks).toHaveBeenCalledWith("u1", 1, false, "2026-11-30");
  });

  it("the evening run doesn't count the same quiet week again (or pause on it)", async () => {
    // The morning run already sent this week and moved the count from 1 to 2.
    const d = deps({ listActive: vi.fn(async () => [update({ empty_weeks: 2, quiet_week: "2026-11-30" })]), practiceRows: vi.fn(async () => []), claim: vi.fn(async () => null) });
    expect((await run(d)).counts).toEqual({ already_sent: 1 });
    expect(d.setEmptyWeeks).not.toHaveBeenCalled();
  });

  it("re-checks consent right before sending", async () => {
    const d = deps({ stillWanted: vi.fn(async () => false) });
    expect((await run(d)).counts).toEqual({ stopped_before_send: 1 });
    expect(d.stillWanted).toHaveBeenCalledWith("u1", "p@example.com");
    expect(d.send).not.toHaveBeenCalled();
    expect(d.finish).toHaveBeenCalledWith("u1", "2026-11-30", "failed");
  });

  it("records rejections, leaves unknown outcomes for a retry, and never sends a stale recipient", async () => {
    const rejected = deps({ send: vi.fn(async () => ({ ok: false as const, outcome: "rejected" as const })) });
    expect((await run(rejected)).counts).toEqual({ send_failed: 1 });
    expect(rejected.finish).toHaveBeenCalledWith("u1", "2026-11-30", "failed");

    const unknown = deps({ send: vi.fn(async () => ({ ok: false as const, outcome: "unknown" as const })) });
    expect((await run(unknown)).counts).toEqual({ send_outcome_unknown: 1 });
    expect(unknown.finish).not.toHaveBeenCalled();

    const changed = deps({ claim: vi.fn(async () => ({ to: "old@example.com", subject: "s", text: "t", html: "h" })) });
    expect((await run(changed)).counts).toEqual({ send_failed: 1 });
    expect(changed.send).not.toHaveBeenCalled();
  });

  it("a failed practice read is lookup_failed with only its safe code, never the error text", async () => {
    const denied = Object.assign(new Error("permission denied for table attempts (p@example.com)"), { code: "42501" });
    const d = deps({ practiceRows: vi.fn(async () => { throw denied; }) });
    const result = await run(d);
    expect(result.counts).toEqual({ lookup_failed: 1 });
    expect(result.failures).toEqual(["42501"]);
    expect(JSON.stringify(result)).not.toContain("permission denied");
    expect(d.send).not.toHaveBeenCalled();
  });

  it("a clean run has no failure codes", async () => {
    expect((await run(deps())).failures).toEqual([]);
  });

  it("refuses a run above the safety cap", async () => {
    const d = deps({ listActive: vi.fn(async () => Array.from({ length: 501 }, (_, index) => update({ user_id: `u${index}` }))) });
    await expect(run(d)).rejects.toThrow("safety cap");
  });
});
