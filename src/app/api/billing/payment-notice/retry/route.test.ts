import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const getUser = vi.fn(); const adminRpc = vi.fn(); const subscriptionsList = vi.fn(); const invoicesPay = vi.fn(); const invoicesRetrieve = vi.fn(); const invoicePaymentsList = vi.fn();
let billingEnabled = true;
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({ auth: { getUser } })) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({ rpc: adminRpc })) }));
vi.mock("@/lib/stripe", () => ({ createStripeClient: vi.fn(() => ({ subscriptions: { list: subscriptionsList }, invoices: { pay: invoicesPay, retrieve: invoicesRetrieve }, invoicePayments: { list: invoicePaymentsList } })) }));
vi.mock("@/lib/stripe-config", () => ({ isStripeBillingEnabled: () => billingEnabled, getStripeConfig: () => ({ secretKey: "sk_test_x" }) }));
vi.mock("@/lib/route-failure-reporting", () => ({ withFailureReporting: (_route: string, handler: unknown) => handler }));
import { POST } from "@/app/api/billing/payment-notice/retry/route";

const USER = "11111111-1111-4111-8111-111111111111";
const INVOICE = "in_1RenewalAbc";
const now = Math.floor(Date.now() / 1000);
const pastDue = {
  id: "sub_a", status: "past_due", customer: "cus_a", metadata: { user_id: USER }, default_payment_method: "pm_1",
  items: { data: [{ current_period_start: now - 86_400, current_period_end: now + 29 * 86_400 }] },
  latest_invoice: { id: INVOICE, status: "open", customer: "cus_a", amount_remaining: 1000, currency: "usd", attempt_count: 1, billing_reason: "subscription_cycle", next_payment_attempt: now + 86_400, hosted_invoice_url: "https://invoice.stripe.com/i/acct_1/x" },
};
const failure = (error: Record<string, unknown>) => ({ data: [{ invoice: INVOICE, is_default: true, payment: { payment_intent: { last_payment_error: error } } }] });

function post(body: unknown, contentType = "application/json") {
  return new Request("https://pastpaperprep.com/api/billing/payment-notice/retry", {
    method: "POST", headers: { "content-type": contentType }, body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function ready() {
  getUser.mockResolvedValue({ data: { user: { id: USER } } });
  adminRpc.mockResolvedValue({ data: "cus_a", error: null });
  subscriptionsList.mockResolvedValue({ data: [pastDue], has_more: false });
  invoicePaymentsList.mockResolvedValue(failure({ code: "card_declined", decline_code: "insufficient_funds" }));
  invoicesPay.mockResolvedValue({ id: INVOICE, status: "paid" });
  invoicesRetrieve.mockResolvedValue({ id: INVOICE, customer: "cus_a", status: "paid" });
}

describe("POST /api/billing/payment-notice/retry", () => {
  beforeEach(() => { vi.resetAllMocks(); billingEnabled = true; });

  it("rejects signed-out requests before anything else", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const response = await POST(post({ invoiceId: INVOICE }));
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(adminRpc).not.toHaveBeenCalled();
    expect(invoicesPay).not.toHaveBeenCalled();
  });

  it("accepts only a JSON body naming one well-formed invoice", async () => {
    getUser.mockResolvedValue({ data: { user: { id: USER } } });
    expect((await POST(post(`invoiceId=${INVOICE}`, "application/x-www-form-urlencoded"))).status).toBe(415);
    expect((await POST(post({ invoiceId: INVOICE }, "text/plain"))).status).toBe(415);
    for (const bad of ["null", "[]", "1", "not json", JSON.stringify({}), JSON.stringify({ invoiceId: "sub_123456789" }), JSON.stringify({ invoiceId: "in_../../x" })]) {
      expect((await POST(post(bad))).status).toBe(400);
    }
    expect(adminRpc).not.toHaveBeenCalled();
    expect(invoicesPay).not.toHaveBeenCalled();
  });

  it("charges the saved card once and says paid only after reading the invoice back", async () => {
    ready();
    const response = await POST(post({ invoiceId: INVOICE }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "paid" });
    expect(adminRpc).toHaveBeenCalledWith("get_stripe_customer_id", { p_user_id: USER });
    expect(invoicesPay).toHaveBeenCalledTimes(1);
    const [id, params, options] = invoicesPay.mock.calls[0];
    expect(id).toBe(INVOICE);
    expect(params).toEqual({ off_session: true, payment_method: "pm_1" });
    expect(options.idempotencyKey).toMatch(new RegExp(`^pastpaperprep-renewal-retry-${INVOICE}-pm_1-\\d+$`));
    expect(invoicesRetrieve).toHaveBeenCalledWith(INVOICE, {}, expect.any(Object));
  });

  it("won't retry when the invoice names a different card than the subscription", async () => {
    ready();
    subscriptionsList.mockResolvedValue({ data: [{ ...pastDue, latest_invoice: { ...pastDue.latest_invoice, default_payment_method: "pm_other" } }], has_more: false });
    expect(await (await POST(post({ invoiceId: INVOICE }))).json()).toMatchObject({ status: "not_retryable" });
    expect(invoicesPay).not.toHaveBeenCalled();
    // The same card on both is fine.
    subscriptionsList.mockResolvedValue({ data: [{ ...pastDue, latest_invoice: { ...pastDue.latest_invoice, default_payment_method: { id: "pm_1" } } }], has_more: false });
    expect(await (await POST(post({ invoiceId: INVOICE }))).json()).toEqual({ status: "paid" });
  });

  it("never charges a bill this account wouldn't be shown", async () => {
    ready();
    expect((await POST(post({ invoiceId: "in_SomeoneElse1" }))).status).toBe(409);
    // A subscription mapped to another user, even on the same customer.
    subscriptionsList.mockResolvedValue({ data: [{ ...pastDue, metadata: { user_id: "22222222-2222-4222-8222-222222222222" } }], has_more: false });
    expect(await (await POST(post({ invoiceId: INVOICE }))).json()).toEqual({ status: "stale" });
    // Already paid or no customer.
    subscriptionsList.mockResolvedValue({ data: [{ ...pastDue, status: "active", latest_invoice: { ...pastDue.latest_invoice, status: "paid", amount_remaining: 0 } }], has_more: false });
    expect((await POST(post({ invoiceId: INVOICE }))).status).toBe(409);
    adminRpc.mockResolvedValue({ data: null, error: null });
    expect((await POST(post({ invoiceId: INVOICE }))).status).toBe(409);
    expect(invoicesPay).not.toHaveBeenCalled();
  });

  it("refuses a retry the same card can't pass, or with no saved card", async () => {
    ready();
    invoicePaymentsList.mockResolvedValue(failure({ code: "expired_card" }));
    const response = await POST(post({ invoiceId: INVOICE }));
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ status: "not_retryable", reason: "expired_card" });
    invoicePaymentsList.mockResolvedValue(failure({ code: "card_declined", decline_code: "insufficient_funds" }));
    subscriptionsList.mockResolvedValue({ data: [{ ...pastDue, default_payment_method: null }], has_more: false });
    expect(await (await POST(post({ invoiceId: INVOICE }))).json()).toMatchObject({ status: "not_retryable" });
    expect(invoicesPay).not.toHaveBeenCalled();
  });

  it("reports a fresh decline with a safe reason", async () => {
    ready();
    invoicesPay.mockRejectedValue(Object.assign(new Error("Your card has insufficient funds."), { type: "StripeCardError", code: "card_declined", decline_code: "insufficient_funds" }));
    invoicesRetrieve.mockResolvedValue({ id: INVOICE, customer: "cus_a", status: "open" });
    const response = await POST(post({ invoiceId: INVOICE }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "declined", reason: "insufficient_funds" });
  });

  it("trusts the invoice over the call: already paid is paid, an unclear answer is pending", async () => {
    ready();
    invoicesPay.mockRejectedValue(Object.assign(new Error("already paid"), { type: "StripeInvalidRequestError", code: "invoice_already_paid" }));
    expect(await (await POST(post({ invoiceId: INVOICE }))).json()).toEqual({ status: "paid" });

    invoicesPay.mockResolvedValue({ id: INVOICE, status: "open" });
    invoicesRetrieve.mockResolvedValue({ id: INVOICE, customer: "cus_a", status: "open" });
    const pending = await POST(post({ invoiceId: INVOICE }));
    expect(pending.status).toBe(202);
    expect(await pending.json()).toEqual({ status: "pending" });

    // A paid invoice on another customer is never "paid" for this account.
    invoicesRetrieve.mockResolvedValue({ id: INVOICE, customer: "cus_other", status: "paid" });
    expect(await (await POST(post({ invoiceId: INVOICE }))).json()).toEqual({ status: "pending" });
  });

  it("settles a timeout or Stripe-side error from the invoice, never as a failure", async () => {
    ready();
    const timeout = Object.assign(new Error("timed out"), { type: "StripeConnectionError" });
    invoicesPay.mockRejectedValue(timeout);
    // It went through after all.
    expect(await (await POST(post({ invoiceId: INVOICE }))).json()).toEqual({ status: "paid" });
    // Not paid yet: pending, so the browser re-checks this bill.
    invoicesRetrieve.mockResolvedValue({ id: INVOICE, customer: "cus_a", status: "open" });
    expect((await POST(post({ invoiceId: INVOICE }))).status).toBe(202);
    invoicesPay.mockRejectedValue(Object.assign(new Error("boom"), { type: "StripeAPIError", statusCode: 500 }));
    expect(await (await POST(post({ invoiceId: INVOICE }))).json()).toEqual({ status: "pending" });
    // The read-back fails too: still pending, not an error that invites another charge.
    invoicesPay.mockRejectedValue(timeout);
    invoicesRetrieve.mockRejectedValue(timeout);
    expect(await (await POST(post({ invoiceId: INVOICE }))).json()).toEqual({ status: "pending" });
  });

  it("turns clear Stripe errors into a 503 without leaking details", async () => {
    ready();
    invoicesPay.mockRejectedValue(Object.assign(new Error("secret detail"), { type: "StripeInvalidRequestError", statusCode: 400 }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await POST(post({ invoiceId: INVOICE }));
    expect(response.status).toBe(503);
    expect(JSON.stringify(await response.json())).not.toContain("secret detail");
    expect(invoicesRetrieve).not.toHaveBeenCalled();
  });

  it("is unavailable while billing is off", async () => {
    getUser.mockResolvedValue({ data: { user: { id: USER } } });
    billingEnabled = false;
    expect((await POST(post({ invoiceId: INVOICE }))).status).toBe(503);
    expect(adminRpc).not.toHaveBeenCalled();
  });
});
