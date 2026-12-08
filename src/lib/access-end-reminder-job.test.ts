import { describe, expect, it, vi } from "vitest";
import type { ReminderSubscription } from "@/lib/access-end-reminder";
import { MAX_REMINDERS_PER_RUN, runAccessEndReminders, type ReminderJobDeps } from "@/lib/access-end-reminder-job";
import type { EmailPayload } from "@/lib/transactional-email";

const NOW = 1_800_000_000;
const DAY = 86_400;
const USER = "00000000-0000-4000-8000-000000000001";
const SITE = "https://pastpaperprep.com";

function sub(overrides: Partial<ReminderSubscription> & { periodEnd?: number } = {}): ReminderSubscription {
  const { periodEnd = NOW + 2 * DAY, ...rest } = overrides;
  return {
    id: "sub_ending00001", status: "active", customer: "cus_1", metadata: { user_id: USER, product_id: "bank_igcse" },
    cancel_at_period_end: true, cancel_at: periodEnd, items: { data: [{ current_period_end: periodEnd, price: { recurring: { interval: "month", interval_count: 1 } } }] },
    ...rest,
  };
}

/** A claim store like the SQL: first claim stores the payload; `stale` hands the frozen one back once. */
function claimStore() {
  const rows = new Map<string, { payload: EmailPayload; stale: boolean }>();
  return {
    rows,
    expire(id: string, endsAt: string) { const row = rows.get(`${id}|${endsAt}`); if (row) row.stale = true; },
    claim: vi.fn(async (id: string, endsAt: string, _user: string, payload: EmailPayload) => {
      const key = `${id}|${endsAt}`;
      const row = rows.get(key);
      if (!row) { rows.set(key, { payload, stale: false }); return payload; }
      if (row.stale) { row.stale = false; return row.payload; }
      return null;
    }),
  };
}

function deps(overrides: Partial<ReminderJobDeps> = {}, subscriptions = [sub()]) {
  const store = claimStore();
  const base: ReminderJobDeps = {
    listCancellingSubscriptions: vi.fn(async () => subscriptions),
    listCustomerSubscriptions: vi.fn(async () => subscriptions),
    retrieveSubscription: vi.fn(async (id: string) => subscriptions.find((candidate) => candidate.id === id)!),
    hasOpenBilling: vi.fn(async () => false),
    planEditable: () => true,
    customerIdFor: vi.fn(async () => "cus_1"),
    entitlementsFor: vi.fn(async () => []),
    emailFor: vi.fn(async () => ({ email: "student@example.com", confirmed: true })),
    previewRenewal: vi.fn(async () => ({ cents: 600, currency: "usd" })),
    alreadyReminded: vi.fn(async (id: string, endsAt: string) => store.rows.has(`${id}|${endsAt}`)),
    claim: store.claim,
    finish: vi.fn(async () => undefined),
    send: vi.fn(async () => ({ ok: true as const })),
  };
  return Object.assign({ ...base, ...overrides }, { store });
}

const run = (d: ReminderJobDeps, dryRun = false) => runAccessEndReminders(d, { nowSeconds: NOW, dryRun, siteUrl: SITE });

describe("runAccessEndReminders", () => {
  it("dry run lists who would be emailed and writes or sends nothing", async () => {
    const d = deps();
    const result = await run(d, true);
    expect(result.rows).toEqual([{ outcome: "would_send", email: "s***@example.com", plan: "One Bank", interval: "monthly", endsAt: new Date((NOW + 2 * DAY) * 1000).toISOString(), daysLeft: 2, renewal: "$6.00/month" }]);
    expect(d.claim).not.toHaveBeenCalled();
    expect(d.send).not.toHaveBeenCalled();
    expect(d.finish).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain("student@example.com");
  });

  it("sends once per subscription period, however often it runs", async () => {
    const d = deps();
    expect((await run(d)).counts).toEqual({ sent: 1 });
    expect((await run(d)).counts).toEqual({ already_reminded: 1 });
    expect(d.send).toHaveBeenCalledTimes(1);
    expect(d.send).toHaveBeenCalledWith(expect.objectContaining({
      to: "student@example.com",
      subject: "Your PastPaperPrep access ends on January 17",
      idempotencyKey: `access-end-reminder/sub_ending00001/${NOW + 2 * DAY}`,
    }));
    expect(d.finish).toHaveBeenCalledWith("sub_ending00001", new Date((NOW + 2 * DAY) * 1000).toISOString(), "sent");
  });

  it("retries an unknown outcome with the frozen payload and key, even if the price preview changed", async () => {
    let attempts = 0;
    let cents = 600;
    const d = deps({
      previewRenewal: vi.fn(async () => ({ cents, currency: "usd" })),
      send: vi.fn(async () => (++attempts === 1 ? { ok: false as const, outcome: "unknown" as const } : { ok: true as const })),
    });
    expect((await run(d)).counts).toEqual({ send_outcome_unknown: 1 });
    expect(d.finish).not.toHaveBeenCalled();
    d.store.expire("sub_ending00001", new Date((NOW + 2 * DAY) * 1000).toISOString());
    cents = 1200;
    expect((await run(d)).counts).toEqual({ sent: 1 });
    expect(d.alreadyReminded).not.toHaveBeenCalled();
    const [first, second] = (d.send as ReturnType<typeof vi.fn>).mock.calls.map(([message]) => message);
    expect(second).toEqual(first);
    expect(second.text).toContain("$6.00/month");
  });

  it("never sends to a plan whose renewal was turned back on, whatever the scan said", async () => {
    const renewed = sub({ cancel_at_period_end: false, cancel_at: null });
    const fromCustomerList = deps({ listCustomerSubscriptions: vi.fn(async () => [renewed]) });
    expect((await run(fromCustomerList)).counts).toEqual({ no_longer_due: 1 });
    const atTheLastMoment = deps({ retrieveSubscription: vi.fn(async () => renewed) });
    expect((await run(atTheLastMoment)).counts).toEqual({ no_longer_due: 1 });
    const movedEnd = deps({ retrieveSubscription: vi.fn(async () => sub({ periodEnd: NOW + DAY })) });
    expect((await run(movedEnd)).counts).toEqual({ no_longer_due: 1 });
    for (const d of [fromCustomerList, atTheLastMoment, movedEnd]) {
      expect(d.claim).not.toHaveBeenCalled();
      expect(d.send).not.toHaveBeenCalled();
    }
  });

  it("leaves a retry for a person when the address changed since the first attempt", async () => {
    let email = "student@example.com";
    const d = deps({
      emailFor: vi.fn(async () => ({ email, confirmed: true })),
      send: vi.fn(async () => ({ ok: false as const, outcome: "unknown" as const })),
    });
    await run(d);
    d.store.expire("sub_ending00001", new Date((NOW + 2 * DAY) * 1000).toISOString());
    email = "new@example.com";
    expect((await run(d)).counts).toEqual({ recipient_changed: 1 });
    expect(d.send).toHaveBeenCalledTimes(1);
    expect(d.finish).not.toHaveBeenCalled();
  });

  it("only reminds students whose Keep my plan link works", async () => {
    expect((await run(deps({ planEditable: () => false }))).counts).toEqual({ undo_unavailable: 1 });
    expect((await run(deps({ hasOpenBilling: vi.fn(async () => true) }))).counts).toEqual({ undo_unavailable: 1 });
    const old = sub({ id: "sub_old0000001", status: "canceled", metadata: {} });
    expect((await run(deps({ listCustomerSubscriptions: vi.fn(async () => [sub(), old]) }))).counts).toEqual({ undo_unavailable: 1 });
  });

  it("a lost claim race never sends", async () => {
    const d = deps({ alreadyReminded: vi.fn(async () => false), claim: vi.fn(async () => null) });
    expect((await run(d)).counts).toEqual({ already_reminded: 1 });
    expect(d.send).not.toHaveBeenCalled();
  });

  it("keeps the claim for an unknown outcome and closes it only for a definite rejection", async () => {
    const unknown = deps({ send: vi.fn(async () => ({ ok: false as const, outcome: "unknown" as const })) });
    expect((await run(unknown)).counts).toEqual({ send_outcome_unknown: 1 });
    expect(unknown.finish).not.toHaveBeenCalled();

    const permanent = deps({ send: vi.fn(async () => ({ ok: false as const, outcome: "rejected" as const })) });
    expect((await run(permanent)).counts).toEqual({ send_failed: 1 });
    expect(permanent.finish).toHaveBeenCalledWith("sub_ending00001", expect.any(String), "failed");
  });

  it("a failed bookkeeping write after a send still reports sent", async () => {
    const d = deps({ finish: vi.fn(async () => { throw new Error("db down"); }) });
    expect((await run(d)).counts).toEqual({ sent: 1 });
  });

  it("skips accounts whose owner doesn't match the customer mapping", async () => {
    expect((await run(deps({ customerIdFor: vi.fn(async () => "cus_other") }))).counts).toEqual({ owner_mismatch: 1 });
    expect((await run(deps({}, [sub({ metadata: { product_id: "bank_igcse" } })]))).counts).toEqual({ owner_mismatch: 1 });
    const foreign = sub({ id: "sub_foreign00001", metadata: { user_id: "00000000-0000-4000-8000-000000000002" }, cancel_at_period_end: false, cancel_at: null });
    expect((await run(deps({ listCustomerSubscriptions: vi.fn(async () => [sub(), foreign]) }))).counts).toEqual({ owner_mismatch: 1 });
  });

  it("skips students who keep access another way", async () => {
    const lifetime = deps({ entitlementsFor: vi.fn(async () => [{ product_id: "lifetime_all_access", status: "active", source: "stripe", expires_at: null }]) });
    expect((await run(lifetime)).counts).toEqual({ other_access: 1 });
    const renewing = sub({ id: "sub_renewing0001", cancel_at_period_end: false, cancel_at: null });
    expect((await run(deps({ listCustomerSubscriptions: vi.fn(async () => [sub(), renewing]) }))).counts).toEqual({ other_access: 1 });
  });

  it("only emails confirmed addresses", async () => {
    expect((await run(deps({ emailFor: vi.fn(async () => ({ email: "student@example.com", confirmed: false })) }))).counts).toEqual({ no_confirmed_email: 1 });
    expect((await run(deps({ emailFor: vi.fn(async () => null) }))).counts).toEqual({ no_confirmed_email: 1 });
  });

  it("a failed lookup skips that student without sending, and the run carries on", async () => {
    const second = sub({ id: "sub_second00001", periodEnd: NOW + DAY });
    const d = deps({ entitlementsFor: vi.fn().mockRejectedValueOnce(new Error("timeout")).mockResolvedValue([]), listCustomerSubscriptions: vi.fn(async () => [sub(), second]) }, [sub(), second]);
    // The first lookup fails; for the second plan, the first one ends later, so it keeps access going.
    const result = await run(d);
    expect(result.counts).toEqual({ lookup_failed: 1, other_access: 1 });
    expect(result.rows.find((row) => row.outcome === "lookup_failed")?.failure).toBe("other");
  });

  it("a denied database read records its SQLSTATE, never the message", async () => {
    const denied = Object.assign(new Error("permission denied for table entitlements"), { code: "42501" });
    const result = await run(deps({ entitlementsFor: vi.fn(async () => { throw denied; }) }));
    expect(result.counts).toEqual({ lookup_failed: 1 });
    expect(result.rows[0].failure).toBe("42501");
    expect(JSON.stringify(result)).not.toContain("permission denied");
  });

  it("a renewal preview failure leaves the amount out and still sends", async () => {
    const d = deps({ previewRenewal: vi.fn(async () => { throw new Error("stripe"); }) });
    const result = await run(d);
    expect(result.counts).toEqual({ sent: 1 });
    expect(d.send).toHaveBeenCalledWith(expect.objectContaining({ text: expect.stringContaining("at your current price.") }));
  });

  it("ignores plans outside the window and refuses an implausibly large run", async () => {
    const result = await run(deps({}, [sub({ periodEnd: NOW + 20 * DAY })]));
    expect(result).toMatchObject({ scanned: 1, notDue: 1, rows: [] });
    const many = Array.from({ length: MAX_REMINDERS_PER_RUN + 1 }, (_, i) => sub({ id: `sub_bulk${String(i).padStart(8, "0")}` }));
    await expect(run(deps({}, many))).rejects.toThrow("safety cap");
  });
});
