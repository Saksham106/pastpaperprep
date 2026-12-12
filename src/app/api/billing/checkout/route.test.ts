import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { getCheckoutReferral } = vi.hoisted(() => ({ getCheckoutReferral: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/referral-account", () => ({ getCheckoutReferral }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: () => ({ value: "tampered.cookie" }) })) }));

const getUser = vi.fn();
const userFrom = vi.fn();
const userRpc = vi.fn().mockResolvedValue({ data: [], error: null });
const customersSearch = vi.fn();
const customersCreate = vi.fn();
const sessionsCreate = vi.fn();
const sessionsList = vi.fn();
const sessionsExpire = vi.fn();
const subscriptionsList = vi.fn();
const couponsRetrieve = vi.fn();
const adminRpc = vi.fn();
let billingEnabled = true;

/** `ambassador_friend_discount_eligible` answer (the friend-discount tests flip it). */
let friendEligible = false;

function mockAdminRpc(
  customerId: string | null = null,
  reservationGranted = true,
  claimedCustomerId?: string,
  confirmationGranted = true,
) {
  adminRpc.mockImplementation(async (functionName: string, args?: Record<string, unknown>) => {
    if (functionName === "get_checkout_price_catalog") {
      const priceId = args?.p_price_id;
      if (priceId === "price_single_monthly") return { data: [
        { price_id: priceId, product_id: "bank_ib_sl", billing_interval: "monthly", grandfathered: false, active: true },
        { price_id: priceId, product_id: "bank_ib_hl", billing_interval: "monthly", grandfathered: false, active: true },
      ], error: null };
      const rows: Record<string, unknown> = {
        price_custom_monthly: { price_id: priceId, product_id: "bundle_custom", billing_interval: "monthly", grandfathered: true, active: false },
      };
      return { data: rows[String(priceId)] ? [rows[String(priceId)]] : [], error: null };
    }
    if (functionName === "reserve_billing_checkout") return { data: reservationGranted, error: null };
    if (functionName === "confirm_billing_checkout" || functionName === "confirm_addon_billing_checkout" || functionName === "confirm_paid_bundle_billing_checkout") return { data: confirmationGranted, error: null };
    if (functionName === "release_billing_checkout") return { data: true, error: null };
    if (functionName === "claim_stripe_customer") {
      return { data: claimedCustomerId ?? args?.p_customer_id, error: null };
    }
    if (functionName === "get_stripe_customer_id") return { data: customerId, error: null };
    if (functionName === "ambassador_friend_discount_eligible") return { data: friendEligible, error: null };
    return { data: null, error: new Error("Unexpected billing RPC") };
  });
}

function entitlementQuery(data: unknown[] = [], error: unknown = null) {
  return {
    select: vi.fn(() => ({
      eq: vi.fn(async () => ({ data, error })),
    })),
  };
}

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({ auth: { getUser }, from: userFrom, rpc: userRpc })),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({ rpc: adminRpc })),
}));
vi.mock("@/lib/stripe", () => ({
  createStripeClient: vi.fn(() => ({
    customers: { create: customersCreate, search: customersSearch },
    checkout: { sessions: { create: sessionsCreate, expire: sessionsExpire, list: sessionsList } },
    subscriptions: { list: subscriptionsList },
    coupons: { retrieve: couponsRetrieve },
  })),
}));
vi.mock("@/lib/stripe-config", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/stripe-config")>();
  return {
    ...original,
    isStripeBillingEnabled: () => billingEnabled,
    getStripeConfig: () => ({
      secretKey: "sk_test_example",
      webhookSecret: "whsec_example",
      monthlyPriceId: "price_monthly",
      annualPriceId: "price_annual",
      customMonthlyPriceId: "price_custom_monthly",
      customAnnualPriceId: "price_custom_annual",
      singleMonthlyPriceId: "price_single_monthly",
      singleAnnualPriceId: "price_single_annual",
      pairMonthlyPriceId: "price_pair_monthly",
      pairAnnualPriceId: "price_pair_annual",
      allMonthlyPriceId: "price_all_monthly",
      allAnnualPriceId: "price_all_annual",
      siteUrl: "https://pastpaperprep.com",
    }),
  };
});

import { POST } from "@/app/api/billing/checkout/route";

describe("POST /api/billing/checkout", () => {
  afterEach(() => vi.unstubAllEnvs());

  beforeEach(() => {
    vi.clearAllMocks();
    billingEnabled = true;
    userFrom.mockReturnValue(entitlementQuery());
    userRpc.mockResolvedValue({ data: [], error: null });
    mockAdminRpc();
    getCheckoutReferral.mockResolvedValue(null);
    sessionsList.mockResolvedValue({ data: [] });
    sessionsExpire.mockResolvedValue({ status: "expired" });
    subscriptionsList.mockResolvedValue({ data: [] });
  });

  it("rejects unauthenticated requests", async () => {
    getUser.mockResolvedValue({ data: { user: null } });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly" }),
    }));

    expect(response.status).toBe(401);
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("rejects direct checkout calls while billing is disabled", async () => {
    billingEnabled = false;
    getUser.mockResolvedValue({ data: { user: { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" } } });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly" }),
    }));

    expect(response.status).toBe(503);
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("rejects JSON null and unknown plan values", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" } } });

    const nullResponse = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", { method: "POST", body: "null" }));
    const unknownResponse = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "price_attacker" }),
    }));

    expect(nullResponse.status).toBe(400);
    expect(unknownResponse.status).toBe(400);
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("allows a paid member to add a different single bank under the same Stripe customer", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    userFrom.mockReturnValue(entitlementQuery([{ product_id: "bank_ib_sl", status: "active", starts_at: "2026-01-01T00:00:00.000Z", expires_at: "2099-01-01T00:00:00.000Z" }]));
    mockAdminRpc("cus_existing");
    subscriptionsList.mockResolvedValue({ data: [{ status: "active", metadata: { product_id: "bank_ib_sl" }, items: { data: [{ price: { id: "price_single_monthly", recurring: { interval: "month" } }, quantity: 1 }] } }] });
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/add-on" });
    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", { method: "POST", body: JSON.stringify({ interval: "monthly", productId: "bank_ib_hl" }) }));
    expect(response.status).toBe(200);
    expect(sessionsCreate).toHaveBeenCalledWith(expect.objectContaining({ customer: "cus_existing", line_items: [{ price: "price_single_monthly", quantity: 1 }], subscription_data: { metadata: { user_id: user.id, product_id: "bank_ib_hl" } } }), expect.any(Object));
    expect(adminRpc).toHaveBeenCalledWith("confirm_addon_billing_checkout", expect.objectContaining({ p_user_id: user.id, p_product_id: "bank_ib_hl" }));
  });

  it("routes paid members away from a new independent Checkout subscription when the editor is enabled", async () => {
    vi.stubEnv("STRIPE_PLAN_EDITOR_ENABLED", "true");
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    userFrom.mockReturnValue(entitlementQuery([{ product_id: "bank_ib_sl", status: "active", starts_at: "2026-01-01T00:00:00.000Z", expires_at: "2099-01-01T00:00:00.000Z" }]));
    mockAdminRpc("cus_existing");
    subscriptionsList.mockResolvedValue({ data: [{ status: "active", schedule: null, pending_update: null, cancel_at_period_end: false, cancel_at: null,
      metadata: { user_id: user.id, product_id: "bank_ib_sl", billing_interval: "monthly", price_id: "price_single_monthly" },
      items: { data: [{ id: "si_existing", price: { id: "price_single_monthly", recurring: { interval: "month" } }, quantity: 1 }] } }], has_more: false });
    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", { method: "POST", body: JSON.stringify({ interval: "monthly", productId: "bank_ib_hl" }) }));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "MANAGE_EXISTING_PLAN", manageUrl: "/account/subscription" });
    expect(sessionsCreate).not.toHaveBeenCalled();
    expect(adminRpc).toHaveBeenCalledWith("reserve_billing_checkout", expect.anything());
  });
  it("never opens a second subscription while the current plan is paused", async () => {
    vi.stubEnv("STRIPE_PLAN_EDITOR_ENABLED", "true");
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    userFrom.mockReturnValue(entitlementQuery([]));
    mockAdminRpc("cus_existing");
    subscriptionsList.mockResolvedValue({ data: [{ status: "active", schedule: null, pending_update: null, pause_collection: { behavior: "void" }, cancel_at_period_end: false, cancel_at: null,
      metadata: { user_id: user.id, product_id: "bank_ib_sl", billing_interval: "monthly", price_id: "price_single_monthly" },
      items: { data: [{ id: "si_existing", price: { id: "price_single_monthly", recurring: { interval: "month" } }, quantity: 1 }] } }], has_more: false });
    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", { method: "POST", body: JSON.stringify({ interval: "monthly", productId: "bank_ib_hl" }) }));
    expect(response.status).toBe(409);
    expect(sessionsCreate).not.toHaveBeenCalled();
  });
  it("preserves separately billed legacy add-ons when the single-plan editor is enabled", async () => {
    vi.stubEnv("STRIPE_PLAN_EDITOR_ENABLED", "true");
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    userFrom.mockReturnValue(entitlementQuery([{ product_id: "bank_ib_sl", status: "active", starts_at: "2026-01-01T00:00:00.000Z", expires_at: "2099-01-01T00:00:00.000Z" }]));
    mockAdminRpc("cus_existing");
    const item = { price: { id: "price_single_monthly", recurring: { interval: "month" } }, quantity: 1 };
    subscriptionsList.mockResolvedValue({ data: [
      { status: "active", metadata: { product_id: "bank_ib_sl" }, items: { data: [item] } },
      { status: "active", metadata: { product_id: "bank_ib_hl" }, items: { data: [item] } },
    ], has_more: false });
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/add-on" });
    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", { method: "POST", body: JSON.stringify({ interval: "monthly", productId: "bank_igcse" }) }));
    expect(response.status).toBe(200);
    expect(sessionsCreate).toHaveBeenCalledOnce();
  });
  it("allows a complimentary-only account to buy a different bank without pretending its grant is a paid subscription", async () => {
    vi.stubEnv("STRIPE_PLAN_EDITOR_ENABLED", "true");
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    userFrom.mockReturnValue(entitlementQuery([{ product_id: "bank_ib_sl", status: "active", starts_at: "2026-01-01T00:00:00.000Z", expires_at: "2099-01-01T00:00:00.000Z" }]));
    mockAdminRpc("cus_existing");
    subscriptionsList.mockResolvedValue({ data: [], has_more: false });
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/new" });
    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", { method: "POST", body: JSON.stringify({ interval: "monthly", productId: "bank_ib_hl" }) }));
    expect(response.status).toBe(200);
    expect(sessionsCreate).toHaveBeenCalledOnce();
  });
  it("blocks an add-on when Stripe already has that bank even before webhook sync", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    userFrom.mockReturnValue(entitlementQuery([{ product_id: "bank_ib_sl", status: "active", starts_at: "2026-01-01T00:00:00.000Z", expires_at: "2099-01-01T00:00:00.000Z" }]));
    mockAdminRpc("cus_existing");
    subscriptionsList.mockResolvedValue({ data: [{ status: "active", metadata: { product_id: "bank_ib_hl" } }] });
    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", { method: "POST", body: JSON.stringify({ interval: "monthly", productId: "bank_ib_hl" }) }));
    expect(response.status).toBe(409);
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("blocks an add-on covered by a different active bundle at Stripe", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    userFrom.mockReturnValue(entitlementQuery([{ product_id: "bank_ib_sl", status: "active", starts_at: "2026-01-01T00:00:00.000Z", expires_at: "2099-01-01T00:00:00.000Z" }]));
    mockAdminRpc("cus_existing");
    subscriptionsList.mockResolvedValue({ data: [{ status: "active", metadata: { product_id: "bundle_ib_ai" } }] });
    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", { method: "POST", body: JSON.stringify({ interval: "monthly", productId: "bank_ib_ai_hl" }) }));
    expect(response.status).toBe(409);
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("rejects buying a bank already covered by an active subscription", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    userFrom.mockReturnValue(entitlementQuery([{ product_id: "bank_ib_sl", status: "active", starts_at: "2026-01-01T00:00:00.000Z", expires_at: "2099-01-01T00:00:00.000Z" }]));
    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", { method: "POST", body: JSON.stringify({ interval: "monthly", productId: "bank_ib_sl" }) }));
    expect(response.status).toBe(409);
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("requires consent before a paid member can add All Access alongside an existing bank", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    userFrom.mockReturnValue(entitlementQuery([{
      product_id: "bank_ib_sl",
      status: "active",
      starts_at: "2026-01-01T00:00:00.000Z",
      expires_at: "2099-01-01T00:00:00.000Z",
    }]));

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "annual", productId: "bundle_all" }),
    }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "Acknowledge that this is a separate subscription and existing plans will continue unchanged" });
    expect(customersSearch).not.toHaveBeenCalled();
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("creates checkout using the mapped authenticated customer", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc("cus_existing");
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/session" });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "annual", productId: "bundle_ib_aa" }),
      headers: { "content-type": "application/json" },
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ url: "https://checkout.stripe.com/session" });
    expect(userFrom).toHaveBeenCalledWith("entitlements");
    expect(adminRpc).toHaveBeenCalledWith("get_stripe_customer_id", { p_user_id: user.id });
    expect(customersSearch).not.toHaveBeenCalled();
    const reservationCall = adminRpc.mock.calls.find(([functionName]) => functionName === "reserve_billing_checkout");
    const intentId = reservationCall?.[1]?.p_intent_id;
    expect(intentId).toMatch(/^[0-9a-f-]{36}$/);
    expect(sessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: "cus_existing",
        mode: "subscription",
        line_items: [{ price: "price_pair_annual", quantity: 1 }],
        client_reference_id: user.id,
        allow_promotion_codes: true,
        subscription_data: { metadata: { user_id: user.id, product_id: "bundle_ib_aa" } },
      }),
      { idempotencyKey: `pastpaperprep-checkout-${intentId}`, timeout: 30_000 },
    );
    expect(adminRpc).toHaveBeenCalledWith("confirm_billing_checkout", {
      p_user_id: user.id,
      p_intent_id: intentId,
    });
    const releaseCall = adminRpc.mock.calls.findIndex(([functionName]) => functionName === "release_billing_checkout");
    expect(adminRpc.mock.calls[releaseCall]?.[1]).toEqual({ p_user_id: user.id, p_intent_id: intentId });
    expect(adminRpc.mock.invocationCallOrder[releaseCall]).toBeGreaterThan(sessionsCreate.mock.invocationCallOrder[0]);
  });

  it("lets a buyer who backed out of One Bank checkout start Build your plan straight away", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    let heldIntent: unknown = null;
    adminRpc.mockImplementation(async (functionName: string, args?: Record<string, unknown>) => {
      if (functionName === "reserve_billing_checkout") {
        if (heldIntent) return { data: false, error: null };
        heldIntent = args?.p_intent_id;
        return { data: true, error: null };
      }
      if (functionName === "release_billing_checkout") {
        const released = heldIntent === args?.p_intent_id;
        if (released) heldIntent = null;
        return { data: released, error: null };
      }
      if (functionName === "confirm_billing_checkout") return { data: true, error: null };
      if (functionName === "get_stripe_customer_id") return { data: "cus_existing", error: null };
      return { data: null, error: new Error("Unexpected billing RPC") };
    });
    sessionsCreate
      .mockResolvedValueOnce({ id: "cs_one_bank", url: "https://checkout.stripe.com/c/pay/cs_one_bank" })
      .mockResolvedValueOnce({ id: "cs_bundle", url: "https://checkout.stripe.com/c/pay/cs_bundle" });

    const first = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bank_ib_sl" }),
    }));
    expect(first.status).toBe(200);

    // The buyer pressed Back on Stripe Checkout, so that session is still open.
    sessionsList.mockResolvedValue({ data: [{
      id: "cs_one_bank",
      status: "open",
      expires_at: 4_102_444_800,
      url: "https://checkout.stripe.com/c/pay/cs_one_bank",
      metadata: { user_id: user.id, product_id: "bank_ib_sl", billing_interval: "monthly", price_id: "price_single_monthly" },
    }] });
    const second = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bundle_custom", selectedBankIds: ["ib-sl", "igcse"] }),
    }));

    expect(second.status).toBe(200);
    await expect(second.json()).resolves.toEqual({ url: "https://checkout.stripe.com/c/pay/cs_bundle" });
    expect(sessionsExpire).toHaveBeenCalledWith("cs_one_bank");
    expect(sessionsExpire.mock.invocationCallOrder[0]).toBeLessThan(sessionsCreate.mock.invocationCallOrder[1]);
    expect(heldIntent).toBeNull();
  });

  it("uses account-bound referral instead of a browser cookie for checkout and subscription metadata", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    getCheckoutReferral.mockResolvedValue("pietro");
    mockAdminRpc("cus_existing");
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/session" });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST", body: JSON.stringify({ interval: "monthly", productId: "bundle_ib_aa" }),
    }));
    expect(response.status).toBe(200);
    expect(getCheckoutReferral).toHaveBeenCalledWith(user.id);
    expect(sessionsCreate).toHaveBeenCalledWith(expect.objectContaining({
      metadata: expect.objectContaining({ referral_code: "pietro" }),
      subscription_data: { metadata: expect.objectContaining({ referral_code: "pietro" }) },
    }), expect.any(Object));
  });

  it("rejects a one-bank Build Your Plan checkout before any billing side effect", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "annual", productId: "bundle_custom", selectedBankIds: ["igcse"] }),
    }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "Select at least two banks" });
    expect(userFrom).not.toHaveBeenCalled();
    expect(adminRpc).not.toHaveBeenCalled();
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("creates a custom annual bundle with exact selected-bank metadata and graduated quantity", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc("cus_existing");
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/session" });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "annual", productId: "bundle_custom", selectedBankIds: ["ib-sl", "igcse"] }),
    }));

    expect(response.status).toBe(200);
    expect(sessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        line_items: [{ price: "price_custom_annual", quantity: 2 }],
        subscription_data: { metadata: {
          user_id: user.id,
          product_id: "bundle_custom",
          selected_bank_ids: JSON.stringify(["ib-sl", "igcse"]),
          billing_interval: "annual",
          price_id: "price_custom_annual",
        } },
        metadata: expect.objectContaining({
          user_id: user.id,
          product_id: "bundle_custom",
          selected_bank_ids: JSON.stringify(["ib-sl", "igcse"]),
          billing_interval: "annual",
          price_id: "price_custom_annual",
        }),
        integration_identifier: expect.stringMatching(/^pastpaperprep-custom-bundle-[A-Za-z]{8}$/),
      }),
      expect.any(Object),
    );
  });

  it("permits a second disjoint custom bundle but rejects overlap with Stripe before webhook sync", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    userFrom.mockReturnValue(entitlementQuery([{ product_id: "bundle_custom", selected_bank_ids: ["ib-sl", "igcse"], status: "active", starts_at: "2026-01-01T00:00:00.000Z", expires_at: "2099-01-01T00:00:00.000Z" }]));
    mockAdminRpc("cus_existing");
    subscriptionsList.mockResolvedValue({ data: [{ status: "active", metadata: { product_id: "bundle_custom", selected_bank_ids: JSON.stringify(["ib-sl", "igcse"]) }, items: { data: [{ price: { id: "price_custom_monthly", recurring: { interval: "month" } }, quantity: 2 }] } }] });
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/session" });
    const request = (selectedBankIds: string[]) => POST(new Request("https://pastpaperprep.com/api/billing/checkout", { method: "POST", body: JSON.stringify({ interval: "monthly", productId: "bundle_custom", selectedBankIds, acknowledgeSeparateSubscription: true }) }));
    expect((await request(["ib-hl", "ib-ai-hl"])).status).toBe(200);
    expect(sessionsCreate).toHaveBeenCalledTimes(1);
    // Simulate an active bundle that has reached Stripe but not our entitlement table.
    subscriptionsList.mockResolvedValue({ data: [{ status: "active", metadata: { product_id: "bundle_custom", selected_bank_ids: JSON.stringify(["ib-hl", "ib-ai-hl"]) } }] });
    expect((await request(["ib-hl", "ib-chemistry-hl"])).status).toBe(409);
    expect(sessionsCreate).toHaveBeenCalledTimes(1);
  });

  it("allows a paid user to buy an uncovered custom bundle and confirms acknowledged intent", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    userFrom.mockReturnValue(entitlementQuery([{ product_id: "bank_ib_sl", status: "active", starts_at: "2026-01-01T00:00:00.000Z", expires_at: "2099-01-01T00:00:00.000Z" }]));
    mockAdminRpc("cus_existing");
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/session" });
    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", { method: "POST", body: JSON.stringify({ interval: "monthly", productId: "bundle_custom", selectedBankIds: ["ib-hl", "ib-ai-hl"], acknowledgeSeparateSubscription: true }) }));
    expect(response.status).toBe(200);
    const intentId = adminRpc.mock.calls.find(([name]) => name === "reserve_billing_checkout")?.[1]?.p_intent_id;
    expect(adminRpc).toHaveBeenCalledWith("confirm_paid_bundle_billing_checkout", { p_user_id: user.id, p_intent_id: intentId, p_product_id: "bundle_custom", p_selected_bank_ids: ["ib-hl", "ib-ai-hl"], p_acknowledged: true });
    expect(sessionsCreate).toHaveBeenCalledWith(expect.objectContaining({ line_items: [{ price: "price_custom_monthly", quantity: 2 }], metadata: expect.objectContaining({ billing_intent_id: intentId, acknowledge_separate_subscription: "true" }), subscription_data: { metadata: expect.objectContaining({ billing_intent_id: intentId, acknowledge_separate_subscription: "true" }) } }), expect.any(Object));
  });

  it("requires explicit acknowledgement for paid All Access and reserves its separate subscription", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    userFrom.mockReturnValue(entitlementQuery([{ product_id: "bank_ib_sl", status: "active", starts_at: "2026-01-01T00:00:00.000Z", expires_at: "2099-01-01T00:00:00.000Z" }]));
    mockAdminRpc("cus_existing");
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/session" });
    const denied = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", { method: "POST", body: JSON.stringify({ interval: "monthly", productId: "bundle_all" }) }));
    expect(denied.status).toBe(400);
    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", { method: "POST", body: JSON.stringify({ interval: "monthly", productId: "bundle_all", acknowledgeSeparateSubscription: true }) }));
    expect(response.status).toBe(200);
    const intentId = adminRpc.mock.calls.find(([name]) => name === "reserve_billing_checkout")?.[1]?.p_intent_id;
    expect(adminRpc).toHaveBeenCalledWith("confirm_paid_bundle_billing_checkout", { p_user_id: user.id, p_intent_id: intentId, p_product_id: "bundle_all", p_selected_bank_ids: [], p_acknowledged: true });
    expect(sessionsCreate).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ billing_intent_id: intentId, acknowledge_separate_subscription: "true" }), subscription_data: { metadata: expect.objectContaining({ billing_intent_id: intentId, acknowledge_separate_subscription: "true" }) } }), expect.any(Object));
  });

  it("creates an enabled Economics custom bundle through the existing custom price", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PASTPAPERPREP_ENABLE_IB_ECONOMICS_PRODUCTION", "true");
    vi.stubEnv("PASTPAPERPREP_IB_ECONOMICS_ASSETS_VERIFIED", "true");
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc("cus_existing");
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/session" });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bundle_custom", selectedBankIds: ["ib-economics-hl", "ib-hl"] }),
    }));

    expect(response.status).toBe(200);
    expect(sessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        line_items: [{ price: "price_custom_monthly", quantity: 2 }],
        metadata: expect.objectContaining({
          product_id: "bundle_custom",
          selected_bank_ids: JSON.stringify(["ib-economics-hl", "ib-hl"]),
        }),
      }),
      expect.any(Object),
    );
  });

  it("rejects Economics custom checkout while either release gate is off", async () => {
    vi.stubEnv("PASTPAPERPREP_ENABLE_IB_ECONOMICS_PRODUCTION", "true");
    vi.stubEnv("PASTPAPERPREP_IB_ECONOMICS_ASSETS_VERIFIED", "false");
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bundle_custom", selectedBankIds: ["ib-economics-hl"] }),
    }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "Bank is not available for checkout" });
    expect(sessionsCreate).not.toHaveBeenCalled();
    expect(adminRpc).not.toHaveBeenCalled();
  });

  it("preserves existing Economics custom access when the release gate is later paused", async () => {
    vi.stubEnv("PASTPAPERPREP_ENABLE_IB_ECONOMICS_PRODUCTION", "false");
    vi.stubEnv("PASTPAPERPREP_IB_ECONOMICS_ASSETS_VERIFIED", "false");
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    userFrom.mockReturnValue(entitlementQuery([{
      product_id: "bundle_custom",
      selected_bank_ids: ["ib-economics-hl"],
      status: "active",
      starts_at: "2026-01-01T00:00:00.000Z",
      expires_at: null,
    }]));

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bundle_all" }),
    }));

    expect(response.status).toBe(400);
    expect(sessionsCreate).not.toHaveBeenCalled();
    expect(adminRpc).not.toHaveBeenCalled();
  });

  it("rejects a single bank that is not billable (release gates off) before any billing side effect", async () => {
    vi.stubEnv("PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS", "false");
    vi.stubEnv("PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED", "false");
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bank_igcse_computer_science_0478" }),
    }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "Bank is not available for checkout" });
    expect(adminRpc).not.toHaveBeenCalled();
    expect(customersCreate).not.toHaveBeenCalled();
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("rejects an IB Computer Science bank while the release gates are off, before any billing side effect", async () => {
    vi.stubEnv("PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS", "false");
    vi.stubEnv("PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED", "false");
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });

    for (const productId of ["bank_ib_computer_science_hl", "bank_ib_computer_science_sl"]) {
      const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
        method: "POST",
        body: JSON.stringify({ interval: "monthly", productId }),
      }));

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({ error: "Bank is not available for checkout" });
    }
    expect(adminRpc).not.toHaveBeenCalled();
    expect(customersCreate).not.toHaveBeenCalled();
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("rejects direct Economics products even when the release gates are on", async () => {
    vi.stubEnv("PASTPAPERPREP_ENABLE_IB_ECONOMICS_PRODUCTION", "true");
    vi.stubEnv("PASTPAPERPREP_IB_ECONOMICS_ASSETS_VERIFIED", "true");
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bank_ib_economics_hl" }),
    }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "Unknown billing product" });
    expect(sessionsCreate).not.toHaveBeenCalled();
    expect(adminRpc).not.toHaveBeenCalled();
  });

  it("rejects duplicate custom bank selections before Stripe", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bundle_custom", selectedBankIds: ["igcse", "igcse"] }),
    }));

    expect(response.status).toBe(400);
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("promotes six selected canonical banks to all access", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc("cus_existing");
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/session" });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bundle_custom", selectedBankIds: ["igcse", "igcse-additional", "ib-hl", "ib-sl", "ib-ai-hl", "ib-ai-sl"] }),
    }));

    expect(response.status).toBe(200);
    expect(sessionsCreate).toHaveBeenCalledWith(expect.objectContaining({
      line_items: [{ price: "price_all_monthly", quantity: 1 }],
      metadata: expect.objectContaining({ product_id: "bundle_all" }),
    }), expect.any(Object));
  });

  it("still returns a created session's URL when releasing the reservation fails", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc("cus_existing");
    adminRpc.mockImplementation(async (functionName: string, args?: Record<string, unknown>) => {
      if (functionName === "reserve_billing_checkout") return { data: true, error: null };
      if (functionName === "confirm_billing_checkout") return { data: true, error: null };
      if (functionName === "release_billing_checkout") return { data: null, error: new Error("cleanup unavailable") };
      if (functionName === "get_stripe_customer_id") return { data: "cus_existing", error: null };
      if (functionName === "claim_stripe_customer") return { data: args?.p_customer_id, error: null };
      return { data: null, error: new Error("Unexpected billing RPC") };
    });
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/session" });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bank_ib_sl" }),
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ url: "https://checkout.stripe.com/session" });
    expect(adminRpc).toHaveBeenCalledWith("release_billing_checkout", expect.objectContaining({ p_user_id: user.id }));
  });

  it("creates an unmapped Stripe customer with a stable idempotency key", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    customersSearch.mockResolvedValue({ data: [] });
    customersCreate.mockResolvedValue({ id: "cus_created" });
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/session" });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bank_ib_sl" }),
      headers: { "content-type": "application/json" },
    }));

    expect(response.status).toBe(200);
    expect(userFrom).toHaveBeenCalledWith("entitlements");
    expect(customersCreate).toHaveBeenCalledWith({
      email: user.email,
      metadata: { user_id: user.id },
    }, { idempotencyKey: `pastpaperprep-customer-${user.id}` });
    expect(adminRpc).toHaveBeenCalledWith("claim_stripe_customer", {
      p_user_id: user.id,
      p_customer_id: "cus_created",
    });
    expect(sessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({ customer: "cus_created" }),
      { idempotencyKey: expect.stringMatching(/^pastpaperprep-checkout-[0-9a-f-]{36}$/), timeout: 30_000 },
    );
  });

  it("uses the canonical customer when a webhook wins the customer claim race", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc(null, true, "cus_webhook");
    customersSearch.mockResolvedValue({ data: [] });
    customersCreate.mockResolvedValue({ id: "cus_raced" });
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/session" });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bank_ib_sl" }),
    }));

    expect(response.status).toBe(200);
    expect(adminRpc).toHaveBeenCalledWith("claim_stripe_customer", {
      p_user_id: user.id,
      p_customer_id: "cus_raced",
    });
    expect(sessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({ customer: "cus_webhook" }),
      expect.any(Object),
    );
  });

  it("claims a Stripe-search customer before creating its session", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc(null, true, "cus_searched");
    customersSearch.mockResolvedValue({ data: [{ id: "cus_searched" }] });
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/session" });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bank_ib_sl" }),
    }));

    expect(response.status).toBe(200);
    expect(adminRpc).toHaveBeenCalledWith("claim_stripe_customer", {
      p_user_id: user.id,
      p_customer_id: "cus_searched",
    });
    expect(customersCreate).not.toHaveBeenCalled();
    expect(sessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({ customer: "cus_searched" }),
      expect.any(Object),
    );
  });

  it("fails closed when an unmapped user has multiple Stripe customers", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    customersSearch.mockResolvedValue({ data: [{ id: "cus_one" }, { id: "cus_two" }] });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bank_ib_sl" }),
      headers: { "content-type": "application/json" },
    }));

    expect(response.status).toBe(503);
    expect(customersSearch).toHaveBeenCalledWith({
      query: `metadata['user_id']:'${user.id}'`,
      limit: 2,
    });
    expect(customersCreate).not.toHaveBeenCalled();
    expect(sessionsCreate).not.toHaveBeenCalled();
    expect(adminRpc).toHaveBeenCalledWith("release_billing_checkout", {
      p_user_id: user.id,
      p_intent_id: expect.any(String),
    });
  });

  it("fails closed when an active subscription item is missing its canonical Stripe price identity", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc("cus_existing");
    userFrom.mockReturnValue(entitlementQuery([{ product_id: "bank_ib_ai_sl", status: "active", starts_at: "2026-01-01T00:00:00.000Z", expires_at: "2099-01-01T00:00:00.000Z" }]));
    subscriptionsList.mockResolvedValue({ data: [{ id: "sub_legacy", status: "active", metadata: { product_id: "bank_ib_sl" }, items: { data: [{ price: { id: "price_retired", recurring: { interval: "month" } }, quantity: 1 }] } }] });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST", body: JSON.stringify({ interval: "monthly", productId: "bank_ib_hl" }),
    }));

    expect(response.status).toBe(409);
    expect(adminRpc).toHaveBeenCalledWith("get_checkout_price_catalog", { p_price_id: "price_retired" });
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("rejects checkout when Stripe already has a non-terminal subscription", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc("cus_existing");
    subscriptionsList.mockResolvedValue({ data: [{ id: "sub_existing", status: "past_due" }] });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bank_ib_sl" }),
    }));

    expect(response.status).toBe(409);
    expect(subscriptionsList).toHaveBeenCalledWith({ customer: "cus_existing", status: "all", limit: 100 });
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("paginates Stripe subscriptions until it finds a non-terminal record", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc("cus_existing");
    subscriptionsList
      .mockResolvedValueOnce({
        data: [
          { id: "sub_canceled_1", status: "canceled" },
          { id: "sub_canceled_2", status: "incomplete_expired" },
        ],
        has_more: true,
      })
      .mockResolvedValueOnce({
        data: [{ id: "sub_older_active", status: "active" }],
        has_more: false,
      });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bank_ib_sl" }),
    }));

    expect(response.status).toBe(409);
    expect(subscriptionsList).toHaveBeenNthCalledWith(1, {
      customer: "cus_existing",
      status: "all",
      limit: 100,
    });
    expect(subscriptionsList).toHaveBeenNthCalledWith(2, {
      customer: "cus_existing",
      status: "all",
      limit: 100,
      starting_after: "sub_canceled_2",
    });
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("expires an older paid All Access session instead of binding fresh consent to it", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    userFrom.mockReturnValue(entitlementQuery([{ product_id: "bank_ib_sl", status: "active", starts_at: "2026-01-01T00:00:00.000Z", expires_at: "2099-01-01T00:00:00.000Z" }]));
    mockAdminRpc("cus_existing");
    subscriptionsList.mockResolvedValue({ data: [{ status: "active", metadata: { product_id: "bank_ib_sl" }, items: { data: [{ price: { id: "price_single_monthly", recurring: { interval: "month" } }, quantity: 1 }] } }] });
    sessionsList.mockResolvedValue({ data: [{ id: "cs_prior", status: "open", expires_at: 4_102_444_800, url: "https://checkout.stripe.com/c/pay/cs_prior", metadata: { user_id: user.id, product_id: "bundle_all", billing_interval: "monthly", price_id: "price_all_monthly", acknowledge_separate_subscription: "true", billing_intent_id: "00000000-0000-0000-0000-000000000099" } }] });
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/c/pay/cs_fresh" });
    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", { method: "POST", body: JSON.stringify({ interval: "monthly", productId: "bundle_all", acknowledgeSeparateSubscription: true }) }));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ url: "https://checkout.stripe.com/c/pay/cs_fresh" });
    expect(sessionsExpire).toHaveBeenCalledWith("cs_prior");
    expect(sessionsCreate).toHaveBeenCalledTimes(1);
    const intentId = adminRpc.mock.calls.find(([name]) => name === "reserve_billing_checkout")?.[1]?.p_intent_id;
    expect(sessionsCreate).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ billing_intent_id: intentId }) }), expect.any(Object));
  });

  it("resumes an open Checkout Session instead of trapping the user", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc("cus_existing");
    sessionsList.mockResolvedValue({ data: [{
      id: "cs_open",
      status: "open",
      expires_at: 4_102_444_800,
      url: "https://checkout.stripe.com/c/pay/cs_open",
      cancel_url: "https://pastpaperprep.com/pricing?interval=annual&product=bundle_all&checkout=cancelled",
      metadata: {
        user_id: user.id,
        product_id: "bundle_all",
        billing_interval: "annual",
        price_id: "price_all_annual",
      },
    }] });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "annual", productId: "bundle_all" }),
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ url: "https://checkout.stripe.com/c/pay/cs_open" });
    expect(sessionsList).toHaveBeenCalledWith({ customer: "cus_existing", status: "open", limit: 100 });
    expect(sessionsExpire).not.toHaveBeenCalled();
    expect(sessionsCreate).not.toHaveBeenCalled();
    expect(adminRpc).toHaveBeenCalledWith("release_billing_checkout", expect.objectContaining({ p_user_id: user.id }));
  });

  it("paginates open Checkout Sessions before deciding whether to resume", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc("cus_existing");
    sessionsList
      .mockResolvedValueOnce({
        data: [{
          id: "cs_stale",
          status: "open",
          url: "https://checkout.stripe.com/c/pay/cs_stale",
          metadata: { user_id: user.id, product_id: "bank_ib_sl", billing_interval: "monthly", price_id: "price_single_monthly" },
        }],
        has_more: true,
      })
      .mockResolvedValueOnce({
        data: [{
          id: "cs_matching",
          status: "open",
          expires_at: 4_102_444_800,
          url: "https://checkout.stripe.com/c/pay/cs_matching",
          cancel_url: "https://pastpaperprep.com/pricing?interval=annual&product=bundle_all&checkout=cancelled",
          metadata: { user_id: user.id, product_id: "bundle_all", billing_interval: "annual", price_id: "price_all_annual" },
        }],
        has_more: false,
      });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "annual", productId: "bundle_all" }),
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ url: "https://checkout.stripe.com/c/pay/cs_matching" });
    expect(sessionsList).toHaveBeenNthCalledWith(1, { customer: "cus_existing", status: "open", limit: 100 });
    expect(sessionsList).toHaveBeenNthCalledWith(2, {
      customer: "cus_existing",
      status: "open",
      limit: 100,
      starting_after: "cs_stale",
    });
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("never returns a matching Checkout Session whose Stripe expiry is already past", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc("cus_existing");
    sessionsList.mockResolvedValue({ data: [{
      id: "cs_expired_but_open",
      status: "open",
      expires_at: 1,
      url: "https://checkout.stripe.com/c/pay/cs_expired_but_open",
      metadata: {
        user_id: user.id,
        product_id: "bundle_all",
        billing_interval: "annual",
        price_id: "price_all_annual",
      },
    }] });
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/c/pay/cs_fresh" });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "annual", productId: "bundle_all" }),
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ url: "https://checkout.stripe.com/c/pay/cs_fresh" });
    expect(sessionsExpire).toHaveBeenCalledWith("cs_expired_but_open");
    expect(sessionsCreate).toHaveBeenCalled();
  });

  it("expires a stale open Checkout Session with the wrong price before creating the selected plan", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc("cus_existing");
    sessionsList.mockResolvedValue({ data: [{
      id: "cs_old",
      status: "open",
      url: "https://checkout.stripe.com/c/pay/cs_old",
      metadata: {
        user_id: user.id,
        product_id: "bundle_all",
        billing_interval: "annual",
        price_id: "price_retired_all_annual",
      },
    }] });
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/c/pay/cs_new" });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "annual", productId: "bundle_all" }),
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ url: "https://checkout.stripe.com/c/pay/cs_new" });
    expect(sessionsExpire).toHaveBeenCalledWith("cs_old");
    expect(sessionsExpire.mock.invocationCallOrder[0]).toBeLessThan(sessionsCreate.mock.invocationCallOrder[0]);
    expect(sessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        line_items: [{ price: "price_all_annual", quantity: 1 }],
        metadata: expect.objectContaining({
          user_id: user.id,
          product_id: "bundle_all",
          billing_interval: "annual",
          price_id: "price_all_annual",
        }),
      }),
      expect.any(Object),
    );
  });

  it("rejects concurrent checkout intents when the durable reservation is held", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc(null, false);

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bank_ib_sl" }),
    }));

    expect(response.status).toBe(409);
    expect(adminRpc).toHaveBeenCalledWith("reserve_billing_checkout", {
      p_user_id: user.id,
      p_intent_id: expect.any(String),
    });
    expect(customersSearch).not.toHaveBeenCalled();
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it("stops before Stripe session creation when a manual grant wins the final eligibility race", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc("cus_existing", true, undefined, false);

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bank_ib_sl" }),
    }));

    expect(response.status).toBe(409);
    expect(sessionsCreate).not.toHaveBeenCalled();
    expect(adminRpc).toHaveBeenCalledWith("confirm_billing_checkout", {
      p_user_id: user.id,
      p_intent_id: expect.any(String),
    });
    expect(adminRpc).toHaveBeenCalledWith("release_billing_checkout", expect.any(Object));
  });

  it("retains the lease when Stripe session creation has an ambiguous failure", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc("cus_existing");
    sessionsCreate.mockRejectedValue(new Error("network timeout"));

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bank_ib_sl" }),
    }));

    expect(response.status).toBe(503);
    expect(sessionsCreate).toHaveBeenCalledOnce();
    expect(adminRpc.mock.calls.some(([functionName]) => functionName === "release_billing_checkout")).toBe(false);
  });

  it("expires an abandoned Lifetime Checkout before issuing a subscription one", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc("cus_existing");
    sessionsList.mockImplementation(async ({ status }: { status: string }) => ({ data: status === "open" ? [{
      id: "cs_lifetime",
      mode: "payment",
      status: "open",
      expires_at: 4_102_444_800,
      url: "https://checkout.stripe.com/c/pay/cs_lifetime",
      metadata: { user_id: user.id, product_id: "lifetime_all_access", purchase_type: "lifetime" },
    }] : [] }));
    sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/c/pay/cs_bank" });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bank_ib_sl" }),
    }));

    expect(response.status).toBe(200);
    expect(sessionsExpire).toHaveBeenCalledWith("cs_lifetime");
    expect(sessionsExpire.mock.invocationCallOrder[0]).toBeLessThan(sessionsCreate.mock.invocationCallOrder[0]);
  });

  it("refuses a subscription Checkout while a paid Lifetime purchase awaits fulfilment", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc("cus_existing");
    sessionsList.mockImplementation(async ({ status }: { status: string }) => ({ data: status === "complete" ? [{
      id: "cs_lifetime_paid",
      mode: "payment",
      status: "complete",
      metadata: { user_id: user.id, purchase_type: "lifetime" },
      payment_intent: { status: "succeeded", latest_charge: { refunded: false } },
    }] : [] }));

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bank_ib_sl" }),
    }));

    expect(response.status).toBe(409);
    expect(sessionsCreate).not.toHaveBeenCalled();
    expect(adminRpc).toHaveBeenCalledWith("release_billing_checkout", expect.objectContaining({ p_user_id: user.id }));
  });

  it("does not create a new Checkout when an older one cannot be confirmed expired", async () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    getUser.mockResolvedValue({ data: { user } });
    mockAdminRpc("cus_existing");
    sessionsList.mockImplementation(async ({ status }: { status: string }) => ({ data: status === "open" ? [{
      id: "cs_paying_elsewhere",
      status: "open",
      url: "https://checkout.stripe.com/c/pay/cs_paying_elsewhere",
      metadata: { user_id: user.id, product_id: "bundle_all", billing_interval: "annual", price_id: "price_all_annual" },
    }] : [] }));
    sessionsExpire.mockResolvedValue({ id: "cs_paying_elsewhere", status: "complete" });

    const response = await POST(new Request("https://pastpaperprep.com/api/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ interval: "monthly", productId: "bank_ib_sl" }),
    }));

    expect(response.status).toBe(503);
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  describe("annual sale", () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    const saleCoupon = { id: "bf-40", valid: true, percent_off: 40, amount_off: null, duration: "once" };
    const coupons: Record<string, typeof saleCoupon> = { "bf-25": { ...saleCoupon, id: "bf-25", percent_off: 25 }, "bf-30": { ...saleCoupon, id: "bf-30", percent_off: 30 }, "bf-35": { ...saleCoupon, id: "bf-35", percent_off: 35 }, "bf-40": saleCoupon };
    const checkout = (body: Record<string, unknown>) => POST(new Request("https://pastpaperprep.com/api/billing/checkout", { method: "POST", body: JSON.stringify(body) }));
    const createdSession = () => sessionsCreate.mock.calls[0]?.[0] as Record<string, unknown>;

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-11-28T12:00:00Z"));
      vi.stubEnv("STRIPE_SALE_COUPON_SINGLE", "bf-25");
      vi.stubEnv("STRIPE_SALE_COUPON_BUILDER_SMALL", "bf-30");
      vi.stubEnv("STRIPE_SALE_COUPON_BUILDER_LARGE", "bf-35");
      vi.stubEnv("STRIPE_SALE_COUPON_ALL", "bf-40");
      getUser.mockResolvedValue({ data: { user } });
      mockAdminRpc("cus_existing");
      sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/session" });
      couponsRetrieve.mockImplementation(async (id: string) => coupons[id]);
    });
    afterEach(() => vi.useRealTimers());

    it("applies the verified coupon to annual checkout and drops promotion codes", async () => {
      const response = await checkout({ interval: "annual", productId: "bundle_custom", selectedBankIds: ["ib-sl", "igcse"] });

      expect(response.status).toBe(200);
      expect(couponsRetrieve).toHaveBeenCalledWith("bf-30", {}, { timeout: 10_000 });
      const session = createdSession();
      expect(session.discounts).toEqual([{ coupon: "bf-30" }]);
      expect(session).not.toHaveProperty("allow_promotion_codes");
      expect(session.metadata).toMatchObject({ annual_sale: "black-friday-2026", billing_interval: "annual" });
      // The subscription carries the campaign so its first paid invoice can be attributed.
      expect((session.subscription_data as { metadata: Record<string, string> }).metadata).toMatchObject({ annual_sale: "black-friday-2026" });
      // Mid-window, the default 24-hour expiry ends before the sale does.
      expect(session).not.toHaveProperty("expires_at");
    });

    it.each([
      ["One Bank", { productId: "bank_ib_hl" }, "bf-25"],
      ["three banks", { productId: "bundle_custom", selectedBankIds: ["igcse", "ib-hl", "ib-sl"] }, "bf-30"],
      ["four banks", { productId: "bundle_custom", selectedBankIds: ["igcse", "ib-hl", "ib-sl", "ib-ai-hl"] }, "bf-35"],
      ["five banks", { productId: "bundle_custom", selectedBankIds: ["igcse", "ib-hl", "ib-sl", "ib-ai-hl", "ib-ai-sl"] }, "bf-35"],
      ["All Access", { productId: "bundle_all" }, "bf-40"],
      ["six banks promoted to All Access", { productId: "bundle_custom", selectedBankIds: ["igcse", "igcse-additional", "ib-hl", "ib-sl", "ib-ai-hl", "ib-ai-sl"] }, "bf-40"],
    ])("ladders the coupon for %s", async (_label, body, couponId) => {
      const response = await checkout({ interval: "annual", ...body });

      expect(response.status).toBe(200);
      expect(createdSession().discounts).toEqual([{ coupon: couponId }]);
    });

    it("never discounts monthly checkout and keeps promotion codes", async () => {
      const response = await checkout({ interval: "monthly", productId: "bundle_all" });

      expect(response.status).toBe(200);
      expect(couponsRetrieve).not.toHaveBeenCalled();
      const session = createdSession();
      expect(session).not.toHaveProperty("discounts");
      expect(session.allow_promotion_codes).toBe(true);
      expect(session.metadata).not.toHaveProperty("annual_sale");
      expect((session.subscription_data as { metadata: Record<string, string> }).metadata).not.toHaveProperty("annual_sale");
    });

    it.each([
      ["before the window", "2026-11-25T23:59:59Z"],
      ["after the window", "2026-12-03T00:00:00Z"],
    ])("charges full annual price %s", async (_label, now) => {
      vi.setSystemTime(new Date(now));
      const response = await checkout({ interval: "annual", productId: "bundle_all" });

      expect(response.status).toBe(200);
      expect(couponsRetrieve).not.toHaveBeenCalled();
      expect(createdSession()).not.toHaveProperty("discounts");
      expect(createdSession().allow_promotion_codes).toBe(true);
    });

    it("is inert without the coupon env var", async () => {
      vi.stubEnv("STRIPE_SALE_COUPON_SINGLE", " ");
      const response = await checkout({ interval: "annual", productId: "bundle_all" });

      expect(response.status).toBe(200);
      expect(couponsRetrieve).not.toHaveBeenCalled();
      expect(createdSession()).not.toHaveProperty("discounts");
      expect(createdSession().allow_promotion_codes).toBe(true);
    });

    it.each([
      ["a different percentage", async () => ({ ...saleCoupon, percent_off: 25 })],
      ["an expired coupon", async () => ({ ...saleCoupon, valid: false })],
      ["a repeating coupon", async () => ({ ...saleCoupon, duration: "forever" })],
      ["a deleted coupon", async () => { throw Object.assign(new Error("No such coupon"), { code: "resource_missing" }); }],
    ])("stops with SALE_UNAVAILABLE instead of a full-price Checkout for %s", async (_label, lookup) => {
      couponsRetrieve.mockImplementation(lookup);
      const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const response = await checkout({ interval: "annual", productId: "bundle_all" });

      expect(response.status).toBe(503);
      await expect(response.json()).resolves.toMatchObject({ code: "SALE_UNAVAILABLE" });
      expect(sessionsCreate).not.toHaveBeenCalled();
      expect(adminRpc).toHaveBeenCalledWith("release_billing_checkout", expect.objectContaining({ p_user_id: user.id }));
      expect(error).toHaveBeenCalled();
    });

    it("still sells monthly at full price while a sale coupon is broken", async () => {
      couponsRetrieve.mockRejectedValue(Object.assign(new Error("No such coupon"), { code: "resource_missing" }));
      const response = await checkout({ interval: "monthly", productId: "bundle_all" });

      expect(response.status).toBe(200);
      expect(couponsRetrieve).not.toHaveBeenCalled();
      expect(createdSession().allow_promotion_codes).toBe(true);
    });

    it("fails without creating a session and releases the reservation when Stripe cannot be reached", async () => {
      couponsRetrieve.mockRejectedValue(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" }));
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const response = await checkout({ interval: "annual", productId: "bundle_all" });

      expect(response.status).toBe(503);
      expect(sessionsCreate).not.toHaveBeenCalled();
      expect(adminRpc).toHaveBeenCalledWith("release_billing_checkout", expect.objectContaining({ p_user_id: user.id }));
    });

    it("expires a sale session at the sale end on the last day", async () => {
      vi.setSystemTime(new Date("2026-12-02T20:00:00Z"));
      await checkout({ interval: "annual", productId: "bundle_all" });

      expect(createdSession().expires_at).toBe(Date.parse("2026-12-03T00:00:00Z") / 1000);
    });

    it("keeps Stripe's 30-minute minimum expiry in the sale's last minutes", async () => {
      vi.setSystemTime(new Date("2026-12-02T23:50:00Z"));
      await checkout({ interval: "annual", productId: "bundle_all" });

      expect(createdSession().expires_at).toBe(Date.parse("2026-12-03T00:21:00Z") / 1000);
    });

    it("does not reuse a full-price annual session opened before the sale", async () => {
      sessionsList.mockResolvedValue({ data: [{
        id: "cs_full_price",
        status: "open",
        expires_at: 4_102_444_800,
        url: "https://checkout.stripe.com/c/pay/cs_full_price",
        cancel_url: "https://pastpaperprep.com/pricing?interval=annual&product=bundle_all&checkout=cancelled",
        metadata: { user_id: user.id, product_id: "bundle_all", billing_interval: "annual", price_id: "price_all_annual" },
      }] });
      const response = await checkout({ interval: "annual", productId: "bundle_all" });

      await expect(response.json()).resolves.toEqual({ url: "https://checkout.stripe.com/session" });
      expect(sessionsExpire).toHaveBeenCalledWith("cs_full_price");
      expect(createdSession().discounts).toEqual([{ coupon: "bf-40" }]);
    });
  });

  describe("ambassador friend discount", () => {
    const user = { id: "150a3d0e-4c34-45cc-9748-68252f0fb8f1", email: "student@example.com" };
    const friendCoupons = { monthly: { id: "amb-m", valid: true, percent_off: 50, amount_off: null, duration: "once" }, annual: { id: "amb-y", valid: true, percent_off: 20, amount_off: null, duration: "once" } };
    const checkout = (body: Record<string, unknown>) => POST(new Request("https://pastpaperprep.com/api/billing/checkout", { method: "POST", body: JSON.stringify(body) }));
    const createdSession = () => sessionsCreate.mock.calls[0]?.[0] as Record<string, unknown>;

    beforeEach(() => {
      vi.stubEnv("STRIPE_AMBASSADOR_FRIEND_MONTHLY_COUPON_ID", "amb-m");
      vi.stubEnv("STRIPE_AMBASSADOR_FRIEND_ANNUAL_COUPON_ID", "amb-y");
      friendEligible = true;
      getUser.mockResolvedValue({ data: { user } });
      mockAdminRpc("cus_existing");
      sessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/session" });
      couponsRetrieve.mockImplementation(async (id: string) => (id === "amb-y" ? friendCoupons.annual : friendCoupons.monthly));
    });
    afterEach(() => { friendEligible = false; });

    it.each([["monthly", "amb-m"], ["annual", "amb-y"]])("takes the %s percentage off a referred friend's first payment", async (interval, coupon) => {
      const response = await checkout({ interval, productId: "bank_ib_hl" });

      expect(response.status).toBe(200);
      expect(adminRpc).toHaveBeenCalledWith("ambassador_friend_discount_eligible", { p_user_id: user.id });
      const session = createdSession();
      expect(session.discounts).toEqual([{ coupon }]);
      expect(session).not.toHaveProperty("allow_promotion_codes");
      expect(session.metadata).toMatchObject({ ambassador_friend: "1" });
    });

    it("keeps the normal checkout for everyone else", async () => {
      friendEligible = false;
      const response = await checkout({ interval: "monthly", productId: "bank_ib_hl" });

      expect(response.status).toBe(200);
      expect(couponsRetrieve).not.toHaveBeenCalled();
      expect(createdSession()).not.toHaveProperty("discounts");
      expect(createdSession().allow_promotion_codes).toBe(true);
      expect(createdSession().metadata).not.toHaveProperty("ambassador_friend");
    });

    it("never blocks a purchase when the coupon is wrong or missing", async () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      couponsRetrieve.mockResolvedValue({ ...friendCoupons.monthly, percent_off: 100 });
      const response = await checkout({ interval: "monthly", productId: "bank_ib_hl" });

      expect(response.status).toBe(200);
      expect(createdSession()).not.toHaveProperty("discounts");
      expect(createdSession().allow_promotion_codes).toBe(true);
    });

    it("asks to retry when the coupon can't be read, without expiring or replacing a discounted session", async () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      couponsRetrieve.mockRejectedValue(Object.assign(new Error("timeout"), { type: "StripeConnectionError" }));
      const response = await checkout({ interval: "monthly", productId: "bank_ib_hl" });

      expect(response.status).toBe(503);
      expect(sessionsExpire).not.toHaveBeenCalled();
      expect(sessionsCreate).not.toHaveBeenCalled();
      expect(adminRpc).toHaveBeenCalledWith("release_billing_checkout", expect.anything());
    });
  });
});
