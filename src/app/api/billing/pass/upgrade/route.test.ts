import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  user: { id: "user_1", email: "u@example.com" } as { id: string; email: string } | null,
  rpc: vi.fn(), access: vi.fn(), sessionsList: vi.fn(), create: vi.fn(), expire: vi.fn(), billingEnabled: true,
  ledger: [] as string[], ledgerQuery: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: m.user } }) } }) }));
// exam_pass_upgrades read: from().select().eq().in() resolves to the recorded payments.
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: m.rpc, from: (table: string) => ({ select: () => ({ eq: (_c: string, user: string) => ({ in: async (_k: string, ids: string[]) => {
  m.ledgerQuery(table, user, ids);
  return { data: m.ledger.filter((id) => ids.includes(id)).map((payment_intent_id) => ({ payment_intent_id })), error: null };
} }) }) }) }) }));
vi.mock("@/lib/stripe-config", () => ({ getStripeConfig: () => ({ secretKey: "test-fixture", siteUrl: "https://example.test" }), isStripeBillingEnabled: () => m.billingEnabled }));
vi.mock("@/lib/stripe", () => ({ createStripeClient: () => ({ checkout: { sessions: { list: m.sessionsList, create: m.create, expire: m.expire } } }) }));
vi.mock("@/lib/custom-bundle-access", () => ({ fetchAccessEntitlements: m.access }));
vi.mock("@/lib/route-failure-reporting", () => ({ withFailureReporting: (_: string, handler: unknown) => handler }));

import { POST } from "@/app/api/billing/pass/upgrade/route";

const call = (body: unknown) => (POST as unknown as (request: Request) => Promise<Response>)(
  new Request("https://example.test/api/billing/pass/upgrade", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));
const pass = (extra: Record<string, unknown> = {}) => ({ productId: "exam_pass_banks", selectedBankIds: ["igcse", "ib-hl"], status: "active", startsAt: "2026-12-01T00:00:00Z", expiresAt: "2027-06-30T23:59:59Z", source: "stripe", ...extra });

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-04T12:00:00Z"));
  m.user = { id: "user_1", email: "u@example.com" };
  m.billingEnabled = true;
  m.access.mockResolvedValue({ rows: [pass()], error: null });
  m.ledger = [];
  m.rpc.mockImplementation(async (name: string) => name === "get_stripe_customer_id" ? { data: "cus_1", error: null }
    : name === "current_exam_pass_payment" ? { data: "pi_pass", error: null }
    : ["reserve_billing_checkout", "release_billing_checkout"].includes(name) ? { data: true, error: null } : { data: null, error: new Error(name) });
  m.sessionsList.mockResolvedValue({ data: [], has_more: false });
  m.create.mockResolvedValue({ id: "cs_u", url: "https://checkout.test/u" });
  m.expire.mockResolvedValue({ status: "expired" });
});

describe("POST /api/billing/pass/upgrade", () => {
  it("charges the difference for the months left, keeping the pass's end date", async () => {
    const response = await call({ tier: "banks", addBankIds: ["ib-sl"] });
    expect(await response.json()).toEqual({ url: "https://checkout.test/u" });
    const [params, options] = m.create.mock.calls[0];
    expect(params).toMatchObject({
      mode: "payment", customer: "cus_1", client_reference_id: "user_1",
      success_url: "https://example.test/account?checkout=pass-pending&session_id={CHECKOUT_SESSION_ID}",
      cancel_url: "https://example.test/pricing?checkout=cancelled#add-to-pass",
      metadata: { purchase_type: "exam_pass_upgrade", product_id: "exam_pass_banks", selected_bank_ids: "[\"ib-hl\",\"ib-sl\",\"igcse\"]", from_bank_ids: "[\"ib-hl\",\"igcse\"]", base_payment_intent_id: "pi_pass", pass_months: "7" },
    });
    expect(params.line_items[0].price_data.unit_amount).toBe(2100);
    expect(params.payment_intent_data.metadata).toEqual(params.metadata);
    expect(options.idempotencyKey).toMatch(/^pastpaperprep-pass-upgrade-/);
    expect(m.rpc).toHaveBeenCalledWith("release_billing_checkout", expect.objectContaining({ p_user_id: "user_1" }));
  });

  it("prices All Access as $154 less the $63 pass", async () => {
    await call({ tier: "all" });
    expect(m.create.mock.calls[0][0].line_items[0].price_data.unit_amount).toBe(9100);
    expect(m.create.mock.calls[0][0].metadata.product_id).toBe("exam_pass_all");
  });

  it("needs a current bank-by-bank pass and new banks", async () => {
    expect((await call({ tier: "banks", addBankIds: ["igcse"] })).status).toBe(400);
    m.access.mockResolvedValue({ rows: [], error: null });
    expect(await (await call({ tier: "all" })).json()).toMatchObject({ code: "NO_EXAM_PASS" });
    m.access.mockResolvedValue({ rows: [pass({ productId: "exam_pass_all", selectedBankIds: null })], error: null });
    expect((await call({ tier: "all" })).status).toBe(400);
    // The pass row is there but the database finds no current Stripe pass payment behind it.
    m.access.mockResolvedValue({ rows: [pass()], error: null });
    m.rpc.mockImplementation(async (name: string) => name === "current_exam_pass_payment" ? { data: null, error: null } : { data: name === "get_stripe_customer_id" ? "cus_1" : true, error: null });
    expect(await (await call({ tier: "all" })).json()).toMatchObject({ code: "NO_EXAM_PASS" });
    m.user = null;
    expect((await call({ tier: "all" })).status).toBe(401);
    expect(m.create).not.toHaveBeenCalled();
  });

  it("is not blocked by the paid pass itself, but waits for a payment still in flight", async () => {
    const paid = { id: "cs_pass", mode: "payment", metadata: { purchase_type: "exam_pass" }, payment_intent: { status: "succeeded", latest_charge: { refunded: false, disputed: false } } };
    m.sessionsList.mockImplementation(async ({ status }: { status: string }) => ({ data: status === "complete" ? [paid] : [], has_more: false }));
    expect((await call({ tier: "all" })).status).toBe(200);
    const paidUpgrade = { ...paid, id: "cs_up1", metadata: { purchase_type: "exam_pass_upgrade" }, payment_intent: { id: "pi_up1", status: "succeeded", latest_charge: { refunded: false, disputed: false } } };
    m.sessionsList.mockImplementation(async ({ status }: { status: string }) => ({ data: status === "complete" ? [paid, paidUpgrade] : [], has_more: false }));
    // Paid, but the webhook hasn't recorded it on the pass yet: a quote now would be priced on the old pass.
    m.create.mockClear();
    expect(await (await call({ tier: "all" })).json()).toMatchObject({ code: "ONE_TIME_PAYMENT_PENDING" });
    expect(m.ledgerQuery).toHaveBeenCalledWith("exam_pass_upgrades", "user_1", ["pi_up1"]);
    expect(m.create).not.toHaveBeenCalled();
    m.ledger = ["pi_up1"];
    expect((await call({ tier: "all" })).status).toBe(200);
    // A refunded upgrade needs no record.
    m.ledger = [];
    m.sessionsList.mockImplementation(async ({ status }: { status: string }) => ({ data: status === "complete" ? [{ ...paidUpgrade, payment_intent: { id: "pi_up1", status: "succeeded", latest_charge: { refunded: true } } }] : [], has_more: false }));
    expect((await call({ tier: "all" })).status).toBe(200);
    const processing = { ...paid, id: "cs_up", metadata: { purchase_type: "exam_pass_upgrade" }, payment_intent: { status: "processing" } };
    m.sessionsList.mockImplementation(async ({ status }: { status: string }) => ({ data: status === "complete" ? [paid, processing] : [], has_more: false }));
    expect(await (await call({ tier: "all" })).json()).toMatchObject({ code: "ONE_TIME_PAYMENT_PENDING" });
    const disputed = { ...paid, payment_intent: { status: "succeeded", latest_charge: { refunded: false, disputed: true } } };
    m.sessionsList.mockImplementation(async ({ status }: { status: string }) => ({ data: status === "complete" ? [disputed] : [], has_more: false }));
    expect(await (await call({ tier: "all" })).json()).toMatchObject({ code: "BILLING_SUPPORT" });
  });

  it("resumes the same open upgrade and expires anything else", async () => {
    await call({ tier: "all" });
    const params = m.create.mock.calls[0][0];
    const same = { id: "cs_same", mode: "payment", customer: "cus_1", client_reference_id: "user_1", cancel_url: params.cancel_url, amount_total: 9100, currency: "usd", url: "https://checkout.test/same", expires_at: Math.floor(Date.now() / 1000) + 3600, metadata: { ...params.metadata } };
    const other = { ...same, id: "cs_other", metadata: { ...same.metadata, product_id: "exam_pass_banks" } };
    m.create.mockClear();
    m.sessionsList.mockImplementation(async ({ status }: { status: string }) => ({ data: status === "open" ? [other, same] : [], has_more: false }));
    expect(await (await call({ tier: "all" })).json()).toEqual({ url: "https://checkout.test/same" });
    expect(m.expire).toHaveBeenCalledWith("cs_other");
    expect(m.create).not.toHaveBeenCalled();
  });

  it("keeps the reservation when Stripe's create result is uncertain", async () => {
    m.create.mockRejectedValue(new Error("timeout"));
    expect((await call({ tier: "all" })).status).toBe(503);
    expect(m.rpc).not.toHaveBeenCalledWith("release_billing_checkout", expect.anything());
  });
});
