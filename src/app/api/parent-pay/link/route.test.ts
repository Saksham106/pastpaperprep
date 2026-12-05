import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const getUser = vi.fn(); const adminRpc = vi.fn(); const hasPaid = vi.fn(); const send = vi.fn(); const sweep = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({ auth: { getUser } })) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({ rpc: adminRpc })) }));
vi.mock("@/lib/parent-pay-server", () => ({ hasPaidAccess: (...args: unknown[]) => hasPaid(...args), LINK_COLUMNS: "", settleLinkFromStripe: vi.fn(), sweepParentSessions: (...args: unknown[]) => sweep(...args) }));
vi.mock("@/lib/stripe-config", async (original) => ({
  ...await original<typeof import("@/lib/stripe-config")>(),
  isStripeBillingEnabled: () => true,
  getStripeConfig: () => ({ secretKey: "sk_test_x", siteUrl: "https://pastpaperprep.com", allMonthlyPriceId: "price_all_m", allAnnualPriceId: "price_all_a", singleMonthlyPriceId: "price_s_m", singleAnnualPriceId: "price_s_a", customMonthlyPriceId: "price_c_m", customAnnualPriceId: "price_c_a" }),
}));
vi.mock("@/lib/stripe", () => ({ createStripeClient: vi.fn(() => ({ stripe: true })) }));
vi.mock("@/lib/transactional-email", () => ({ transactionalEmailConfig: () => ({ apiKey: "re_x", from: "hello@pastpaperprep.com" }), sendTransactionalEmail: (...args: unknown[]) => send(...args) }));
import { DELETE, POST } from "@/app/api/parent-pay/link/route";

const USER = { id: "11111111-1111-4111-8111-111111111111", email: "kid@example.com" };
const post = (body: unknown) => POST(new Request("https://pastpaperprep.com/api/parent-pay/link", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

describe("POST /api/parent-pay/link", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.PARENT_PAY_LINK_ENABLED = "true";
    getUser.mockResolvedValue({ data: { user: USER } });
    hasPaid.mockResolvedValue(false);
    send.mockResolvedValue({ ok: true });
    adminRpc.mockImplementation(async (name: string) => name === "create_parent_pay_link"
      ? { data: [{ link_id: "link-1", link_expires_at: "2026-12-11T10:00:00Z", pass_expires_at: "2026-12-08T10:00:00Z" }], error: null }
      : { data: true, error: null });
  });

  it("is hidden while switched off, and needs a signed-in student", async () => {
    process.env.PARENT_PAY_LINK_ENABLED = "";
    expect((await post({ productId: "bundle_all", interval: "monthly" })).status).toBe(404);
    process.env.PARENT_PAY_LINK_ENABLED = "true";
    getUser.mockResolvedValue({ data: { user: null } });
    expect((await post({ productId: "bundle_all", interval: "monthly" })).status).toBe(401);
    expect(adminRpc).not.toHaveBeenCalled();
  });

  it("rejects malformed input before touching the database", async () => {
    for (const body of ["not json", "null", "[]", "3", { productId: "lifetime_all_access", interval: "monthly" }, { productId: "bundle_all", interval: "weekly" }, { productId: "bundle_all", interval: "monthly", parentEmail: "nope" }, { productId: "bundle_all", interval: "monthly", parentEmail: "KID@example.com" }, { productId: "bundle_all", interval: "monthly", studentName: "<script>" }]) {
      expect((await post(body)).status).toBe(400);
    }
    expect(adminRpc).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("refuses students who already pay", async () => {
    hasPaid.mockResolvedValue(true);
    const response = await post({ productId: "bundle_all", interval: "monthly" });
    expect(response.status).toBe(409);
    expect(adminRpc).not.toHaveBeenCalled();
  });

  it("creates the link from the server-resolved plan, counts the email, and never stores the full parent address", async () => {
    const response = await post({ productId: "bundle_all", interval: "monthly", parentEmail: "mum@example.com", studentName: "Alex" });
    const body = await response.json();
    expect(body).toMatchObject({ url: expect.stringMatching(/^https:\/\/pastpaperprep\.com\/pay\/[A-Za-z0-9_-]{43}$/), emailed: "sent", parentEmail: "mu•••@example.com", pass: { expiresAt: "2026-12-08T10:00:00Z" } });
    const [, args] = adminRpc.mock.calls.find(([name]) => name === "create_parent_pay_link")!;
    expect(args).toMatchObject({ p_user_id: USER.id, p_product_id: "bundle_all", p_interval: "monthly", p_display_name: "Alex", p_parent_email_masked: "mu•••@example.com", p_daily_pass_cap: 40 });
    expect(JSON.stringify(args)).not.toContain("mum@example.com");
    expect(args.p_token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(body.url).not.toContain(args.p_token_hash);
    expect(adminRpc).toHaveBeenCalledWith("claim_parent_pay_email", { p_user_id: USER.id, p_link_id: "link-1" });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: "mum@example.com", idempotencyKey: "parent-pay-link-1" }), expect.anything());
  });

  it("over the weekly email limit, it still makes the link but sends nothing", async () => {
    adminRpc.mockImplementation(async (name: string) => name === "create_parent_pay_link"
      ? { data: [{ link_id: "link-1", link_expires_at: "2026-12-11T10:00:00Z", pass_expires_at: null }], error: null }
      : { data: false, error: null });
    const body = await (await post({ productId: "bundle_all", interval: "monthly", parentEmail: "mum@example.com" })).json();
    expect(body).toMatchObject({ emailed: "limit", pass: null });
    expect(send).not.toHaveBeenCalled();
  });

  it("expires the Checkout Session of a link it replaces", async () => {
    adminRpc.mockImplementation(async (name: string) => name === "create_parent_pay_link"
      ? { data: [{ link_id: "link-2", link_expires_at: "2026-12-11T10:00:00Z", pass_expires_at: null, replaced_session_id: "cs_test_old" }], error: null }
      : { data: true, error: null });
    sweep.mockResolvedValue(true);
    expect((await post({ productId: "bundle_all", interval: "monthly" })).status).toBe(200);
    expect(sweep).toHaveBeenCalledWith(expect.anything(), expect.anything(), USER.id);
  });
});

describe("DELETE /api/parent-pay/link", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.PARENT_PAY_LINK_ENABLED = "true";
    getUser.mockResolvedValue({ data: { user: USER } });
  });

  it("reports success only once Stripe confirms the checkout is closed, and a retry tries again", async () => {
    adminRpc.mockResolvedValue({ data: [{ cancelled: true, checkout_session_id: "cs_test_open" }], error: null });
    sweep.mockResolvedValueOnce(false);
    const failed = await DELETE();
    expect(failed.status).toBe(503);
    expect(await failed.json()).toMatchObject({ code: "CHECKOUT_STILL_OPEN" });

    // The retry: the link is already cancelled, but the sweep still finds and closes its session.
    adminRpc.mockResolvedValue({ data: [{ cancelled: false, checkout_session_id: null }], error: null });
    sweep.mockResolvedValueOnce(true);
    const retried = await DELETE();
    expect(retried.status).toBe(200);
    expect(sweep).toHaveBeenCalledTimes(2);
    expect(sweep).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), USER.id);
  });
});
