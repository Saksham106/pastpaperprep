import { describe, expect, it } from "vitest";
import { buildSubscriptionSync, getSubscriptionEventReference, pastDueGraceSeconds, SEVEN_DAY_GRACE_FROM_UNIX } from "@/lib/stripe-subscriptions";

const userId = "150a3d0e-4c34-45cc-9748-68252f0fb8f1";

function event(overrides: Record<string, unknown> = {}) {
  return {
    id: "evt_2",
    created: 1_800_000_000,
    type: "customer.subscription.updated",
    data: {
      object: {
        id: "sub_1",
        customer: "cus_1",
        status: "active",
        metadata: { user_id: userId, product_id: "bundle_all" },
        items: {
          data: [{
            price: { id: "price_monthly", recurring: { interval: "month" } },
            quantity: 1,
            current_period_start: 1_799_000_000,
            current_period_end: 1_801_000_000,
          }],
        },
      },
    },
    ...overrides,
  };
}

const allowedPrice = (productId: string, priceId: string) =>
  productId === "bundle_all" && (priceId === "price_monthly" || priceId === "price_annual");

describe("Stripe subscription event normalization", () => {
  it("extracts subscription references only from supported lifecycle events", () => {
    expect(getSubscriptionEventReference(event())).toEqual({ subscriptionId: "sub_1" });
    expect(getSubscriptionEventReference(event({ type: "checkout.session.completed" }))).toBeNull();
  });

  it("maps a known active subscription to the all-access entitlement", () => {
    expect(buildSubscriptionSync(event(), allowedPrice)).toEqual({
      eventId: "evt_2",
      eventCreated: 1_800_000_000,
      subscriptionId: "sub_1",
      customerId: "cus_1",
      userId,
      productId: "bundle_all",
      quantity: 1,
      priceId: "price_monthly",
      interval: "monthly",
      status: "active",
      startsAt: new Date(1_799_000_000 * 1000).toISOString(),
      expiresAt: new Date(1_801_000_000 * 1000).toISOString(),
    });
  });

  it("maps a subject-pair subscription to its exact entitlement", () => {
    const pair = event();
    pair.data.object.metadata.product_id = "bundle_ib_aa";
    expect(buildSubscriptionSync(pair, (productId, priceId) => productId === "bundle_ib_aa" && priceId === "price_monthly"))
      .toEqual(expect.objectContaining({ productId: "bundle_ib_aa" }));
  });

  it("maps a Co-ordinated Sciences purchase to its exact entitlement", () => {
    const subscription = event();
    subscription.data.object.metadata.product_id = "bank_igcse_coordinated_sciences_0654";
    expect(buildSubscriptionSync(subscription, (productId, priceId, interval) =>
      productId === "bank_igcse_coordinated_sciences_0654" && priceId === "price_monthly" && interval === "monthly",
    )).toEqual(expect.objectContaining({
      productId: "bank_igcse_coordinated_sciences_0654",
      quantity: 1,
    }));
  });

  it("validates custom-bundle metadata, quantity, and selected canonical banks", () => {
    const custom = event() as unknown as {
      data: { object: { metadata: Record<string, string>; items: { data: Array<{ price: { id: string; recurring?: { interval: string } }; quantity?: number }> } } };
    };
    custom.data.object.metadata = {
      user_id: userId,
      product_id: "bundle_custom",
      selected_bank_ids: JSON.stringify(["ib-hl", "ib-sl"]),
      billing_interval: "annual",
      price_id: "price_custom_annual",
    };
    custom.data.object.items.data[0].price.id = "price_custom_annual";
    custom.data.object.items.data[0].price.recurring = { interval: "year" };
    custom.data.object.items.data[0].quantity = 2;

    expect(buildSubscriptionSync(custom, (productId, priceId) => productId === "bundle_custom" && priceId === "price_custom_annual"))
      .toEqual(expect.objectContaining({
        productId: "bundle_custom",
        selectedBankIds: ["ib-hl", "ib-sl"],
      }));

    custom.data.object.items.data[0].quantity = 1;
    expect(() => buildSubscriptionSync(custom, () => true)).toThrow("Custom bundle quantity does not match selection");
  });

  it("keeps grandfathered one-bank custom subscriptions valid during webhook renewal", () => {
    const custom = event() as unknown as {
      data: { object: { metadata: Record<string, string>; items: { data: Array<{ price: { id: string; recurring?: { interval: string } }; quantity?: number }> } } };
    };
    custom.data.object.metadata = {
      user_id: userId,
      product_id: "bundle_custom",
      selected_bank_ids: JSON.stringify(["igcse"]),
      billing_interval: "annual",
      price_id: "price_custom_annual",
    };
    custom.data.object.items.data[0].price.id = "price_custom_annual";
    custom.data.object.items.data[0].price.recurring = { interval: "year" };
    custom.data.object.items.data[0].quantity = 1;

    expect(buildSubscriptionSync(custom, (productId, priceId, interval) =>
      productId === "bundle_custom" && priceId === "price_custom_annual" && interval === "annual",
    )).toEqual(expect.objectContaining({
      productId: "bundle_custom",
      quantity: 1,
      selectedBankIds: ["igcse"],
    }));
  });

  it("accepts Economics through the existing custom-bundle price path", () => {
    const custom = event() as unknown as {
      data: { object: { metadata: Record<string, string>; items: { data: Array<{ price: { id: string; recurring?: { interval: string } }; quantity?: number }> } } };
    };
    custom.data.object.metadata = {
      user_id: userId,
      product_id: "bundle_custom",
      selected_bank_ids: JSON.stringify(["ib-economics-hl", "ib-hl"]),
      billing_interval: "monthly",
      price_id: "price_custom_monthly",
    };
    custom.data.object.items.data[0].price.id = "price_custom_monthly";
    custom.data.object.items.data[0].quantity = 2;
    expect(buildSubscriptionSync(custom, (productId, priceId, interval) =>
      productId === "bundle_custom" && priceId === "price_custom_monthly" && interval === "monthly",
    )).toEqual(expect.objectContaining({
      productId: "bundle_custom",
      selectedBankIds: ["ib-economics-hl", "ib-hl"],
      priceId: "price_custom_monthly",
    }));
  });

  it("rejects custom bundles with malformed or tampered selected-bank metadata", () => {
    const custom = event() as unknown as {
      data: { object: { metadata: Record<string, string>; items: { data: Array<{ price: { id: string; recurring?: { interval: string } }; quantity?: number }> } } };
    };
    custom.data.object.metadata = {
      user_id: userId,
      product_id: "bundle_custom",
      selected_bank_ids: JSON.stringify(["ib-hl", "unknown"]),
      billing_interval: "monthly",
      price_id: "price_custom_monthly",
    };
    custom.data.object.items.data[0].price.id = "price_custom_monthly";
    custom.data.object.items.data[0].quantity = 2;
    expect(() => buildSubscriptionSync(custom, () => true)).toThrow("Invalid custom bundle metadata");
  });

  it("fails closed for unknown prices, malformed users, and unrelated events", () => {
    const unknownPrice = event();
    (unknownPrice.data.object.items.data[0].price as { id: string }).id = "price_attacker";
    expect(() => buildSubscriptionSync(unknownPrice, allowedPrice)).toThrow("Stripe price does not match product");

    const malformedUser = event();
    malformedUser.data.object.metadata.user_id = "not-a-user";
    expect(() => buildSubscriptionSync(malformedUser, allowedPrice)).toThrow("Invalid subscription metadata");

    expect(buildSubscriptionSync(event({ type: "checkout.session.completed" }), allowedPrice)).toBeNull();
  });

  it("rejects a known price when it belongs to a different product breadth", () => {
    const mismatched = event();
    (mismatched.data.object.items.data[0].price as { id: string }).id = "price_single_monthly";
    expect(() => buildSubscriptionSync(mismatched, allowedPrice)).toThrow("Stripe price does not match product");
  });

  it("revokes access for deleted or non-entitled subscription states", () => {
    const deleted = event({ type: "customer.subscription.deleted" });
    expect(buildSubscriptionSync(deleted, allowedPrice)).toEqual(expect.objectContaining({ status: "revoked", expiresAt: null }));

    const unpaid = event();
    unpaid.data.object.status = "unpaid";
    expect(buildSubscriptionSync(unpaid, allowedPrice)).toEqual(expect.objectContaining({ status: "revoked", expiresAt: null }));
  });

  it("keeps access for a 7-day grace window while Stripe retries a failed renewal", () => {
    const pastDue = event();
    pastDue.data.object.status = "past_due";
    expect(buildSubscriptionSync(pastDue, allowedPrice)).toEqual(expect.objectContaining({
      status: "active",
      startsAt: new Date(1_799_000_000 * 1000).toISOString(),
      expiresAt: new Date((1_799_000_000 + 7 * 24 * 60 * 60) * 1000).toISOString(),
    }));
  });

  it("keeps the 14-day cut-off for renewals that started before the 7-day grace went live", () => {
    const at = (start: number) => {
      const pastDue = event();
      pastDue.data.object.status = "past_due";
      pastDue.data.object.items.data[0].current_period_start = start;
      pastDue.data.object.items.data[0].current_period_end = start + 31 * 86_400;
      return buildSubscriptionSync(pastDue, allowedPrice)?.expiresAt;
    };
    // Live cases from 2026-12-12: a Dec 4 renewal keeps Dec 18, a Dec 12 18:10 one gets 7 days.
    const dec4 = Date.UTC(2026, 11, 4, 18, 30) / 1000;
    expect(at(dec4)).toBe(new Date(Date.UTC(2026, 11, 18, 18, 30)).toISOString());
    const dec12 = Date.UTC(2026, 11, 12, 18, 10) / 1000;
    expect(at(dec12)).toBe(new Date(Date.UTC(2026, 11, 19, 18, 10)).toISOString());
    expect(pastDueGraceSeconds(SEVEN_DAY_GRACE_FROM_UNIX - 1)).toBe(14 * 86_400);
    expect(pastDueGraceSeconds(SEVEN_DAY_GRACE_FROM_UNIX)).toBe(7 * 86_400);
  });

  it("never extends past-due grace beyond the current period", () => {
    const pastDue = event();
    pastDue.data.object.status = "past_due";
    pastDue.data.object.items.data[0].current_period_end = 1_799_000_000 + 3 * 24 * 60 * 60;
    expect(buildSubscriptionSync(pastDue, allowedPrice)).toEqual(expect.objectContaining({
      status: "active",
      expiresAt: new Date((1_799_000_000 + 3 * 24 * 60 * 60) * 1000).toISOString(),
    }));
  });

  it("revokes a past-due subscription when the caller disables grace", () => {
    const pastDue = event();
    pastDue.data.object.status = "past_due";
    expect(buildSubscriptionSync(pastDue, allowedPrice, { allowPastDueGrace: false }))
      .toEqual(expect.objectContaining({ status: "revoked", expiresAt: null }));
  });

  it("revokes a past-due subscription once it is deleted", () => {
    const deleted = event({ type: "customer.subscription.deleted" });
    deleted.data.object.status = "past_due";
    expect(buildSubscriptionSync(deleted, allowedPrice)).toEqual(expect.objectContaining({ status: "revoked", expiresAt: null }));
  });

  it.each([
    "bank_igcse",
    "bundle_igcse",
    "bundle_all",
  ])("fails closed when %s has a quantity other than one", (productId) => {
    const invalid = event();
    invalid.data.object.metadata.product_id = productId;
    invalid.data.object.items.data[0].quantity = 2;
    expect(() => buildSubscriptionSync(invalid, () => true)).toThrow("Stripe subscription quantity must be exactly one");
  });

  it("requires Stripe recurring interval and forwards the real subscription item fields", () => {
    const monthly = event();
    monthly.data.object.items.data[0].quantity = 1;
    (monthly.data.object.items.data[0].price as Record<string, unknown>).recurring = { interval: "month" };
    const seen: unknown[] = [];
    const sync = buildSubscriptionSync(monthly, (...args) => {
      seen.push(args);
      return true;
    });
    expect(seen).toEqual([["bundle_all", "price_monthly", "monthly"]]);
    expect(sync).toEqual(expect.objectContaining({
      quantity: 1,
      priceId: "price_monthly",
      interval: "monthly",
    }));

    const annualWithMonthlyPrice = event();
    annualWithMonthlyPrice.data.object.items.data[0].quantity = 1;
    (annualWithMonthlyPrice.data.object.items.data[0].price as Record<string, unknown>).recurring = { interval: "year" };
    expect(() => buildSubscriptionSync(annualWithMonthlyPrice, (productId, priceId, interval) => allowedPrice(productId, priceId) && interval === "monthly"))
      .toThrow("Stripe price does not match product");
  });

  it("needs a verified payment for paused periods and gives them no past-due grace", () => {
    const paused = (start: number, end: number, pauseCollection: unknown, status = "active") => event({ data: { object: { ...event().data.object, status,
      pause_collection: pauseCollection,
      metadata: { user_id: userId, product_id: "bundle_all", pause_access_until: new Date(1_801_000_000 * 1000).toISOString(), pause_resumes_at: new Date(1_806_000_000 * 1000).toISOString() },
      items: { data: [{ ...event().data.object.items.data[0], current_period_start: start, current_period_end: end }] } } } });
    // Still in the paid period with the pause booked: unchanged.
    expect(buildSubscriptionSync(paused(1_799_000_000, 1_801_000_000, { behavior: "void" }), allowedPrice, { pausePeriodPaid: true })).toMatchObject({ status: "active", expiresAt: new Date(1_801_000_000 * 1000).toISOString() });
    // Voided period: no access, even though Stripe still says active.
    expect(buildSubscriptionSync(paused(1_801_000_000, 1_803_500_000, { behavior: "void" }), allowedPrice)).toMatchObject({ status: "revoked", expiresAt: null });
    // First resumed renewal: draft or past due gets nothing (no grace); paid opens the period.
    expect(buildSubscriptionSync(paused(1_806_000_000, 1_808_500_000, null), allowedPrice)).toMatchObject({ status: "revoked", expiresAt: null });
    expect(buildSubscriptionSync(paused(1_806_000_000, 1_808_500_000, null, "past_due"), allowedPrice)).toMatchObject({ status: "revoked", expiresAt: null });
    expect(buildSubscriptionSync(paused(1_806_000_000, 1_808_500_000, null), allowedPrice, { pausePeriodPaid: true })).toMatchObject({ status: "active", expiresAt: new Date(1_808_500_000 * 1000).toISOString() });
  });
});
