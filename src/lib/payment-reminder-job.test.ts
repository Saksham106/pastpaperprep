import { describe, expect, it, vi } from "vitest";
import type { SubscriptionLike } from "@/lib/payment-failed-notice";
import { buildPaymentReminderEmail, graceEndOf, paymentReminderDue } from "@/lib/payment-reminder";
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

function claimStore() {
  const rows = new Map<string, EmailPayload>();
  return {
    rows,
    claim: vi.fn(async (id: string, endsAt: string, _user: string, payload: EmailPayload) => {
      const key = `${id}|${endsAt}`;
      if (rows.has(key)) return null;
      rows.set(key, payload);
      return payload;
    }),
  };
}

function deps(overrides: Partial<PaymentReminderJobDeps> = {}, subscriptions = [sub()]) {
  const store = claimStore();
  const base: PaymentReminderJobDeps = {
    listPastDueSubscriptions: vi.fn(async () => subscriptions),
    listCustomerSubscriptions: vi.fn(async () => subscriptions),
    customerIdFor: vi.fn(async () => "cus_1"),
    entitlementsFor: vi.fn(async () => []),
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

  it("has no grace end for paused, scheduled or non-past-due plans", () => {
    expect(graceEndOf(sub())).toBe(GRACE_END);
    expect(graceEndOf(sub({ status: "active" }))).toBeNull();
    expect(graceEndOf(sub({ pause_collection: { behavior: "void" } }))).toBeNull();
    expect(graceEndOf(sub({ schedule: "sub_sched_1" }))).toBeNull();
    // A grace reaching the period end would share the access-end reminder's row key.
    expect(graceEndOf(sub({ items: { data: [{ current_period_start: START, current_period_end: START + 7 * DAY }] } }))).toBeNull();
  });

  it("writes a short email with the reason, the date, a pay link and the retry line", () => {
    const email = buildPaymentReminderEmail({ metadata: { product_id: "bank_igcse" }, amountCents: 1400, currency: "usd", reason: "declined", graceEnd: Date.UTC(2026, 11, 18, 4, 44) / 1000, payUrl: PAY_URL, siteUrl: SITE });
    expect(email.subject).toBe("Your PastPaperPrep access pauses on December 18");
    expect(email.text).toContain("We couldn't take the $14.00 payment for your One Bank plan. Your bank declined it.");
    expect(email.text).toContain("same card or a different one");
    expect(email.text).toContain(`Pay now: ${PAY_URL}`);
    expect(email.text).toContain("keep trying your card automatically");
    expect(email.html).toContain(`href="${PAY_URL}"`);
  });

  it("falls back to the account page without a hosted invoice link", () => {
    const email = buildPaymentReminderEmail({ metadata: null, amountCents: 600, currency: "usd", reason: null, graceEnd: GRACE_END, payUrl: null, siteUrl: SITE });
    expect(email.text).toContain(`Pay now: ${SITE}/account/subscription`);
    expect(email.text).toContain("payment for your PastPaperPrep plan.\n");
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
      to: "student@example.com", subject: expect.stringContaining("access pauses on"), idempotencyKey: `payment-reminder/sub_failing0001/${GRACE_END}`,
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
