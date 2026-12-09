import { beforeEach, describe, expect, it, vi } from "vitest";
import { examPassTotalCents } from "@/lib/exam-pass";
import { parentPass } from "@/lib/parent-pay";
import { sessionExpiry, snapshotOf, startParentCheckout, type ParentCheckoutDeps, type ParentLinkRow } from "@/lib/parent-pay-checkout";

const USER = "11111111-1111-4111-8111-111111111111";
const NOW = Date.parse("2026-12-05T10:00:00Z");
const input = { token: "t".repeat(43), tokenHash: "a".repeat(64), siteUrl: "https://pastpaperprep.com" };

const openLink = (overrides: Partial<ParentLinkRow> = {}): ParentLinkRow => ({
  id: "link-1", user_id: USER, product_id: "bundle_all", billing_interval: "monthly", selected_bank_ids: [],
  status: "open", expires_at: "2026-12-11T10:00:00Z", checkout_session_id: null, ...overrides,
});

function deps(overrides: Partial<ParentCheckoutDeps> = {}): ParentCheckoutDeps {
  return {
    findLink: vi.fn(async () => openLink()),
    closeLink: vi.fn(async () => true),
    attachSession: vi.fn(async () => true),
    retrieveSession: vi.fn(),
    student: vi.fn(async () => ({ email: "kid@example.com" })),
    studentHasPaidAccess: vi.fn(async () => false),
    reserve: vi.fn(async () => true),
    confirm: vi.fn(async () => true),
    release: vi.fn(async () => undefined),
    customerFor: vi.fn(async () => "cus_kid"),
    hasConflictingBilling: vi.fn(async () => false),
    expireOpenSessions: vi.fn(async () => undefined),
    referralCode: vi.fn(async () => null),
    price: vi.fn(() => ({ priceId: "price_all_monthly", quantity: 1 })),
    pass: vi.fn((snapshot) => parentPass(snapshot, new Date(NOW))),
    createSession: vi.fn(async () => ({ id: "cs_test_new", url: "https://checkout.stripe.com/c/pay/cs_test_new" })),
    expireSession: vi.fn(async () => undefined),
    newIntentId: () => "intent-1",
    now: () => NOW,
    ...overrides,
  };
}

describe("startParentCheckout", () => {
  beforeEach(() => vi.clearAllMocks());

  it("creates the session on the student's own customer with the normal metadata plus the link id", async () => {
    const d = deps({ referralCode: vi.fn(async () => "REF1") });
    expect(await startParentCheckout(d, input)).toEqual({ kind: "redirect", url: "https://checkout.stripe.com/c/pay/cs_test_new" });
    const [params, key] = vi.mocked(d.createSession).mock.calls[0];
    expect(key).toBe("pastpaperprep-parent-checkout-intent-1");
    expect(params).toMatchObject({
      mode: "subscription", customer: "cus_kid", client_reference_id: USER,
      line_items: [{ price: "price_all_monthly", quantity: 1 }],
      success_url: `https://pastpaperprep.com/pay/${input.token}?paid=1`, cancel_url: `https://pastpaperprep.com/pay/${input.token}`,
      subscription_data: { metadata: { user_id: USER, product_id: "bundle_all", referral_code: "REF1", parent_link_id: "link-1" } },
      metadata: { user_id: USER, product_id: "bundle_all", billing_interval: "monthly", price_id: "price_all_monthly", parent_link_id: "link-1" },
      expires_at: NOW / 1000 + 23 * 3600 + 55 * 60,
    });
    expect(d.attachSession).toHaveBeenCalledWith("link-1", "cs_test_new");
    expect(d.release).toHaveBeenCalledWith(USER, "intent-1");
  });

  it("writes the custom-bundle metadata the webhook expects", async () => {
    const d = deps({
      findLink: vi.fn(async () => openLink({ product_id: "bundle_custom", selected_bank_ids: ["ib-hl", "ib-sl"] })),
      price: vi.fn(() => ({ priceId: "price_custom_monthly", quantity: 2 })),
    });
    await startParentCheckout(d, input);
    const [params] = vi.mocked(d.createSession).mock.calls[0];
    expect(params).toMatchObject({
      line_items: [{ price: "price_custom_monthly", quantity: 2 }],
      subscription_data: { metadata: { product_id: "bundle_custom", selected_bank_ids: '["ib-hl","ib-sl"]', billing_interval: "monthly", price_id: "price_custom_monthly" } },
    });
  });

  it("closed, missing and expired links never reach Stripe", async () => {
    for (const [link, reason] of [[null, "not_found"], [openLink({ status: "cancelled" }), "cancelled"], [openLink({ status: "paid" }), "paid"]] as const) {
      const d = deps({ findLink: vi.fn(async () => link) });
      expect(await startParentCheckout(d, input)).toEqual({ kind: "closed", reason });
      expect(d.reserve).not.toHaveBeenCalled();
    }
    const expired = deps({ findLink: vi.fn(async () => openLink({ expires_at: "2026-12-05T09:59:59Z" })) });
    expect(await startParentCheckout(expired, input)).toEqual({ kind: "closed", reason: "expired" });
    expect(expired.closeLink).toHaveBeenCalledWith("link-1", "expired");
    expect(expired.createSession).not.toHaveBeenCalled();
  });

  it("expires open sessions before reading billing, so one paid meanwhile is seen rather than left beside a new one", async () => {
    const d = deps();
    await startParentCheckout(d, input);
    expect(vi.mocked(d.expireOpenSessions).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(d.hasConflictingBilling).mock.invocationCallOrder[0]);

    const paid = deps({ expireOpenSessions: vi.fn(async () => { throw new Error("Checkout Session could not be expired"); }) });
    await expect(startParentCheckout(paid, input)).rejects.toThrow("could not be expired");
    expect(paid.hasConflictingBilling).not.toHaveBeenCalled();
    expect(paid.createSession).not.toHaveBeenCalled();
    expect(paid.release).toHaveBeenCalledWith(USER, "intent-1");
  });

  it("reuses the link's open session and closes the link once that session is paid", async () => {
    const reuse = deps({
      findLink: vi.fn(async () => openLink({ checkout_session_id: "cs_test_old" })),
      retrieveSession: vi.fn(async () => ({ id: "cs_test_old", status: "open" as const, url: "https://checkout.stripe.com/old", expires_at: NOW / 1000 + 3600, metadata: { parent_link_id: "link-1", user_id: USER } })),
    });
    expect(await startParentCheckout(reuse, input)).toEqual({ kind: "redirect", url: "https://checkout.stripe.com/old" });
    expect(reuse.reserve).not.toHaveBeenCalled();

    const paid = deps({
      findLink: vi.fn(async () => openLink({ checkout_session_id: "cs_test_old" })),
      retrieveSession: vi.fn(async () => ({ id: "cs_test_old", status: "complete" as const, payment_status: "paid" as const, url: null, expires_at: 0, metadata: { parent_link_id: "link-1", user_id: USER } })),
      studentHasPaidAccess: vi.fn(async () => true),
    });
    expect(await startParentCheckout(paid, input)).toEqual({ kind: "paid" });
    expect(paid.closeLink).toHaveBeenCalledWith("link-1", "paid");
  });

  it("a complete session isn't paid until Stripe says paid and the student's access has arrived", async () => {
    for (const [paymentStatus, access] of [["unpaid", true], ["paid", false]] as const) {
      const d = deps({
        findLink: vi.fn(async () => openLink({ checkout_session_id: "cs_test_old" })),
        retrieveSession: vi.fn(async () => ({ id: "cs_test_old", status: "complete" as const, payment_status: paymentStatus, url: null, expires_at: 0, metadata: { parent_link_id: "link-1", user_id: USER } })),
        studentHasPaidAccess: vi.fn(async () => access),
      });
      expect(await startParentCheckout(d, input)).toEqual({ kind: "settling" });
      expect(d.closeLink).not.toHaveBeenCalled();
      expect(d.createSession).not.toHaveBeenCalled();
    }
  });

  it("refuses a stored session that belongs to another link or student", async () => {
    const d = deps({
      findLink: vi.fn(async () => openLink({ checkout_session_id: "cs_test_other" })),
      retrieveSession: vi.fn(async () => ({ id: "cs_test_other", status: "complete" as const, url: null, expires_at: 0, metadata: { parent_link_id: "link-2", user_id: USER } })),
    });
    expect(await startParentCheckout(d, input)).toEqual({ kind: "unavailable", reason: "billing" });
    expect(d.closeLink).not.toHaveBeenCalled();
  });

  it("stops when the student already pays, another checkout holds the lock, or Stripe billing conflicts", async () => {
    const paying = deps({ studentHasPaidAccess: vi.fn(async () => true) });
    expect(await startParentCheckout(paying, input)).toEqual({ kind: "unavailable", reason: "has_plan" });
    expect(paying.reserve).not.toHaveBeenCalled();

    const busy = deps({ reserve: vi.fn(async () => false) });
    expect(await startParentCheckout(busy, input)).toEqual({ kind: "unavailable", reason: "busy" });
    expect(busy.release).not.toHaveBeenCalled();

    const conflict = deps({ hasConflictingBilling: vi.fn(async () => true) });
    expect(await startParentCheckout(conflict, input)).toEqual({ kind: "unavailable", reason: "billing" });
    expect(conflict.createSession).not.toHaveBeenCalled();
    expect(conflict.release).toHaveBeenCalled();

    const raced = deps({ confirm: vi.fn(async () => false) });
    expect(await startParentCheckout(raced, input)).toEqual({ kind: "unavailable", reason: "has_plan" });
    expect(raced.createSession).not.toHaveBeenCalled();
    expect(raced.release).toHaveBeenCalled();
  });

  it("the session never outlives the link, within Stripe's 30 min to 24 h window", () => {
    expect(sessionExpiry("2026-12-11T10:00:00Z", NOW)).toBe(NOW / 1000 + 23 * 3600 + 55 * 60);
    expect(sessionExpiry("2026-12-05T15:00:00Z", NOW)).toBe(NOW / 1000 + 5 * 3600);
    expect(sessionExpiry("2026-12-05T10:05:00Z", NOW)).toBe(NOW / 1000 + 31 * 60);
  });

  it("a link cancelled during checkout gets no payable session", async () => {
    const cancelledMidway = deps({ findLink: vi.fn().mockResolvedValueOnce(openLink()).mockResolvedValueOnce(openLink({ status: "cancelled" })) });
    expect(await startParentCheckout(cancelledMidway, input)).toEqual({ kind: "closed", reason: "cancelled" });
    expect(cancelledMidway.createSession).not.toHaveBeenCalled();
    expect(cancelledMidway.release).toHaveBeenCalled();

    const replacedMidway = deps({ findLink: vi.fn().mockResolvedValueOnce(openLink()).mockResolvedValueOnce(null) });
    expect(await startParentCheckout(replacedMidway, input)).toEqual({ kind: "closed", reason: "cancelled" });

    const cancelledDuringCreate = deps({ attachSession: vi.fn(async () => false) });
    expect(await startParentCheckout(cancelledDuringCreate, input)).toEqual({ kind: "closed", reason: "cancelled" });
    expect(cancelledDuringCreate.expireSession).toHaveBeenCalledWith("cs_test_new");
    expect(cancelledDuringCreate.release).toHaveBeenCalled();
  });

  it("does not reuse an open session once the student has a plan", async () => {
    const d = deps({
      findLink: vi.fn(async () => openLink({ checkout_session_id: "cs_test_old" })),
      retrieveSession: vi.fn(async () => ({ id: "cs_test_old", status: "open" as const, url: "https://checkout.stripe.com/old", expires_at: NOW / 1000 + 3600, metadata: { parent_link_id: "link-1", user_id: USER } })),
      studentHasPaidAccess: vi.fn(async () => true),
    });
    expect(await startParentCheckout(d, input)).toEqual({ kind: "unavailable", reason: "has_plan" });
    expect(d.expireSession).toHaveBeenCalledWith("cs_test_old");
  });

  it("keeps the reservation when Stripe may have created a session it didn't return", async () => {
    const d = deps({ createSession: vi.fn(async () => { throw new Error("timeout"); }) });
    await expect(startParentCheckout(d, input)).rejects.toThrow("timeout");
    expect(d.release).not.toHaveBeenCalled();
  });

  it("refuses a link whose stored plan is malformed", async () => {
    const d = deps({ findLink: vi.fn(async () => openLink({ product_id: "lifetime_all_access" })) });
    expect(await startParentCheckout(d, input)).toEqual({ kind: "unavailable", reason: "billing" });
    expect(d.reserve).not.toHaveBeenCalled();
  });

  describe("exam pass links", () => {
    const passLink = (overrides: Partial<ParentLinkRow> = {}) => openLink({ product_id: "exam_pass_banks", billing_interval: "one_time", selected_bank_ids: ["ib-hl", "ib-physics-hl"], pass_session: "may-jun-2027", ...overrides });

    it("opens the same one-time pass checkout the student would, on their customer, tagged with the link", async () => {
      const d = deps({ findLink: vi.fn(async () => passLink()) });
      expect(await startParentCheckout(d, input)).toEqual({ kind: "redirect", url: "https://checkout.stripe.com/c/pay/cs_test_new" });
      expect(d.price).not.toHaveBeenCalled();
      const [params, key] = vi.mocked(d.createSession).mock.calls[0];
      expect(key).toBe("pastpaperprep-parent-checkout-intent-1");
      // Dec 5 2026 → 30 June 2027 is 7 months: 7 × $9 for two banks.
      expect(examPassTotalCents(2, 7)).toBe(6300);
      expect(params).toMatchObject({
        mode: "payment",
        customer: "cus_kid",
        client_reference_id: USER,
        success_url: `https://pastpaperprep.com/pay/${input.token}?paid=1`,
        cancel_url: `https://pastpaperprep.com/pay/${input.token}`,
        expires_at: sessionExpiry("2026-12-11T10:00:00Z", NOW),
        line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: 6300 } }],
        metadata: { user_id: USER, purchase_type: "exam_pass", product_id: "exam_pass_banks", pass_session: "may-jun-2027", pass_months: "7", selected_bank_ids: JSON.stringify(["ib-hl", "ib-physics-hl"]), billing_intent_id: "intent-1", parent_link_id: "link-1" },
        payment_intent_data: { metadata: { purchase_type: "exam_pass", parent_link_id: "link-1", billing_intent_id: "intent-1" } },
      });
      expect(params).not.toHaveProperty("subscription_data");
      expect(params).not.toHaveProperty("allow_promotion_codes");
      expect(d.release).toHaveBeenCalledWith(USER, "intent-1");
    });

    const openPassSession = (amount: number, months: string, status: "open" | "expired" | "complete" = "open") => ({
      id: "cs_test_old", status, url: status === "open" ? "https://checkout.stripe.com/old" : null, expires_at: NOW / 1000 + 3600, amount_total: amount,
      metadata: { parent_link_id: "link-1", user_id: USER, pass_months: months },
    });

    it("resumes the link's pass session only while it still charges today's price", async () => {
      const d = deps({ findLink: vi.fn(async () => passLink({ checkout_session_id: "cs_test_old" })), retrieveSession: vi.fn(async () => openPassSession(6300, "7")) });
      expect(await startParentCheckout(d, input)).toEqual({ kind: "redirect", url: "https://checkout.stripe.com/old" });
      expect(d.expireSession).not.toHaveBeenCalled();
      expect(d.createSession).not.toHaveBeenCalled();
    });

    it("replaces a pass session priced in an earlier month, so Checkout matches the pay page", async () => {
      // Made in November for 8 months ($72); today the page shows 7 months ($63).
      const retrieveSession = vi.fn().mockResolvedValueOnce(openPassSession(7200, "8")).mockResolvedValueOnce(openPassSession(7200, "8", "expired"));
      const d = deps({ findLink: vi.fn(async () => passLink({ checkout_session_id: "cs_test_old" })), retrieveSession });
      expect(await startParentCheckout(d, input)).toEqual({ kind: "redirect", url: "https://checkout.stripe.com/c/pay/cs_test_new" });
      expect(d.expireSession).toHaveBeenCalledWith("cs_test_old");
      const [params] = vi.mocked(d.createSession).mock.calls[0];
      expect(params).toMatchObject({ line_items: [{ price_data: { unit_amount: 6300 } }], metadata: { pass_months: "7" } });
    });

    it("never opens a second checkout when the old pass session was paid or won't expire", async () => {
      const paidMeanwhile = deps({
        findLink: vi.fn(async () => passLink({ checkout_session_id: "cs_test_old" })),
        retrieveSession: vi.fn().mockResolvedValueOnce(openPassSession(7200, "8")).mockResolvedValueOnce(openPassSession(7200, "8", "complete")),
      });
      expect(await startParentCheckout(paidMeanwhile, input)).toEqual({ kind: "settling" });
      const stuck = deps({ findLink: vi.fn(async () => passLink({ checkout_session_id: "cs_test_old" })), retrieveSession: vi.fn(async () => openPassSession(7200, "8")) });
      expect(await startParentCheckout(stuck, input)).toEqual({ kind: "unavailable", reason: "busy" });
      for (const d of [paidMeanwhile, stuck]) {
        expect(d.reserve).not.toHaveBeenCalled();
        expect(d.createSession).not.toHaveBeenCalled();
      }
    });

    it("replaces a pass session once its exam session is off sale, then says so", async () => {
      const d = deps({
        findLink: vi.fn(async () => passLink({ checkout_session_id: "cs_test_old" })),
        retrieveSession: vi.fn().mockResolvedValueOnce(openPassSession(6300, "7")).mockResolvedValueOnce(openPassSession(6300, "7", "expired")),
        pass: vi.fn((snapshot) => parentPass(snapshot, new Date("2027-06-20T00:00:00Z"))),
      });
      expect(await startParentCheckout(d, input)).toEqual({ kind: "unavailable", reason: "pass_closed" });
      expect(d.expireSession).toHaveBeenCalledWith("cs_test_old");
      expect(d.createSession).not.toHaveBeenCalled();
    });

    it("an All Access pass has no bank list", async () => {
      const d = deps({ findLink: vi.fn(async () => passLink({ product_id: "exam_pass_all", selected_bank_ids: [] })) });
      await startParentCheckout(d, input);
      const [params] = vi.mocked(d.createSession).mock.calls[0];
      expect((params as { metadata: Record<string, string> }).metadata).toMatchObject({ product_id: "exam_pass_all" });
      expect((params as { metadata: Record<string, string> }).metadata).not.toHaveProperty("selected_bank_ids");
    });

    it("once the session is off sale, says so before reserving anything", async () => {
      const d = deps({ findLink: vi.fn(async () => passLink()), pass: vi.fn((snapshot) => parentPass(snapshot, new Date("2027-06-20T00:00:00Z"))) });
      expect(await startParentCheckout(d, input)).toEqual({ kind: "unavailable", reason: "pass_closed" });
      expect(d.reserve).not.toHaveBeenCalled();
      expect(d.createSession).not.toHaveBeenCalled();
    });

    it("reads only whole pass links", () => {
      expect(snapshotOf(passLink())).toEqual({ productId: "exam_pass_banks", interval: "one_time", passSession: "may-jun-2027", selectedBankIds: ["ib-hl", "ib-physics-hl"] });
      expect(snapshotOf(passLink({ pass_session: null }))).toBeNull();
      expect(snapshotOf(passLink({ pass_session: "june-2027" }))).toBeNull();
      expect(snapshotOf(passLink({ selected_bank_ids: [] }))).toBeNull();
      expect(snapshotOf(passLink({ product_id: "exam_pass_all" }))).toBeNull();
      expect(snapshotOf(passLink({ product_id: "bundle_all" }))).toBeNull();
    });
  });
});
