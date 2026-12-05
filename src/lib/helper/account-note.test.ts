import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: vi.fn() }) }));

import type { AccessEntitlement } from "@/lib/access";
import { accountNote, asksAboutBilling, billingLines, creditsLine, guestNote, planLine } from "@/lib/helper/account-note";
import type { PaymentFailedNotice, SubscriptionLike } from "@/lib/payment-failed-notice";

const now = new Date("2026-12-02T12:00:00Z");
const banks = [{ slug: "igcse", title: "IGCSE Maths 0580" }, { slug: "ib-hl", title: "IB Maths AA HL" }];
const row = (productId: AccessEntitlement["productId"], extra: Partial<AccessEntitlement> = {}): AccessEntitlement => ({ productId, status: "active", startsAt: "2026-01-01T00:00:00Z", expiresAt: null, ...extra });
const at = (iso: string) => Math.floor(Date.parse(iso) / 1000);

describe("Pepper's account note", () => {
  it("spots billing and access questions, and leaves study questions alone", () => {
    for (const text of ["why did my payment fail?", "How do I cancel", "can I get a refund", "is my plan active", "I'm locked out of the paper"]) expect(asksAboutBilling(text), text).toBe(true);
    for (const text of ["what is a vector?", "explain osmosis", "find 2023 paper 2"]) expect(asksAboutBilling(text), text).toBe(false);
  });

  it("names the plan from the account's current access", () => {
    expect(planLine([], now, banks)).toBe("Plan: free account (free questions in every bank; no paid banks).");
    expect(planLine([row("bank_igcse")], now, banks)).toBe("Plan: 1 bank: IGCSE Maths 0580.");
    expect(planLine([row("bundle_all")], now, banks)).toBe("Plan: All Access (every bank).");
    expect(planLine([row("lifetime_all_access")], now, banks)).toMatch(/^Plan: Lifetime/);
    expect(planLine([row("exam_pass_all", { expiresAt: "2027-06-30T23:59:59.000Z" })], now, banks)).toBe("Plan: exam pass (every bank), paid once, no renewals; access ends 30 June 2027.");
    expect(planLine([row("exam_pass_banks", { selectedBankIds: ["igcse"], expiresAt: "2027-06-30T23:59:59.000Z" })], now, banks)).toBe("Plan: exam pass (1 bank: IGCSE Maths 0580), paid once, no renewals; access ends 30 June 2027.");
    expect(planLine([row("exam_pass_all", { expiresAt: "2026-11-30T23:59:59.000Z" })], now, banks)).toMatch(/^Plan: free account/);
    expect(planLine([row("bank_igcse", { expiresAt: "2026-11-01T00:00:00Z" })], now, banks)).toMatch(/^Plan: free account/);
  });

  it("states credits and the guest allowance", () => {
    expect(creditsLine({ tier: "free", weekly: 150, planLeft: 140, packLeft: 0, resetsAt: "2026-12-07T00:00:00Z" })).toBe("Pepper credits left after this message: 140 of 150 this week; the week resets 7 December 2026.");
    expect(guestNote(3)).toContain("have 3 left after this one");
    expect(guestNote(3)).toContain("/login");
  });

  it("leads with a failed payment and where to pay it", () => {
    const notice: PaymentFailedNotice = { invoiceId: "in_1", amountCents: 999, currency: "usd", accessEndsAt: "2026-12-09T00:00:00Z", accessEnded: false, nextRetryAt: "2026-12-05T00:00:00Z", payUrl: null, reason: null, canRetry: false };
    const lines = billingLines([{ id: "sub_1", status: "past_due", customer: "cus_1" }], notice);
    expect(lines[0]).toBe("A payment of 9.99 USD is unpaid. Paid access continues until 9 December 2026 unless it is paid. The card will be tried again on 5 December 2026.");
    expect(lines[1]).toContain("/account/billing");
    expect(billingLines([], { ...notice, accessEnded: true })[0]).toContain("paid access has stopped");
  });

  it("describes renewing, cancelling, trial and paused subscriptions without card details", () => {
    const sub = (extra: Record<string, unknown>) => ({ id: "sub", customer: "cus_1", status: "active", items: { data: [{ current_period_end: at("2027-01-02T00:00:00Z"), price: { recurring: { interval: "month" } } }] }, ...extra }) as unknown as SubscriptionLike;
    expect(billingLines([sub({})], null)).toEqual(["A monthly subscription renews on 2 January 2027."]);
    expect(billingLines([sub({ cancel_at_period_end: true })], null)[0]).toBe("A monthly subscription is set to cancel; access lasts until 2 January 2027.");
    expect(billingLines([sub({ status: "trialing" })], null)[0]).toBe("A monthly subscription is in a free trial until 2 January 2027.");
    expect(billingLines([sub({ pause_collection: { behavior: "void" } })], null)[0]).toBe("A monthly subscription is paused.");
    expect(billingLines([sub({ status: "canceled" })], null)).toEqual([]);
    // States we can't describe exactly get no claim at all (Pepper sends those to hello@).
    expect(billingLines([sub({ status: "incomplete" })], null)).toEqual([]);
    expect(billingLines([sub({ status: "past_due" })], null)).toEqual([]);
  });

  it("wraps the lines and drops empty ones", () => {
    expect(accountNote(["Plan: x.", null, "Credits."])).toMatch(/:\n- Plan: x\.\n- Credits\.$/);
  });
});
