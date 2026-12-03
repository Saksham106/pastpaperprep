import { beforeEach, describe, expect, it, vi } from "vitest";
import { adoptRenewalPaymentMethod } from "@/lib/renewal-card-adoption";

const list = vi.fn(); const retrieveSub = vi.fn(); const update = vi.fn(); const retrievePm = vi.fn();
const stripe = { invoicePayments: { list }, subscriptions: { retrieve: retrieveSub, update }, paymentMethods: { retrieve: retrievePm } };

const invoice = { id: "in_1", status: "paid", billing_reason: "subscription_cycle", customer: "cus_a", parent: { type: "subscription_details", subscription_details: { subscription: "sub_a" } } };
const paidWith = (pm: string, extra: Record<string, unknown> = {}) => ({
  data: [{ invoice: "in_1", status: "paid", payment: { type: "payment_intent", payment_intent: { status: "succeeded", customer: "cus_a", payment_method: pm, ...extra } } }],
});

beforeEach(() => {
  vi.resetAllMocks();
  list.mockResolvedValue(paidWith("pm_new"));
  retrieveSub.mockResolvedValue({ id: "sub_a", status: "past_due", customer: "cus_a", default_payment_method: "pm_old" });
  retrievePm.mockResolvedValue({ id: "pm_new", customer: "cus_a", type: "card" });
  update.mockResolvedValue({});
});

describe("adoptRenewalPaymentMethod", () => {
  it("makes the saved card that paid a renewal the subscription's card", async () => {
    await expect(adoptRenewalPaymentMethod(stripe, invoice)).resolves.toBe("adopted");
    expect(list).toHaveBeenCalledWith({ invoice: "in_1", limit: 10, expand: ["data.payment.payment_intent"] }, expect.any(Object));
    expect(update).toHaveBeenCalledWith("sub_a", { default_payment_method: "pm_new" }, expect.objectContaining({ idempotencyKey: "pastpaperprep-adopt-renewal-card-in_1" }));
  });

  it("does nothing when the same card paid", async () => {
    list.mockResolvedValue(paidWith("pm_old"));
    await expect(adoptRenewalPaymentMethod(stripe, invoice)).resolves.toBe("same");
    expect(update).not.toHaveBeenCalled();
  });

  it("skips a card that isn't saved to this customer, or can't renew", async () => {
    retrievePm.mockResolvedValue({ id: "pm_new", customer: null, type: "card" });
    await expect(adoptRenewalPaymentMethod(stripe, invoice)).resolves.toBe("skipped");
    retrievePm.mockResolvedValue({ id: "pm_new", customer: "cus_other", type: "card" });
    await expect(adoptRenewalPaymentMethod(stripe, invoice)).resolves.toBe("skipped");
    retrievePm.mockResolvedValue({ id: "pm_new", customer: "cus_a", type: "klarna" });
    await expect(adoptRenewalPaymentMethod(stripe, invoice)).resolves.toBe("skipped");
    expect(update).not.toHaveBeenCalled();
  });

  it("only acts on paid renewals of this customer's live subscription", async () => {
    for (const changed of [{ status: "open" }, { billing_reason: "subscription_create" }, { billing_reason: "manual" }, { parent: null }, { customer: null }]) {
      await expect(adoptRenewalPaymentMethod(stripe, { ...invoice, ...changed })).resolves.toBe("skipped");
    }
    expect(list).not.toHaveBeenCalled();
    retrieveSub.mockResolvedValue({ id: "sub_a", status: "canceled", customer: "cus_a", default_payment_method: "pm_old" });
    await expect(adoptRenewalPaymentMethod(stripe, invoice)).resolves.toBe("skipped");
    retrieveSub.mockResolvedValue({ id: "sub_a", status: "active", customer: "cus_other", default_payment_method: "pm_old" });
    await expect(adoptRenewalPaymentMethod(stripe, invoice)).resolves.toBe("skipped");
    expect(update).not.toHaveBeenCalled();
  });

  it("ignores payments that didn't succeed, belong elsewhere, or have no card", async () => {
    list.mockResolvedValue(paidWith("pm_new", { status: "requires_payment_method" }));
    await expect(adoptRenewalPaymentMethod(stripe, invoice)).resolves.toBe("skipped");
    list.mockResolvedValue(paidWith("pm_new", { customer: "cus_other" }));
    await expect(adoptRenewalPaymentMethod(stripe, invoice)).resolves.toBe("skipped");
    list.mockResolvedValue({ data: [{ invoice: "in_2", status: "paid", payment: { type: "payment_intent", payment_intent: { status: "succeeded", customer: "cus_a", payment_method: "pm_new" } } }] });
    await expect(adoptRenewalPaymentMethod(stripe, invoice)).resolves.toBe("skipped");
    list.mockResolvedValue({ data: [] });
    await expect(adoptRenewalPaymentMethod(stripe, invoice)).resolves.toBe("skipped");
    expect(update).not.toHaveBeenCalled();
  });
});
