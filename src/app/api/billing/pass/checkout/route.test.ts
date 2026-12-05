import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  user: { id: "user_1", email: "u@example.com" } as { id: string; email: string } | null,
  rpc: vi.fn(), access: vi.fn(), subsList: vi.fn(), sessionsList: vi.fn(), create: vi.fn(), expire: vi.fn(),
  customersSearch: vi.fn(), customersCreate: vi.fn(), billingEnabled: true,
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: m.user } }) } }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: m.rpc }) }));
vi.mock("@/lib/stripe-config", () => ({ getStripeConfig: () => ({ secretKey: "test-fixture", siteUrl: "https://example.test" }), isStripeBillingEnabled: () => m.billingEnabled }));
vi.mock("@/lib/stripe", () => ({ createStripeClient: () => ({
  subscriptions: { list: m.subsList },
  checkout: { sessions: { list: m.sessionsList, create: m.create, expire: m.expire } },
  customers: { search: m.customersSearch, create: m.customersCreate },
}) }));
vi.mock("@/lib/custom-bundle-access", () => ({ fetchAccessEntitlements: m.access }));
vi.mock("@/lib/route-failure-reporting", () => ({ withFailureReporting: (_: string, handler: unknown) => handler }));

import { POST } from "@/app/api/billing/pass/checkout/route";

const request = (body: unknown) => new Request("https://example.test/api/billing/pass/checkout", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });
const call = (body: unknown) => (POST as unknown as (request: Request) => Promise<Response>)(request(body));
const passRow = (productId: string, extra: Record<string, unknown> = {}) => ({ productId, status: "active", startsAt: "2026-12-01T00:00:00Z", expiresAt: "2027-06-30T23:59:59Z", ...extra });

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-04T12:00:00Z"));
  m.user = { id: "user_1", email: "u@example.com" };
  m.billingEnabled = true;
  m.access.mockResolvedValue({ rows: [], error: null });
  m.rpc.mockImplementation(async (name: string) => name === "get_stripe_customer_id" ? { data: "cus_1", error: null }
    : ["reserve_billing_checkout", "confirm_billing_checkout", "release_billing_checkout"].includes(name) ? { data: true, error: null }
      : { data: null, error: new Error(name) });
  m.subsList.mockResolvedValue({ data: [], has_more: false });
  m.sessionsList.mockResolvedValue({ data: [], has_more: false });
  m.create.mockResolvedValue({ id: "cs_test_1", url: "https://checkout.test/1" });
  m.expire.mockResolvedValue({ status: "expired" });
});

describe("POST /api/billing/pass/checkout", () => {
  it.each([
    ["not json"], [null], [[]], ["\"text\""], [{}],
    [{ tier: "banks", session: "may-jun-2027", bankIds: [] }],
    [{ tier: "banks", session: "may-jun-2027", bankIds: ["igcse", "igcse"] }],
    [{ tier: "banks", session: "may-jun-2027", bankIds: ["made-up"] }],
    [{ tier: "banks", session: "may-jun-2030", bankIds: ["igcse"] }],
    [{ tier: "all", session: "may-jun-2027", bankIds: ["igcse"] }],
  ])("rejects %j before any account, database or Stripe call", async (body) => {
    const response = await call(body);
    expect(response.status).toBe(400);
    expect(m.access).not.toHaveBeenCalled();
    expect(m.rpc).not.toHaveBeenCalled();
    expect(m.create).not.toHaveBeenCalled();
  });

  it("asks a signed-out visitor to sign in", async () => {
    m.user = null;
    expect((await call({ tier: "all", session: "may-jun-2027" })).status).toBe(401);
  });

  it("creates a one-time Checkout with the server's price, banks, end date and no fixed payment methods", async () => {
    const response = await call({ tier: "banks", session: "may-jun-2027", bankIds: ["igcse", "ib-hl", "ib-sl"] });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ url: "https://checkout.test/1" });
    const [params, options] = m.create.mock.calls[0];
    expect(params).toMatchObject({
      mode: "payment", customer: "cus_1", client_reference_id: "user_1",
      success_url: "https://example.test/account?checkout=pass-pending&session_id={CHECKOUT_SESSION_ID}",
      cancel_url: "https://example.test/pricing?plan=pass&checkout=cancelled",
      metadata: { user_id: "user_1", purchase_type: "exam_pass", product_id: "exam_pass_banks", pass_session: "may-jun-2027", pass_months: "7", selected_bank_ids: "[\"ib-hl\",\"ib-sl\",\"igcse\"]" },
    });
    expect(params.payment_method_types).toBeUndefined();
    expect(params.line_items).toEqual([{ quantity: 1, price_data: expect.objectContaining({ currency: "usd", unit_amount: 7000, product_data: expect.objectContaining({ name: "Exam pass · 3 banks", description: "7 months at $10 a month: access until 30 June 2027 for May/June 2027 exams. One payment, no renewals.", metadata: { purchase_type: "exam_pass", product_id: "exam_pass_banks", pass_session: "may-jun-2027", pass_months: "7", selected_bank_ids: "[\"ib-hl\",\"ib-sl\",\"igcse\"]" } }) }) }]);
    expect(params.payment_intent_data.metadata).toEqual(params.metadata);
    expect(options.idempotencyKey).toMatch(/^pastpaperprep-pass-/);
    expect(m.rpc).toHaveBeenCalledWith("release_billing_checkout", expect.objectContaining({ p_user_id: "user_1" }));
  });

  it("charges $18 a month for the 7 months left for All Access and for six banks", async () => {
    await call({ tier: "all", session: "may-jun-2027" });
    await call({ tier: "banks", session: "may-jun-2027", bankIds: ["igcse", "igcse-additional", "ib-hl", "ib-sl", "ib-ai-hl", "ib-ai-sl"] });
    for (const [params] of m.create.mock.calls) {
      expect(params.line_items[0].price_data.unit_amount).toBe(12600);
      expect(params.metadata.product_id).toBe("exam_pass_all");
      expect(params.metadata.selected_bank_ids).toBeUndefined();
    }
  });

  it("refuses a second pass while one is current", async () => {
    m.access.mockResolvedValue({ rows: [passRow("exam_pass_banks", { selectedBankIds: ["igcse"] })], error: null });
    const response = await call({ tier: "all", session: "may-jun-2027" });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "EXAM_PASS_ACTIVE" });
    expect(m.rpc).not.toHaveBeenCalled();
  });

  it("lets a student buy again once the old pass has ended", async () => {
    m.access.mockResolvedValue({ rows: [passRow("exam_pass_all", { expiresAt: "2026-11-30T23:59:59Z" })], error: null });
    expect((await call({ tier: "all", session: "may-jun-2027" })).status).toBe(200);
  });

  it("sends anyone with a plan or grant to finish it first", async () => {
    m.access.mockResolvedValue({ rows: [{ productId: "bundle_all", status: "active", startsAt: "2026-12-01T00:00:00Z", expiresAt: null }], error: null });
    expect(await (await call({ tier: "all", session: "may-jun-2027" })).json()).toMatchObject({ code: "EXAM_PASS_HAS_PLAN" });
    m.access.mockResolvedValue({ rows: [], error: null });
    m.subsList.mockResolvedValue({ data: [{ status: "active" }], has_more: false });
    const renewing = await call({ tier: "all", session: "may-jun-2027" });
    expect(renewing.status).toBe(409);
    expect(await renewing.json()).toMatchObject({ code: "EXAM_PASS_HAS_PLAN" });
    m.subsList.mockResolvedValue({ data: [{ status: "past_due" }], has_more: false });
    expect(await (await call({ tier: "all", session: "may-jun-2027" })).json()).toMatchObject({ code: "PAYMENT_ISSUE" });
    expect(m.create).not.toHaveBeenCalled();
  });

  it("waits for an earlier pass payment that is still in flight", async () => {
    m.sessionsList.mockImplementation(async ({ status }: { status: string }) => ({ data: status === "complete" ? [{ id: "cs_old", mode: "payment", metadata: { purchase_type: "exam_pass", pass_session: "may-jun-2027" }, payment_intent: { status: "processing" } }] : [], has_more: false }));
    expect(await (await call({ tier: "all", session: "may-jun-2027" })).json()).toMatchObject({ code: "ONE_TIME_PAYMENT_PENDING" });
    expect(m.create).not.toHaveBeenCalled();
  });

  it("resumes the same open pass and expires any other open Checkout", async () => {
    const same = { id: "cs_same", mode: "payment", customer: "cus_1", client_reference_id: "user_1", cancel_url: "https://example.test/pricing?plan=pass&checkout=cancelled", amount_total: 12600, currency: "usd", url: "https://checkout.test/same", expires_at: Math.floor(Date.now() / 1000) + 3600, metadata: { purchase_type: "exam_pass", user_id: "user_1", product_id: "exam_pass_all", pass_session: "may-jun-2027", pass_months: "7" } };
    const other = { ...same, id: "cs_other", metadata: { ...same.metadata, product_id: "exam_pass_banks", selected_bank_ids: "[\"igcse\"]" }, amount_total: 2800 };
    m.sessionsList.mockImplementation(async ({ status }: { status: string }) => ({ data: status === "open" ? [other, same] : [], has_more: false }));
    const response = await call({ tier: "all", session: "may-jun-2027" });
    expect(await response.json()).toEqual({ url: "https://checkout.test/same" });
    expect(m.expire).toHaveBeenCalledWith("cs_other");
    expect(m.expire).not.toHaveBeenCalledWith("cs_same");
    expect(m.create).not.toHaveBeenCalled();
  });

  it("never opens a second checkout when an open one is paid while the route is looking", async () => {
    // The open session is paid right after the open-session read: only the completed read that follows can see it.
    const paid = { id: "cs_paid", mode: "payment", metadata: { purchase_type: "exam_pass", pass_session: "may-jun-2027" }, payment_intent: { status: "succeeded", latest_charge: { refunded: false } } };
    let openRead = false;
    m.sessionsList.mockImplementation(async ({ status }: { status: string }) => {
      if (status === "open") { openRead = true; return { data: [], has_more: false }; }
      return { data: openRead ? [paid] : [], has_more: false };
    });
    expect(await (await call({ tier: "all", session: "may-jun-2027" })).json()).toMatchObject({ code: "ONE_TIME_PAYMENT_PENDING" });
    expect(m.create).not.toHaveBeenCalled();
  });

  it("stops when another open checkout completes before it can be expired", async () => {
    const other = { id: "cs_other", mode: "payment", customer: "cus_1", metadata: { purchase_type: "exam_pass", product_id: "exam_pass_banks" }, url: "https://checkout.test/other", expires_at: Math.floor(Date.now() / 1000) + 3600 };
    m.sessionsList.mockImplementation(async ({ status }: { status: string }) => ({ data: status === "open" ? [other] : [], has_more: false }));
    m.expire.mockResolvedValue({ status: "complete" });
    expect((await call({ tier: "all", session: "may-jun-2027" })).status).toBe(503);
    expect(m.create).not.toHaveBeenCalled();
  });

  it("sends a buyer whose earlier pass payment was disputed to support", async () => {
    const disputed = { id: "cs_old", mode: "payment", metadata: { purchase_type: "exam_pass", pass_session: "may-jun-2027" }, payment_intent: { status: "succeeded", latest_charge: { refunded: false, disputed: true } } };
    m.sessionsList.mockImplementation(async ({ status }: { status: string }) => ({ data: status === "complete" ? [disputed] : [], has_more: false }));
    expect(await (await call({ tier: "all", session: "may-jun-2027" })).json()).toMatchObject({ code: "BILLING_SUPPORT" });
    expect(m.create).not.toHaveBeenCalled();
  });

  it("keeps the reservation when Stripe's create result is uncertain", async () => {
    m.create.mockRejectedValue(new Error("timeout"));
    expect((await call({ tier: "all", session: "may-jun-2027" })).status).toBe(503);
    expect(m.rpc).not.toHaveBeenCalledWith("release_billing_checkout", expect.anything());
  });

  it("fails closed when account access can't be read", async () => {
    m.access.mockResolvedValue({ rows: [], error: new Error("down") });
    expect((await call({ tier: "all", session: "may-jun-2027" })).status).toBe(503);
    expect(m.create).not.toHaveBeenCalled();
  });
});
