import { describe, expect, it, vi } from "vitest";
import type { SubscriptionLike } from "@/lib/payment-failed-notice";
import { buildPaymentReminderEmail, graceEndOf, paymentReminderDue } from "@/lib/payment-reminder";
import { evaluateFailedRenewal, findPaymentFailedNotice } from "@/lib/payment-failed-notice";
import { MAX_PAYMENT_REMINDERS_PER_RUN, runPaymentReminders, type PaymentReminderJobDeps } from "@/lib/payment-reminder-job";
import { PAST_DUE_GRACE_SECONDS } from "@/lib/stripe-subscriptions";
import type { EmailPayload } from "@/lib/transactional-email";

const NOW = 1_800_000_000;
const DAY = 86_400;
const USER = "00000000-0000-4000-8000-000000000001";
const SITE = "https://pastpaperprep.com";
const PAY_URL = "https://invoice.stripe.com/i/acct_1/test_abc";
/** A renewal that failed 5.5 days ago: the 7-day grace ends in 1.5 days, inside the 2-day window. */
const START = NOW - 5.5 * DAY;
const GRACE_END = START + PAST_DUE_GRACE_SECONDS;

function sub(overrides: Partial<SubscriptionLike> & { invoice?: Record<string, unknown> } = {}): SubscriptionLike {
  const { invoice, ...rest } = overrides;
  return {
    id: "sub_failing0001", status: "past_due", customer: "cus_1", default_payment_method: "pm_1",
    metadata: { user_id: USER, product_id: "bank_igcse" },
    items: { data: [{ current_period_start: START, current_period_end: START + 30 * DAY }] },
    latest_invoice: {
      id: "in_failing0001", object: "invoice", status: "open", customer: "cus_1", amount_remaining: 600, currency: "usd",
      attempt_count: 2, next_payment_attempt: NOW + 3 * DAY, hosted_invoice_url: PAY_URL, billing_reason: "subscription_cycle", created: START,
      ...invoice,
    },
    ...rest,
  };
}

/** A claim store like the SQL: the first claim stores the payload; `expire` hands the frozen one back once. */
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

function deps(overrides: Partial<PaymentReminderJobDeps> = {}, subscriptions = [sub()]) {
  const store = claimStore();
  const base: PaymentReminderJobDeps = {
    listPastDueSubscriptions: vi.fn(async () => subscriptions),
    listCustomerSubscriptions: vi.fn(async () => subscriptions),
    customerIdFor: vi.fn(async () => "cus_1"),
    // The webhook's row for this plan, ending at the grace end the email quotes.
    entitlementsFor: vi.fn(async () => [{ product_id: "bank_igcse", status: "active", source: "stripe", expires_at: new Date(GRACE_END * 1000).toISOString() }]),
    emailFor: vi.fn(async () => ({ email: "student@example.com", confirmed: true })),
    failureReason: vi.fn(async () => "insufficient_funds" as const),
    alreadyReminded: vi.fn(async (id: string, endsAt: string) => store.rows.has(`${id}|${endsAt}`)),
    claim: store.claim,
    finish: vi.fn(async () => undefined),
    send: vi.fn(async () => ({ ok: true as const })),
  };
  return Object.assign({ ...base, ...overrides }, { store });
}

const run = (d: PaymentReminderJobDeps, dryRun = false, nowSeconds = NOW) => runPaymentReminders(d, { nowSeconds, dryRun, siteUrl: SITE });

describe("payment reminder rules", () => {
  it("uses a 7-day grace", () => {
    expect(PAST_DUE_GRACE_SECONDS).toBe(7 * DAY);
  });

  it("is due from 2 days before the cut-off until 12 hours before it", () => {
    expect(paymentReminderDue(NOW + 2 * DAY + 1, NOW)).toBe(false);
    expect(paymentReminderDue(NOW + 2 * DAY, NOW)).toBe(true);
    expect(paymentReminderDue(NOW + 12 * 3600, NOW)).toBe(true);
    expect(paymentReminderDue(NOW + 12 * 3600 - 1, NOW)).toBe(false);
  });

  it("quotes the same 14-day cut-off the webhook wrote for renewals from before the 7-day grace", () => {
    const start = Date.UTC(2026, 11, 8, 5, 50) / 1000;
    const legacy = sub({ items: { data: [{ current_period_start: start, current_period_end: start + 31 * DAY }] } });
    expect(graceEndOf(legacy)).toBe(start + 14 * DAY);
    expect(evaluateFailedRenewal(legacy, { customerId: "cus_1", userId: USER, nowSeconds: start + 8 * DAY })?.notice).toMatchObject({
      accessEnded: false, accessEndsAt: new Date((start + 14 * DAY) * 1000).toISOString(),
    });
  });

  it("has no grace end for paused, scheduled or non-past-due plans", () => {
    expect(graceEndOf(sub())).toBe(GRACE_END);
    expect(graceEndOf(sub({ status: "active" }))).toBeNull();
    expect(graceEndOf(sub({ pause_collection: { behavior: "void" } }))).toBeNull();
    expect(graceEndOf(sub({ schedule: "sub_sched_1" }))).toBeNull();
    // A grace reaching the period end would share the access-end reminder's row key.
    expect(graceEndOf(sub({ items: { data: [{ current_period_start: START, current_period_end: START + 7 * DAY }] } }))).toBeNull();
  });

  it("writes a short email with the reason, the date, a pay link and the retry line", () => {
    const email = buildPaymentReminderEmail({ metadata: { product_id: "bank_igcse" }, amountCents: 1400, currency: "usd", reason: "declined", graceEnd: Date.UTC(2026, 11, 18, 4, 44) / 1000, nextRetryAt: Date.UTC(2026, 11, 15, 1, 44) / 1000, canRetry: true, payUrl: PAY_URL, siteUrl: SITE });
    expect(email.subject).toBe("Your PastPaperPrep access pauses on December 18");
    expect(email.text).toContain("We couldn't take the $14.00 payment for your One Bank plan. Your bank declined it.");
    expect(email.text).toContain("same card or a different one");
    expect(email.text).toContain(`Pay now: ${PAY_URL}`);
    expect(email.text).toContain("We'll also try your card again on December 15. Once it's paid, your access comes straight back.");
    expect(email.html).toContain(`href="${PAY_URL}"`);
  });

  it("falls back to the account page without a hosted invoice link", () => {
    const email = buildPaymentReminderEmail({ metadata: null, amountCents: 600, currency: "usd", reason: null, graceEnd: GRACE_END, nextRetryAt: null, canRetry: true, payUrl: null, siteUrl: SITE });
    expect(email.text).toContain(`Pay now: ${SITE}/account/subscription`);
    expect(email.text).toContain("payment for your PastPaperPrep plan.\n");
    expect(email.text).not.toContain("try your card again");
  });

  it("never promises a retry for a card that can't be charged again, and asks for another card", () => {
    const email = buildPaymentReminderEmail({ metadata: null, amountCents: 600, currency: "usd", reason: "expired_card", graceEnd: GRACE_END, nextRetryAt: NOW + DAY, canRetry: false, payUrl: PAY_URL, siteUrl: SITE });
    expect(email.text).toContain("Your card has expired.");
    expect(email.text).toContain("Your saved card can't be charged again, so please pay with a different card.");
    expect(email.text).not.toContain("try your card again");
    expect(email.text).not.toContain("same card");
    expect(email.html).toContain("please pay with a different card");
    expect(email.html).not.toContain("try your card again");
  });

  it("asks for bank confirmation when the bank wants it", () => {
    const email = buildPaymentReminderEmail({ metadata: null, amountCents: 600, currency: "usd", reason: "authentication_required", graceEnd: GRACE_END, nextRetryAt: null, canRetry: false, payUrl: PAY_URL, siteUrl: SITE });
    expect(email.text).toContain("Open the payment page to confirm it with your bank, or use a different card.");
  });

  it("gives no grace while an app pause still covers a resumed period, like the webhook", () => {
    // Stripe already cleared pause_collection, but the app's pause window still covers this period's start.
    const resumed = sub({ metadata: { user_id: USER, product_id: "bank_igcse", pause_access_until: new Date((START - 40 * DAY) * 1000).toISOString(), pause_resumes_at: new Date((START - DAY) * 1000).toISOString() } });
    expect(graceEndOf(resumed)).toBeNull();
    expect(findPaymentFailedNotice([resumed], { customerId: "cus_1", userId: USER, nowSeconds: NOW })).toMatchObject({ accessEndsAt: null, accessEnded: false });
  });
});

describe("runPaymentReminders", () => {
  it("dry run lists who would be emailed and writes or sends nothing", async () => {
    const d = deps();
    const result = await run(d, true);
    expect(result.rows).toEqual([{
      outcome: "would_send", email: "s***@example.com", plan: "One Bank", amount: "$6.00",
      endsAt: new Date(GRACE_END * 1000).toISOString(), daysLeft: 1.5, reason: "insufficient_funds",
    }]);
    expect(d.claim).not.toHaveBeenCalled();
    expect(d.send).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain("student@example.com");
  });

  it("sends once per failed renewal, however often it runs", async () => {
    const d = deps();
    expect((await run(d)).counts).toEqual({ sent: 1 });
    expect((await run(d)).counts).toEqual({ already_reminded: 1 });
    expect(d.send).toHaveBeenCalledTimes(1);
    expect(d.send).toHaveBeenCalledWith(expect.objectContaining({
      to: "student@example.com", subject: expect.stringContaining("access pauses on"), idempotencyKey: `payment-reminder/sub_failing0001/in_failing0001/${GRACE_END}`,
    }));
    expect(d.finish).toHaveBeenCalledWith("sub_failing0001", new Date(GRACE_END * 1000).toISOString(), "sent");
  });

  it("waits until 2 days before the cut-off, and skips the last 12 hours", async () => {
    expect((await run(deps(), false, GRACE_END - 3 * DAY)).counts).toEqual({});
    expect((await run(deps(), false, GRACE_END - 6 * 3600)).counts).toEqual({});
  });

  it("doesn't email once the bill is paid or no longer failing", async () => {
    const paid = sub({ invoice: { status: "paid", amount_remaining: 0 } });
    const d = deps({ listCustomerSubscriptions: vi.fn(async () => [paid]) });
    expect((await run(d)).counts).toEqual({ no_longer_due: 1 });
    expect(d.send).not.toHaveBeenCalled();
  });

  it("re-reads just before claiming, so a payment seconds earlier stops the email", async () => {
    const list = vi.fn()
      .mockResolvedValueOnce([sub()])
      .mockResolvedValueOnce([sub({ status: "active", invoice: { status: "paid", amount_remaining: 0 } })]);
    const d = deps({ listCustomerSubscriptions: list });
    expect((await run(d)).counts).toEqual({ no_longer_due: 1 });
    expect(d.claim).not.toHaveBeenCalled();
  });

  it("renders the amount and link from the final read, not the first", async () => {
    const list = vi.fn()
      .mockResolvedValueOnce([sub()])
      .mockResolvedValueOnce([sub({ invoice: { amount_remaining: 200 } })]);
    const d = deps({ listCustomerSubscriptions: list });
    expect((await run(d)).counts).toEqual({ sent: 1 });
    expect(d.send).toHaveBeenCalledWith(expect.objectContaining({ text: expect.stringContaining("the $2.00 payment") }));
  });

  it("holds a retried claim whose bill changed instead of sending stale details", async () => {
    const d = deps({ send: vi.fn().mockResolvedValueOnce({ ok: false, outcome: "unknown" }).mockResolvedValue({ ok: true }) }, [sub()]);
    expect((await run(d)).counts).toEqual({ send_outcome_unknown: 1 });
    d.store.expire("sub_failing0001", new Date(GRACE_END * 1000).toISOString());
    // A replacement invoice with a different link arrives before the retry.
    const replaced = [sub({ invoice: { id: "in_replaced001", hosted_invoice_url: "https://invoice.stripe.com/i/acct_1/test_new" } })];
    d.listCustomerSubscriptions = vi.fn(async () => replaced);
    d.listPastDueSubscriptions = vi.fn(async () => replaced);
    expect((await run(d)).counts).toEqual({ payload_changed: 1 });
    expect(d.send).toHaveBeenCalledTimes(1);
    expect(d.finish).not.toHaveBeenCalled();
  });

  it("resends an unchanged frozen claim under the invoice-bound key", async () => {
    const d = deps({ send: vi.fn().mockResolvedValueOnce({ ok: false, outcome: "unknown" }).mockResolvedValue({ ok: true }) });
    await run(d);
    d.store.expire("sub_failing0001", new Date(GRACE_END * 1000).toISOString());
    expect((await run(d)).counts).toEqual({ sent: 1 });
    expect(d.send).toHaveBeenLastCalledWith(expect.objectContaining({ idempotencyKey: `payment-reminder/sub_failing0001/in_failing0001/${GRACE_END}` }));
  });

  it("judges the due subscription itself, not the bill the account banner would pick", async () => {
    // A newer second plan failed today: not due yet, and it would win the banner's sort.
    const newer = sub({ id: "sub_failing0002", items: { data: [{ current_period_start: NOW - DAY, current_period_end: NOW + 29 * DAY }] }, invoice: { id: "in_failing0002", created: NOW - DAY } });
    const d = deps({}, [sub(), newer]);
    expect((await run(d)).counts).toEqual({ sent: 1 });
  });

  it("doesn't treat a failed plan-change charge as a renewal", async () => {
    const d = deps({}, [sub({ invoice: { billing_reason: "subscription_update" } })]);
    expect((await run(d)).counts).toEqual({ no_longer_due: 1 });
    expect(d.send).not.toHaveBeenCalled();
  });

  it("holds the email when the stored cut-off differs from the date it would quote", async () => {
    // A plan that failed under the old 14-day grace keeps its stored cut-off until the next webhook event.
    const old = deps({ entitlementsFor: vi.fn(async () => [{ product_id: "bank_igcse", status: "active", source: "stripe", expires_at: new Date((START + 14 * DAY) * 1000).toISOString() }]) });
    expect((await run(old)).counts).toEqual({ cutoff_mismatch: 1 });
    // Access already revoked (for example by a pause rule): no active row at all.
    const revoked = deps({ entitlementsFor: vi.fn(async () => [{ product_id: "bank_igcse", status: "revoked", source: "stripe", expires_at: null }]) });
    expect((await run(revoked)).counts).toEqual({ cutoff_mismatch: 1 });
    expect(old.send).not.toHaveBeenCalled();
    expect(revoked.send).not.toHaveBeenCalled();
  });

  it("skips students with Lifetime or complimentary All Access", async () => {
    const d = deps({ entitlementsFor: vi.fn(async () => [{ product_id: "lifetime_all_access", status: "active", source: "stripe", expires_at: null }]) });
    expect((await run(d)).counts).toEqual({ other_access: 1 });
  });

  it("skips accounts whose Stripe customer doesn't match, and unconfirmed emails", async () => {
    expect((await run(deps({ customerIdFor: vi.fn(async () => "cus_other") }))).counts).toEqual({ owner_mismatch: 1 });
    expect((await run(deps({ emailFor: vi.fn(async () => ({ email: "student@example.com", confirmed: false })) }))).counts).toEqual({ no_confirmed_email: 1 });
  });

  it("still sends when the failure reason can't be read", async () => {
    const d = deps({ failureReason: vi.fn(async () => { throw new Error("stripe down"); }) });
    expect((await run(d)).counts).toEqual({ sent: 1 });
    expect(d.send).toHaveBeenCalledWith(expect.objectContaining({ text: expect.stringContaining("payment for your One Bank plan.\n") }));
  });

  it("marks a definite rejection failed and leaves an unknown outcome claimed", async () => {
    const rejected = deps({ send: vi.fn(async () => ({ ok: false as const, outcome: "rejected" as const })) });
    expect((await run(rejected)).counts).toEqual({ send_failed: 1 });
    expect(rejected.finish).toHaveBeenCalledWith("sub_failing0001", expect.any(String), "failed");
    const unknown = deps({ send: vi.fn(async () => ({ ok: false as const, outcome: "unknown" as const })) });
    expect((await run(unknown)).counts).toEqual({ send_outcome_unknown: 1 });
    expect(unknown.finish).not.toHaveBeenCalled();
  });

  it("reports a lookup failure with a safe code, never the message", async () => {
    const d = deps({ entitlementsFor: vi.fn(async () => { throw Object.assign(new Error("permission denied for table entitlements"), { code: "42501" }); }) });
    const result = await run(d);
    expect(result.counts).toEqual({ lookup_failed: 1 });
    expect(JSON.stringify(result)).not.toContain("permission denied");
  });

  it("refuses a run past its safety cap", async () => {
    const many = Array.from({ length: MAX_PAYMENT_REMINDERS_PER_RUN + 1 }, (_, index) => sub({ id: `sub_failing${String(index).padStart(4, "0")}` }));
    await expect(run(deps({}, many))).rejects.toThrow("safety cap");
  });
});
