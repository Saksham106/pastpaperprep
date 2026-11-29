import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./pause/route";

const NOW = Date.parse("2026-11-26T12:00:00Z");
const PERIOD_END = Date.parse("2026-12-26T00:00:00Z") / 1000;
const m = vi.hoisted(() => ({ getUser: vi.fn(), rpc: vi.fn(), reserve: vi.fn(), release: vi.fn(), listSubs: vi.fn(), listSessions: vi.fn(), listInvoices: vi.fn(), listPaid: vi.fn(), retrieveInvoice: vi.fn(), charge: vi.fn(), update: vi.fn(), retrieve: vi.fn(), subscription: null as unknown as Record<string, unknown> & { metadata: Record<string, string>; items: { data: Record<string, unknown>[] } } }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: m.getUser } }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: m.rpc }) }));
vi.mock("node:crypto", async (importOriginal) => ({ ...(await importOriginal<typeof import("node:crypto")>()), randomUUID: () => "intent_1" }));
vi.mock("@/lib/stripe-config", () => ({ isStripeBillingEnabled: () => true, getStripeConfig: () => ({ secretKey: "sk_test_fake" }) }));
vi.mock("@/lib/stripe", () => ({ createStripeClient: () => ({ subscriptions: { list: m.listSubs, update: m.update, retrieve: m.retrieve }, checkout: { sessions: { list: m.listSessions } }, invoices: { list: (params: { status?: string }) => params.status === "paid" ? m.listPaid(params) : m.listInvoices(params), retrieve: m.retrieveInvoice },
  invoicePayments: { list: async () => ({ data: [{ status: "paid", payment: { type: "payment_intent", payment_intent: "pi_r" } }] }) },
  paymentIntents: { retrieve: async () => ({ status: "succeeded", latest_charge: { refunded: false, amount_refunded: 0, disputed: false } }) } }) }));
// The flexible-mode charge has its own unit tests; the route's proof check (verifyCurrentPeriodPaid) stays real.
vi.mock("@/lib/pause-resume-charge", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/pause-resume-charge")>()), chargeAndResumeFlexible: m.charge }));
import { ResumePaymentDeclined, ResumeRefunded, ResumeUnavailable, ResumeUnresolved } from "@/lib/pause-resume-charge";
const req = (body: unknown, origin = "https://app.test") => new Request("https://app.test/api/billing/subscription/pause", { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) });
const sub = () => ({ id: "sub_1", customer: "cus_1", status: "active", billing_mode: { type: "classic" }, collection_method: "charge_automatically", billing_cycle_anchor: Date.parse("2026-08-26T00:00:00Z") / 1000, metadata: { user_id: "user_1", product_id: "bank_igcse" } as Record<string, string>, pending_update: null, schedule: null, pause_collection: null as unknown, cancel_at: null, cancel_at_period_end: false, items: { data: [{ id: "si_1", quantity: 1, current_period_start: PERIOD_END - 30 * 86400, current_period_end: PERIOD_END, price: { id: "price_single_m", billing_scheme: "per_unit", unit_amount: 600, currency: "usd", recurring: { interval: "month", interval_count: 1 } } }] as Record<string, unknown>[] } });
const pausedMeta = { pause_access_until: "2026-12-26T00:00:00.000Z", pause_resumes_at: "2027-01-26T00:00:00.000Z" };

beforeEach(() => {
  vi.clearAllMocks(); vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.stubEnv("STRIPE_PLAN_EDITOR_ENABLED", "true"); vi.stubEnv("STRIPE_PAUSE_ENABLED", "true");
  m.subscription = sub() as typeof m.subscription; m.update.mockReset().mockResolvedValue({}); m.retrieve.mockReset(); m.listPaid.mockReset().mockResolvedValue({ data: [], has_more: false });
  m.getUser.mockResolvedValue({ data: { user: { id: "user_1" } } });
  m.rpc.mockImplementation(async (name: string) => name === "get_stripe_customer_id" ? { data: "cus_1", error: null } : name === "reserve_billing_checkout" ? { data: m.reserve(), error: null } : name === "release_billing_checkout" ? { data: m.release(), error: null } : { data: true, error: null });
  m.reserve.mockReturnValue(true); m.release.mockReturnValue(true);
  m.listSubs.mockImplementation(async () => ({ data: [m.subscription], has_more: false }));
  m.listSessions.mockResolvedValue({ data: [], has_more: false }); m.listInvoices.mockResolvedValue({ data: [], has_more: false });
});

describe("pause route", () => {
  it("blocks new bookings until the release flag is set, before any billing call", async () => {
    vi.stubEnv("STRIPE_PAUSE_ENABLED", "false");
    expect((await POST(req({ intent: "pause", months: 1 }))).status).toBe(404);
    expect(m.rpc).not.toHaveBeenCalled();
  });
  it("still lets an already-paused student undo while new bookings are off", async () => {
    vi.stubEnv("STRIPE_PAUSE_ENABLED", "false");
    m.subscription.pause_collection = { behavior: "void" }; m.subscription.metadata = { ...m.subscription.metadata, ...pausedMeta };
    m.retrieve.mockImplementation(async () => ({ ...m.subscription, pause_collection: null, metadata: { user_id: "user_1", product_id: "bank_igcse" } }));
    expect((await POST(req({ intent: "undo" }))).status).toBe(200);
  });
  it("rejects bad input before any billing call", async () => {
    for (const body of [null, [], { intent: "pause", months: 4 }, { intent: "pause", months: "1" }, { intent: "undo", months: 1 }, { intent: "freeze" }]) expect((await POST(req(body))).status).toBe(400);
    expect((await POST(req({ intent: "pause", months: 1 }, "https://evil.test"))).status).toBe(403);
    expect(m.rpc).not.toHaveBeenCalled();
  });
  it("books a pause from the end of the paid period and reads it back", async () => {
    m.retrieve.mockImplementation(async () => ({ ...m.subscription, pause_collection: { behavior: "void", resumes_at: Date.parse("2027-01-25T00:00:00Z") / 1000 }, metadata: { ...m.subscription.metadata, ...pausedMeta } }));
    const r = await POST(req({ intent: "pause", months: 1 }));
    expect(r.status).toBe(200);
    expect(m.update).toHaveBeenCalledWith("sub_1", { pause_collection: { behavior: "void", resumes_at: Date.parse("2027-01-25T00:00:00Z") / 1000 }, metadata: pausedMeta }, expect.objectContaining({ idempotencyKey: "pastpaperprep-pause-intent_1" }));
    expect(await r.json()).toEqual({ status: "pause_scheduled", months: 1, accessUntil: "2026-12-26T00:00:00.000Z", resumesAt: "2027-01-26T00:00:00.000Z" });
    expect(m.release).toHaveBeenCalled();
  });
  it.each([
    ["an annual plan", () => { (m.subscription.items.data[0].price as { recurring: { interval: string } }).recurring.interval = "year"; }],
    ["a scheduled cancellation", () => { m.subscription.cancel_at_period_end = true; m.subscription.cancel_at = PERIOD_END; }],
    ["an existing pause", () => { m.subscription.pause_collection = { behavior: "void" }; m.subscription.metadata = { ...m.subscription.metadata, ...pausedMeta }; }],
  ])("refuses to pause %s without writing", async (_name, setup) => {
    setup();
    expect((await POST(req({ intent: "pause", months: 2 }))).status).toBe(409);
    expect(m.update).not.toHaveBeenCalled();
    expect(m.release).toHaveBeenCalled();
  });
  it("keeps the lease when the pause readback doesn't match", async () => {
    m.retrieve.mockImplementation(async () => m.subscription);
    expect((await POST(req({ intent: "pause", months: 1 }))).status).toBe(503);
    expect(m.release).not.toHaveBeenCalled();
  });
  it("undoes a booked pause while the paid period lasts", async () => {
    m.subscription.pause_collection = { behavior: "void" }; m.subscription.metadata = { ...m.subscription.metadata, ...pausedMeta };
    m.retrieve.mockImplementation(async () => ({ ...m.subscription, pause_collection: null, metadata: { user_id: "user_1", product_id: "bank_igcse" } }));
    expect((await POST(req({ intent: "undo" }))).status).toBe(200);
    expect(m.update).toHaveBeenCalledWith("sub_1", { pause_collection: "", metadata: { pause_access_until: "", pause_resumes_at: "" } }, expect.any(Object));
  });
  describe("once the pause has started", () => {
    const VOIDED_END = Date.parse("2027-01-26T00:00:00Z") / 1000;
    beforeEach(() => {
      vi.setSystemTime(Date.parse("2027-01-05T10:00:00Z"));
      m.subscription.pause_collection = { behavior: "void" }; m.subscription.metadata = { ...m.subscription.metadata, ...pausedMeta };
      m.subscription.items.data[0].current_period_start = PERIOD_END; m.subscription.items.data[0].current_period_end = VOIDED_END;
    });
    it("refuses undo and points to resume instead", async () => {
      const r = await POST(req({ intent: "undo" }));
      expect(r.status).toBe(409); expect((await r.json()).error).toMatch(/Resume now/);
    });
    const now = Date.parse("2027-01-05T10:00:00Z") / 1000;
    const resumed = () => ({ ...m.subscription, pause_collection: null, items: { data: [{ ...m.subscription.items.data[0], current_period_start: now, current_period_end: now + 31 * 86400 }] } });
    const paidFor = (start: number, end: number) => ({ data: [{ id: "in_r", status: "paid", customer: "cus_1", amount_due: 600, amount_paid: 600, parent: { type: "subscription_details", subscription_details: { subscription: "sub_1" } },
      lines: { has_more: false, data: [{ amount: 600, quantity: 1, period: { start, end }, pricing: { type: "price_details", price_details: { price: "price_single_m" } }, parent: { type: "subscription_item_details", subscription_item_details: { subscription: "sub_1", subscription_item: "si_1", proration: false } } }] } }], has_more: false });
    it("restarts billing today at full price, only if the payment succeeds, and moves the resume marker", async () => {
      m.retrieve.mockImplementation(async () => resumed());
      m.listPaid.mockResolvedValue(paidFor(now, now + 31 * 86400));
      const r = await POST(req({ intent: "resume_now" }));
      expect(r.status).toBe(200);
      expect(m.update).toHaveBeenCalledWith("sub_1", { pause_collection: "", billing_cycle_anchor: "now", proration_behavior: "none", payment_behavior: "error_if_incomplete", metadata: { pause_resumes_at: new Date((now - 60) * 1000 + 86_400_000).toISOString() } }, expect.objectContaining({ idempotencyKey: "pastpaperprep-pause-resume-intent_1" }));
      expect((await r.json()).status).toBe("resumed");
      expect(m.release).toHaveBeenCalled();
    });
    describe("on flexible billing (every live plan)", () => {
      const nowS = Date.parse("2027-01-05T10:00:00Z") / 1000;
      beforeEach(() => { m.subscription.billing_mode = { type: "flexible" }; m.charge.mockReset().mockResolvedValue({ invoiceId: "in_resume" }); });
      it("charges the full month on its own invoice, then grants access from that invoice's proof", async () => {
        // Jan 5 → Feb 5: exactly one billing month from the restart; the marker is written with the restart.
        m.retrieve.mockImplementation(async () => ({ ...m.subscription, pause_collection: null,
          metadata: { ...m.subscription.metadata, pause_resume_invoice: "in_resume", pause_resumes_at: new Date(nowS * 1000 - 60_000 + 86_400_000).toISOString() },
          items: { data: [{ ...m.subscription.items.data[0], current_period_start: nowS, current_period_end: nowS + 31 * 86400 }] } }));
        m.retrieveInvoice.mockResolvedValue({ id: "in_resume", status: "paid", customer: "cus_1", currency: "usd", amount_paid: 600, status_transitions: { paid_at: nowS - 5 },
          metadata: { purpose: "pause_resume", subscription_id: "sub_1", expected_amount: "600", currency: "usd", subscription_item: "si_1", price_id: "price_single_m", quantity: "1" } });
        const r = await POST(req({ intent: "resume_now" }));
        expect(r.status).toBe(200);
        expect(m.charge).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ id: "sub_1" }), expect.objectContaining({ amountCents: 600, currency: "usd", intentId: "intent_1" }));
        expect(m.update).not.toHaveBeenCalled();
        expect(m.release).toHaveBeenCalled();
      });
      it("keeps the lease when the resume can't be proven paid", async () => {
        m.retrieve.mockImplementation(async () => ({ ...m.subscription, pause_collection: null, metadata: { ...m.subscription.metadata, pause_resume_invoice: "in_resume" },
          items: { data: [{ ...m.subscription.items.data[0], current_period_start: nowS, current_period_end: nowS + 31 * 86400 }] } }));
        m.retrieveInvoice.mockResolvedValue({ id: "in_resume", status: "void", customer: "cus_1", amount_paid: 0, status_transitions: { paid_at: null }, metadata: { purpose: "pause_resume", subscription_id: "sub_1", expected_amount: "600" } });
        expect((await POST(req({ intent: "resume_now" }))).status).toBe(503);
        expect(m.release).not.toHaveBeenCalled();
      });
      it("tells the student when the card is declined, with nothing changed", async () => {
        m.charge.mockRejectedValue(new ResumePaymentDeclined("declined"));
        const r = await POST(req({ intent: "resume_now" }));
        expect(r.status).toBe(402); expect(m.retrieve).not.toHaveBeenCalled(); expect(m.release).toHaveBeenCalled();
      });
      it("sends discounted plans to email instead of charging the base price", async () => {
        (m.subscription as Record<string, unknown>).discounts = ["di_1"];
        expect((await POST(req({ intent: "resume_now" }))).status).toBe(409);
        expect(m.charge).not.toHaveBeenCalled(); expect(m.release).toHaveBeenCalled();
      });
      it("reports an unconfirmed payment as pending (no second charge on retry), releasing the lock", async () => {
        m.charge.mockRejectedValue(new ResumeUnresolved("unconfirmed"));
        const r = await POST(req({ intent: "resume_now" }));
        expect(r.status).toBe(503); expect((await r.json()).error).toMatch(/won't be charged twice/);
        expect(m.release).toHaveBeenCalled();
      });
      it("tells the student a failed resume was refunded", async () => {
        m.charge.mockRejectedValue(new ResumeRefunded("refunded"));
        const r = await POST(req({ intent: "resume_now" }));
        expect(r.status).toBe(409); expect((await r.json()).error).toMatch(/refunded/);
      });
      it("sends plans without a saved card to email, releasing the lock", async () => {
        m.charge.mockRejectedValue(new ResumeUnavailable("no card"));
        const r = await POST(req({ intent: "resume_now" }));
        expect(r.status).toBe(409); expect(m.release).toHaveBeenCalled();
      });
    });
    it("refuses early resume in an unknown billing mode before any write", async () => {
      m.subscription.billing_mode = { type: "something_new" };
      expect((await POST(req({ intent: "resume_now" }))).status).toBe(409);
      expect(m.update).not.toHaveBeenCalled(); expect(m.charge).not.toHaveBeenCalled();
    });
    it("tells the student when the card is declined and changes nothing", async () => {
      m.update.mockRejectedValue(Object.assign(new Error("declined"), { type: "StripeCardError" }));
      const r = await POST(req({ intent: "resume_now" }));
      expect(r.status).toBe(402); expect(m.retrieve).not.toHaveBeenCalled(); expect(m.release).toHaveBeenCalled();
    });
    it("keeps the lease when only an earlier period was paid", async () => {
      m.retrieve.mockImplementation(async () => resumed());
      m.listPaid.mockResolvedValue(paidFor(PERIOD_END - 30 * 86400, PERIOD_END));
      expect((await POST(req({ intent: "resume_now" }))).status).toBe(503);
      expect(m.release).not.toHaveBeenCalled();
    });
    it("refuses early resume for invoiced (send_invoice) plans before any write", async () => {
      (m.subscription as Record<string, unknown>).collection_method = "send_invoice";
      expect((await POST(req({ intent: "resume_now" }))).status).toBe(409);
      expect(m.update).not.toHaveBeenCalled();
    });
    it("keeps the lease if Stripe didn't start a paid period", async () => {
      m.retrieve.mockImplementation(async () => ({ ...m.subscription, pause_collection: null }));
      expect((await POST(req({ intent: "resume_now" }))).status).toBe(503);
      expect(m.release).not.toHaveBeenCalled();
    });
  });
});
