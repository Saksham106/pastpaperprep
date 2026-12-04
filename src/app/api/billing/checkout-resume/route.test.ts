import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const getUser = vi.fn(); const adminRpc = vi.fn(); const sessionsList = vi.fn(); const subscriptionsList = vi.fn(); const fetchAccess = vi.fn();
let billingEnabled = true;
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({ auth: { getUser } })) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({ rpc: adminRpc })) }));
vi.mock("@/lib/custom-bundle-access", () => ({ fetchAccessEntitlements: (...args: unknown[]) => fetchAccess(...args) }));
vi.mock("@/lib/stripe", () => ({ createStripeClient: vi.fn(() => ({ subscriptions: { list: subscriptionsList }, checkout: { sessions: { list: sessionsList } } })) }));
vi.mock("@/lib/stripe-config", () => ({ isStripeBillingEnabled: () => billingEnabled, getStripeConfig: () => ({ secretKey: "sk_test_x" }) }));
import { GET } from "@/app/api/billing/checkout-resume/route";

const USER = "11111111-1111-4111-8111-111111111111";
const now = Math.floor(Date.now() / 1000);
const abandoned = { id: "cs_live_a1b2c3d4e5f6", status: "expired", mode: "subscription", created: now - 3_600, metadata: { user_id: USER, product_id: "bundle_custom", billing_interval: "annual", selected_bank_ids: JSON.stringify(["ib-hl", "ib-physics-hl"]) } };

function signedInWithCustomer() {
  getUser.mockResolvedValue({ data: { user: { id: USER } } });
  adminRpc.mockResolvedValue({ data: "cus_a", error: null });
}

describe("GET /api/billing/checkout-resume", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    billingEnabled = true;
    fetchAccess.mockResolvedValue({ rows: [], error: null });
    subscriptionsList.mockResolvedValue({ data: [], has_more: false });
  });

  it("rejects signed-out reads", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const response = await GET();
    expect(response.status).toBe(401);
    expect(sessionsList).not.toHaveBeenCalled();
  });

  it("returns the abandoned plan with its label, price and a monthly option", async () => {
    signedInWithCustomer();
    sessionsList.mockResolvedValue({ data: [abandoned], has_more: false });
    const response = await GET();
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(sessionsList).toHaveBeenCalledWith({ customer: "cus_a", created: { gte: expect.any(Number) }, limit: 100 });
    const body = await response.json();
    expect(body).toEqual({ resume: expect.objectContaining({ sessionId: "cs_live_a1b2c3d4e5f6", productId: "bundle_custom", interval: "annual", selectedBankIds: ["ib-hl", "ib-physics-hl"], label: "2 banks", price: "$7/mo", billedYearly: true, monthlyPrice: "$10/mo" }) });
    expect(JSON.stringify(body)).not.toContain("cus_a");
  });

  it("skips Stripe for anyone who already has a plan", async () => {
    signedInWithCustomer();
    fetchAccess.mockResolvedValue({ rows: [{ productId: "bundle_all", status: "active", startsAt: "2026-01-01T00:00:00Z", expiresAt: null }], error: null });
    expect(await (await GET()).json()).toEqual({ resume: null });
    expect(adminRpc).not.toHaveBeenCalled();
    expect(sessionsList).not.toHaveBeenCalled();
  });

  it("skips Stripe for accounts that never started a checkout, or while billing is off", async () => {
    getUser.mockResolvedValue({ data: { user: { id: USER } } });
    adminRpc.mockResolvedValue({ data: null, error: null });
    expect(await (await GET()).json()).toEqual({ resume: null });
    billingEnabled = false;
    expect(await (await GET()).json()).toEqual({ resume: null });
    expect(sessionsList).not.toHaveBeenCalled();
  });

  it("offers nothing while a bill is unpaid, since checkout would refuse", async () => {
    signedInWithCustomer();
    sessionsList.mockResolvedValue({ data: [abandoned], has_more: false });
    subscriptionsList.mockResolvedValue({ data: [{ id: "sub_a", status: "past_due", customer: "cus_a", metadata: { user_id: USER } }], has_more: false });
    expect(await (await GET()).json()).toEqual({ resume: null });
  });

  it("answers 503 without details when Stripe fails", async () => {
    signedInWithCustomer();
    sessionsList.mockRejectedValue(new Error("boom cus_a"));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(JSON.stringify(await response.json())).not.toContain("cus_a");
  });
});
