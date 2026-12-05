import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const capture = vi.hoisted(() => vi.fn());
vi.mock("@/lib/server-conversion-analytics", () => ({ captureConversionOutcome: capture }));

import { fulfillExamPass, revokeExamPassPayment } from "@/lib/exam-pass-fulfillment";

const USER = "11111111-1111-4111-8111-111111111111";
const BANKS = "[\"ib-hl\",\"ib-sl\",\"igcse\"]";
// Stripe created the session on 4 December 2026: 7 months to 30 June 2027 for three banks ($12 a month, $84).
const CREATED = Date.parse("2026-12-04T12:00:00Z") / 1000;
const meta = { user_id: USER, purchase_type: "exam_pass", product_id: "exam_pass_banks", pass_session: "may-jun-2027", pass_months: "7", selected_bank_ids: BANKS, billing_intent_id: "intent-1" };
const productMeta = { purchase_type: "exam_pass", product_id: "exam_pass_banks", pass_session: "may-jun-2027", pass_months: "7", selected_bank_ids: BANKS };
const session = (overrides: Record<string, unknown> = {}) => ({
  id: "cs_1", mode: "payment", payment_status: "paid", client_reference_id: USER, customer: "cus_1", payment_intent: "pi_1",
  amount_total: 8400, currency: "usd", created: CREATED, metadata: { ...meta }, ...overrides,
}) as never;
const lineItem = (overrides: Record<string, unknown> = {}, product: Record<string, unknown> = productMeta) => ({
  quantity: 1, amount_subtotal: 8400, currency: "usd",
  price: { unit_amount: 8400, currency: "usd", recurring: null, product: { metadata: { ...product } } },
  ...overrides,
});
const intent = (overrides: Record<string, unknown> = {}) => ({ status: "succeeded", customer: "cus_1", amount_received: 8400, currency: "usd", metadata: { ...meta }, ...overrides });

const listLineItems = vi.fn();
const retrieve = vi.fn();
const rpc = vi.fn();
const stripe = { checkout: { sessions: { listLineItems } }, paymentIntents: { retrieve } } as never;
const admin = { rpc };
const fulfilResult = (data: unknown, error: unknown = null) =>
  rpc.mockImplementation(async (name: string) => name === "get_stripe_customer_id" ? { data: "cus_1", error: null } : { data, error });

describe("exam pass fulfilment", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listLineItems.mockResolvedValue({ data: [lineItem()], has_more: false });
    retrieve.mockResolvedValue(intent());
    fulfilResult("applied");
  });

  it("grants a verified banks pass until the session end through the SQL function, and counts it once", async () => {
    expect(await fulfillExamPass(stripe, admin, session(), 1)).toEqual({ status: 200, body: { received: true } });
    expect(rpc).toHaveBeenCalledWith("fulfill_exam_pass", {
      p_user_id: USER, p_session_id: "cs_1", p_payment_intent_id: "pi_1", p_product_id: "exam_pass_banks",
      p_selected_bank_ids: ["ib-hl", "ib-sl", "igcse"], p_pass_session: "may-jun-2027", p_months: 7, p_amount_cents: 8400, p_currency: "usd",
      p_access_until: "2027-06-30T23:59:59.000Z", p_purchased_at: new Date(CREATED * 1000).toISOString(),
    });
    expect(capture).toHaveBeenCalledWith(expect.objectContaining({ outcome: "exam_pass_paid", eventKey: "stripe:checkout:cs_1", userId: USER, product: "exam_pass_banks", selectedBankIds: BANKS }));
  });

  it("grants All Access with no bank list", async () => {
    const allMeta = { ...meta, product_id: "exam_pass_all" } as Record<string, string>;
    delete allMeta.selected_bank_ids;
    const allProduct = { purchase_type: "exam_pass", product_id: "exam_pass_all", pass_session: "may-jun-2027", pass_months: "7" };
    listLineItems.mockResolvedValue({ data: [lineItem({ amount_subtotal: 15400, price: { unit_amount: 15400, currency: "usd", recurring: null, product: { metadata: allProduct } } })], has_more: false });
    retrieve.mockResolvedValue(intent({ amount_received: 15400, metadata: allMeta }));
    expect((await fulfillExamPass(stripe, admin, session({ amount_total: 15400, metadata: allMeta }), 1)).status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("fulfill_exam_pass", expect.objectContaining({ p_product_id: "exam_pass_all", p_selected_bank_ids: null, p_amount_cents: 15400 }));
  });

  it("acknowledges a replay and a payment already refunded or disputed without counting it", async () => {
    for (const result of ["duplicate", "revoked"]) {
      capture.mockClear();
      fulfilResult(result);
      expect((await fulfillExamPass(stripe, admin, session(), 1)).status).toBe(200);
      expect(capture).not.toHaveBeenCalled();
    }
  });

  it("waits for an unpaid asynchronous payment (UPI, bank debits) without granting", async () => {
    expect((await fulfillExamPass(stripe, admin, session({ payment_status: "unpaid" }), 1)).status).toBe(200);
    expect(rpc).not.toHaveBeenCalled();
    expect(listLineItems).not.toHaveBeenCalled();
  });

  it("rejects any mismatch between the session, line item, payment and the server's prices", async () => {
    const tampered = [
      session({ metadata: { ...meta, selected_bank_ids: "[\"igcse\"]" } }),
      session({ metadata: { ...meta, selected_bank_ids: "[\"igcse\",\"ib-hl\",\"ib-sl\"]" } }),
      session({ metadata: { ...meta, pass_session: "may-jun-2026" } }),
      // Fewer months than were left when Stripe created the session, or a session stamped months after it was priced.
      session({ amount_total: 7200, metadata: { ...meta, pass_months: "6" } }),
      session({ created: Date.parse("2027-03-01T00:00:00Z") / 1000 }),
      session({ metadata: { ...meta, pass_months: "x" } }),
      session({ metadata: { ...meta, user_id: "22222222-2222-4222-8222-222222222222" } }),
      session({ metadata: { ...meta, billing_intent_id: "" } }),
      session({ client_reference_id: "not-a-uuid", metadata: { ...meta, user_id: "not-a-uuid" } }),
      session({ amount_total: 2900 }),
      session({ currency: "inr" }),
      session({ mode: "subscription" }),
    ];
    for (const bad of tampered) expect((await fulfillExamPass(stripe, admin, bad, 1)).status).toBe(400);
    const badItems = [
      lineItem({ quantity: 3 }),
      lineItem({ price: { unit_amount: 8400, currency: "usd", recurring: { interval: "month" }, product: { metadata: productMeta } } }),
      lineItem({}, { ...productMeta, selected_bank_ids: "[\"igcse\"]" }),
      lineItem({}, { ...productMeta, pass_session: "oct-nov-2027" }),
      lineItem({}, { ...productMeta, pass_months: "6" }),
      lineItem({}, { ...productMeta, purchase_type: "lifetime" }),
    ];
    for (const item of badItems) {
      listLineItems.mockResolvedValueOnce({ data: [item], has_more: false });
      expect((await fulfillExamPass(stripe, admin, session(), 1)).status).toBe(400);
    }
    for (const bad of [intent({ status: "processing" }), intent({ customer: "cus_2" }), intent({ amount_received: 100 }), intent({ metadata: { ...meta, billing_intent_id: "intent-2" } }), intent({ metadata: { ...meta, selected_bank_ids: "[\"igcse\"]" } }), intent({ metadata: { ...meta, pass_months: "8" } })]) {
      retrieve.mockResolvedValueOnce(bad);
      expect((await fulfillExamPass(stripe, admin, session(), 1)).status).toBe(400);
    }
    expect(rpc).not.toHaveBeenCalledWith("fulfill_exam_pass", expect.anything());
  });

  it("asks Stripe to retry when Stripe, the customer mapping or the grant can't be confirmed", async () => {
    listLineItems.mockRejectedValueOnce(new Error("down"));
    expect((await fulfillExamPass(stripe, admin, session(), 1)).status).toBe(500);
    retrieve.mockRejectedValueOnce(new Error("down"));
    expect((await fulfillExamPass(stripe, admin, session(), 1)).status).toBe(500);
    rpc.mockImplementation(async (name: string) => name === "get_stripe_customer_id" ? { data: "cus_other", error: null } : { data: "applied", error: null });
    expect((await fulfillExamPass(stripe, admin, session(), 1)).status).toBe(500);
    fulfilResult(null, { message: "exam pass already current" });
    expect((await fulfillExamPass(stripe, admin, session(), 1)).status).toBe(500);
    expect(capture).not.toHaveBeenCalled();
  });
});

describe("exam pass revocation", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    rpc.mockResolvedValue({ data: "revoked", error: null });
  });

  it("revokes a refunded or disputed pass payment", async () => {
    retrieve.mockResolvedValue(intent());
    expect(await revokeExamPassPayment(stripe, admin, "pi_1", "refunded")).toBe(true);
    expect(rpc).toHaveBeenCalledWith("revoke_exam_pass", { p_payment_intent_id: "pi_1", p_reason: "refunded" });
    expect(await revokeExamPassPayment(stripe, admin, "pi_1", "disputed")).toBe(true);
    expect(rpc).toHaveBeenLastCalledWith("revoke_exam_pass", { p_payment_intent_id: "pi_1", p_reason: "disputed" });
  });

  it("leaves other payments alone", async () => {
    retrieve.mockResolvedValue(intent({ metadata: { purchase_type: "helper_credits" } }));
    expect(await revokeExamPassPayment(stripe, admin, "pi_1", "refunded")).toBe(true);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("returns false so Stripe retries when it can't be checked or recorded", async () => {
    retrieve.mockRejectedValueOnce(new Error("down"));
    expect(await revokeExamPassPayment(stripe, admin, "pi_1", "refunded")).toBe(false);
    retrieve.mockResolvedValue(intent());
    rpc.mockResolvedValue({ data: null, error: new Error("db") });
    expect(await revokeExamPassPayment(stripe, admin, "pi_1", "refunded")).toBe(false);
  });
});
