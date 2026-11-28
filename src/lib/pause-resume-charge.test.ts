import { describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import { chargeAndResumeFlexible, completeResumeTransition, ResumePaymentDeclined, ResumeRefunded, ResumeUnavailable, ResumeUnresolved, verifyResumeInvoice } from "./pause-resume-charge";
import { addBillingMonths } from "./subscription-pause";

const NOW = Date.parse("2027-01-05T10:00:00Z");
type Inv = { id: string; status: string; customer: string; currency: string; amount_paid: number; metadata: Record<string, string>; status_transitions: { paid_at: number | null } };

/** A small stateful Stripe: invoices, one subscription, payments and refunds. Faults are injected per test. */
function fakeStripe(initial: { declines?: boolean; payLost?: boolean; voidFails?: boolean; transitionFails?: boolean; readFails?: boolean; refunded?: boolean } = {}) {
  const opts = { ...initial };
  const clock = NOW / 1000;
  const sub = {
    id: "sub_1", customer: "cus_1", default_payment_method: "pm_1", pause_collection: { behavior: "void" } as unknown,
    metadata: { user_id: "u1", pause_access_until: "2026-12-26T00:00:00.000Z", pause_resumes_at: "2027-02-26T00:00:00.000Z" } as Record<string, string>,
    items: { data: [{ id: "si_1", quantity: 1, price: { id: "price_m", currency: "usd" }, current_period_start: clock - 10 * 86400, current_period_end: clock + 20 * 86400 }] },
  };
  const invoices = new Map<string, Inv>();
  let n = 0;
  const calls: string[] = [];
  const stripe = {
    invoices: {
      create: vi.fn(async (p: { customer: string; currency: string; metadata: Record<string, string> }) => { calls.push("invoice.create"); const inv = { id: `in_${++n}`, status: "draft", customer: p.customer, currency: p.currency, amount_paid: 0, metadata: { ...p.metadata }, status_transitions: { paid_at: null } }; invoices.set(inv.id, inv); return inv; }),
      retrieve: vi.fn(async (id: string) => ({ ...invoices.get(id)! })),
      del: vi.fn(async (id: string) => { calls.push("invoice.del"); invoices.delete(id); return { id, deleted: true }; }),
      finalizeInvoice: vi.fn(async (id: string) => { calls.push("finalize"); invoices.get(id)!.status = "open"; return invoices.get(id); }),
      pay: vi.fn(async (id: string) => {
        calls.push("pay");
        const inv = invoices.get(id)!;
        if (opts.declines) throw Object.assign(new Error("declined"), { type: "StripeCardError" });
        inv.status = "paid"; inv.amount_paid = Number(inv.metadata.expected_amount); inv.status_transitions.paid_at = clock;
        if (opts.payLost) throw new Error("socket hang up");
        return { ...inv };
      }),
      voidInvoice: vi.fn(async (id: string) => { calls.push("void"); if (!opts.voidFails) invoices.get(id)!.status = "void"; return invoices.get(id); }),
    },
    invoiceItems: { create: vi.fn(async () => { calls.push("item"); return {}; }) },
    subscriptions: {
      update: vi.fn(async (_id: string, p: { metadata?: Record<string, string>; pause_collection?: string; billing_cycle_anchor?: string }) => {
        if (p.billing_cycle_anchor && opts.transitionFails) { calls.push("transition-failed"); throw new Error("timeout"); }
        calls.push(p.billing_cycle_anchor ? "transition" : `meta:${Object.keys(p.metadata ?? {}).join(",")}`);
        for (const [k, v] of Object.entries(p.metadata ?? {})) { if (v === "") delete sub.metadata[k]; else sub.metadata[k] = v; }
        if (p.pause_collection === "") sub.pause_collection = null;
        if (p.billing_cycle_anchor === "now") {
          const item = sub.items.data[0];
          item.current_period_start = clock;
          item.current_period_end = addBillingMonths(new Date(clock * 1000), new Date(clock * 1000), 1).getTime() / 1000;
        }
        return structuredClone(sub);
      }),
      retrieve: vi.fn(async () => { if (opts.readFails) throw new Error("read failed"); return structuredClone(sub); }),
    },
    invoicePayments: { list: vi.fn(async ({ invoice }: { invoice: string }) => ({ data: invoices.get(invoice)?.status === "paid" ? [{ status: "paid", payment: { type: "payment_intent", payment_intent: `pi_${invoice}` } }] : [] })) },
    paymentIntents: { retrieve: vi.fn(async () => ({ status: "succeeded", latest_charge: { refunded: Boolean(opts.refunded), amount_refunded: opts.refunded ? 600 : 0, disputed: false } })) },
    refunds: { create: vi.fn(async () => { calls.push("refund"); return { status: "succeeded" }; }) },
  };
  return { stripe: stripe as unknown as Stripe, raw: stripe, sub, invoices, calls, opts };
}
const input = { intentId: "i1", amountCents: 600, currency: "usd", nowMs: NOW };
const subOf = (f: ReturnType<typeof fakeStripe>) => structuredClone(f.sub) as unknown as Stripe.Subscription;

describe("flexible early resume", () => {
  it("records the attempt before charging, charges once, then finishes the resume with proof", async () => {
    const f = fakeStripe();
    expect(await chargeAndResumeFlexible(f.stripe, subOf(f), input)).toEqual({ invoiceId: "in_1" });
    expect(f.calls.indexOf("meta:pause_resume_pending")).toBeLessThan(f.calls.indexOf("pay"));
    expect(f.calls.filter((c) => c === "pay")).toHaveLength(1);
    expect(f.sub.pause_collection).toBeNull();
    expect(f.sub.metadata).toMatchObject({ pause_resume_invoice: "in_1" });
    expect(f.sub.metadata.pause_resume_pending).toBeUndefined();
    expect(f.raw.invoices.create).toHaveBeenCalledWith(expect.objectContaining({ default_payment_method: "pm_1", pending_invoice_items_behavior: "exclude", discounts: [],
      metadata: expect.objectContaining({ subscription_item: "si_1", price_id: "price_m", quantity: "1", currency: "usd", expected_amount: "600" }) }), expect.anything());
    expect(await verifyResumeInvoice(f.stripe, subOf(f))).toBe(true);
  });
  it("reconciles a lost payment response instead of charging again", async () => {
    const f = fakeStripe({ payLost: true });
    expect(await chargeAndResumeFlexible(f.stripe, subOf(f), input)).toEqual({ invoiceId: "in_1" });
    expect(f.invoices.size).toBe(1);
    expect(f.calls).not.toContain("void");
  });
  it("finishes an earlier paid attempt on retry, with no second invoice", async () => {
    // Paid, then the resume step's outcome can't be read: unresolved, the attempt stays recorded.
    const g = fakeStripe({ transitionFails: true, readFails: true });
    await expect(chargeAndResumeFlexible(g.stripe, subOf(g), input)).rejects.toBeInstanceOf(ResumeUnresolved);
    expect(g.sub.metadata.pause_resume_pending).toBe("in_1");
    expect(g.calls).not.toContain("refund");
    g.opts.transitionFails = false; g.opts.readFails = false;
    expect(await chargeAndResumeFlexible(g.stripe, subOf(g), { ...input, intentId: "i2" })).toEqual({ invoiceId: "in_1" });
    expect(g.invoices.size).toBe(1);
    expect(g.calls.filter((c) => c === "pay")).toHaveLength(1);
  });
  it("never charges a plan that's already resumed", async () => {
    const f = fakeStripe();
    await chargeAndResumeFlexible(f.stripe, subOf(f), input);
    await expect(chargeAndResumeFlexible(f.stripe, subOf(f), { ...input, intentId: "i2" })).rejects.toBeInstanceOf(ResumeUnavailable);
    expect(f.calls.filter((c) => c === "pay")).toHaveLength(1);
  });
  it("voids, confirms and clears a declined attempt", async () => {
    const f = fakeStripe({ declines: true });
    await expect(chargeAndResumeFlexible(f.stripe, subOf(f), input)).rejects.toBeInstanceOf(ResumePaymentDeclined);
    expect(f.invoices.get("in_1")!.status).toBe("void");
    expect(f.sub.metadata.pause_resume_pending).toBeUndefined();
    expect(f.sub.pause_collection).not.toBeNull();
  });
  it("keeps the attempt unresolved when a void can't be confirmed (no 'declined', no retry charge)", async () => {
    const f = fakeStripe({ declines: true, voidFails: true });
    await expect(chargeAndResumeFlexible(f.stripe, subOf(f), input)).rejects.toBeInstanceOf(ResumeUnresolved);
    expect(f.sub.metadata.pause_resume_pending).toBe("in_1");
    await expect(chargeAndResumeFlexible(f.stripe, subOf(f), { ...input, intentId: "i2" })).rejects.toBeInstanceOf(ResumeUnresolved);
    expect(f.invoices.size).toBe(1);
  });
  it("settles an earlier unpaid attempt before starting a new charge", async () => {
    const f = fakeStripe({ declines: true, voidFails: true });
    await expect(chargeAndResumeFlexible(f.stripe, subOf(f), input)).rejects.toBeInstanceOf(ResumeUnresolved);
    f.raw.invoices.voidInvoice.mockImplementation(async (id: string) => { f.invoices.get(id)!.status = "void"; return f.invoices.get(id); });
    f.raw.invoices.pay.mockImplementation(async (id: string) => { const inv = f.invoices.get(id)!; inv.status = "paid"; inv.amount_paid = 600; inv.status_transitions.paid_at = NOW / 1000; return { ...inv }; });
    expect(await chargeAndResumeFlexible(f.stripe, subOf(f), { ...input, intentId: "i2" })).toEqual({ invoiceId: "in_2" });
    expect(f.invoices.get("in_1")!.status).toBe("void");
  });
  it("refunds only when the resume definitely wasn't applied, and confirms the refund", async () => {
    const f = fakeStripe({ transitionFails: true });
    await expect(chargeAndResumeFlexible(f.stripe, subOf(f), input)).rejects.toBeInstanceOf(ResumeRefunded);
    expect(f.calls).toContain("refund");
    expect(f.sub.metadata.pause_resume_pending).toBeUndefined();
  });
  it("never refunds when the subscription state can't be read", async () => {
    const f = fakeStripe({ readFails: true });
    await expect(chargeAndResumeFlexible(f.stripe, subOf(f), input)).rejects.toBeInstanceOf(ResumeUnresolved);
    expect(f.calls).not.toContain("refund");
  });
  it("won't finish an earlier attempt whose payment was refunded", async () => {
    const f = fakeStripe({ transitionFails: true, readFails: true });
    await expect(chargeAndResumeFlexible(f.stripe, subOf(f), input)).rejects.toBeInstanceOf(ResumeUnresolved);
    f.opts.transitionFails = false; f.opts.readFails = false; f.opts.refunded = true;
    await expect(chargeAndResumeFlexible(f.stripe, subOf(f), { ...input, intentId: "i2" })).rejects.toBeInstanceOf(ResumeUnresolved);
    expect(f.sub.pause_collection).not.toBeNull();
  });
  it("refuses before any write without a saved card or price", async () => {
    const f = fakeStripe();
    await expect(chargeAndResumeFlexible(f.stripe, { ...subOf(f), default_payment_method: null } as Stripe.Subscription, input)).rejects.toBeInstanceOf(ResumeUnavailable);
    await expect(chargeAndResumeFlexible(f.stripe, subOf(f), { ...input, amountCents: 0 })).rejects.toBeInstanceOf(ResumeUnavailable);
    expect(f.calls).toEqual([]);
  });
  it("finishes a paid resume from the webhook when the request was lost", async () => {
    const f = fakeStripe({ transitionFails: true, readFails: true });
    await expect(chargeAndResumeFlexible(f.stripe, subOf(f), input)).rejects.toBeInstanceOf(ResumeUnresolved);
    f.opts.transitionFails = false; f.opts.readFails = false;
    await completeResumeTransition(f.stripe, "sub_1", "in_1", NOW + 30_000);
    expect(await verifyResumeInvoice(f.stripe, subOf(f))).toBe(true);
  });
});

describe("resume invoice proof", () => {
  async function resumed(opts: Parameters<typeof fakeStripe>[0] = {}) {
    const f = fakeStripe(opts);
    await chargeAndResumeFlexible(f.stripe, subOf(f), input);
    return f;
  }
  it.each([
    ["a refunded payment", (f: ReturnType<typeof fakeStripe>) => { f.raw.paymentIntents.retrieve.mockResolvedValue({ status: "succeeded", latest_charge: { refunded: true, amount_refunded: 600, disputed: false } }); }],
    ["a disputed payment", (f: ReturnType<typeof fakeStripe>) => { f.raw.paymentIntents.retrieve.mockResolvedValue({ status: "succeeded", latest_charge: { refunded: false, amount_refunded: 0, disputed: true } }); }],
    ["another price", (f: ReturnType<typeof fakeStripe>) => { f.sub.items.data[0].price = { id: "price_all", currency: "usd" }; }],
    ["another quantity", (f: ReturnType<typeof fakeStripe>) => { f.sub.items.data[0].quantity = 3; }],
    ["another item", (f: ReturnType<typeof fakeStripe>) => { f.sub.items.data[0].id = "si_2"; }],
    ["a later period", (f: ReturnType<typeof fakeStripe>) => { const i = f.sub.items.data[0]; i.current_period_start = i.current_period_end; i.current_period_end = addBillingMonths(new Date(i.current_period_start * 1000), new Date(i.current_period_start * 1000), 1).getTime() / 1000; }],
    ["a period that isn't one month", (f: ReturnType<typeof fakeStripe>) => { f.sub.items.data[0].current_period_end += 86400; }],
    ["an unpaid invoice", (f: ReturnType<typeof fakeStripe>) => { f.invoices.get("in_1")!.status = "void"; }],
    ["another subscription's invoice", (f: ReturnType<typeof fakeStripe>) => { f.invoices.get("in_1")!.metadata.subscription_id = "sub_2"; }],
  ])("rejects %s", async (_name, tamper) => {
    const f = await resumed();
    expect(await verifyResumeInvoice(f.stripe, subOf(f))).toBe(true);
    tamper(f);
    expect(await verifyResumeInvoice(f.stripe, subOf(f))).toBe(false);
  });
  it("is never proof without the recorded invoice", async () => {
    const f = fakeStripe();
    expect(await verifyResumeInvoice(f.stripe, subOf(f))).toBe(false);
  });
});
