import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const run = vi.fn();
const serverLog = vi.fn();
let billingEnabled = true;
vi.mock("@/lib/server-logs", () => ({ serverLog: (...args: unknown[]) => serverLog(...args) }));
vi.mock("@/lib/payment-reminder-job", () => ({ runPaymentReminders: (...args: unknown[]) => run(...args) }));
vi.mock("@/lib/stripe", () => ({ createStripeClient: vi.fn(() => ({})) }));
vi.mock("@/lib/stripe-customer-subscriptions", () => ({ listCustomerSubscriptions: vi.fn() }));
vi.mock("@/lib/stripe-config", () => ({ isStripeBillingEnabled: () => billingEnabled, getStripeConfig: () => ({ secretKey: "sk_test_x", siteUrl: "https://pastpaperprep.com" }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({})) }));
import { GET } from "@/app/api/cron/payment-reminders/route";

const SECRET = "a-long-random-cron-secret";
const request = (query = "", auth: string | null = `Bearer ${SECRET}`) =>
  new Request(`https://pastpaperprep.com/api/cron/payment-reminders${query}`, { headers: auth ? { authorization: auth } : {} });

beforeEach(() => {
  run.mockReset();
  serverLog.mockReset();
  billingEnabled = true;
  run.mockResolvedValue({ dryRun: true, scanned: 0, notDue: 0, rows: [], counts: {} });
  vi.stubEnv("CRON_SECRET", SECRET);
  vi.stubEnv("PAYMENT_REMINDER_MODE", "send");
  vi.stubEnv("RESEND_API_KEY", "re_test_key");
  vi.stubEnv("ACCESS_END_REMINDER_FROM", "PastPaperPrep <hello@pastpaperprep.com>");
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/cron/payment-reminders", () => {
  it("refuses without the exact cron secret", async () => {
    for (const auth of [null, "Bearer wrong", SECRET]) expect((await GET(request("", auth))).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "short");
    expect((await GET(request("", "Bearer short"))).status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });

  it("is off by default, and logs that it was off", async () => {
    vi.stubEnv("PAYMENT_REMINDER_MODE", "");
    expect(await (await GET(request())).json()).toEqual({ status: "off" });
    expect(run).not.toHaveBeenCalled();
    expect(serverLog).toHaveBeenCalledWith("info", "cron_run", { job: "payment_reminders", status: "off" });
  });

  it("dry_run mode and ?dry_run=1 never send", async () => {
    vi.stubEnv("PAYMENT_REMINDER_MODE", "dry_run");
    await GET(request());
    vi.stubEnv("PAYMENT_REMINDER_MODE", "send");
    await GET(request("?dry_run=1"));
    vi.stubEnv("PAYMENT_REMINDER_MODE", "");
    await GET(request("?dry_run=1"));
    expect(run.mock.calls.map(([, options]) => options.dryRun)).toEqual([true, true, true]);
  });

  it("sends in send mode, and refuses to send without email configured", async () => {
    await GET(request());
    expect(run).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ dryRun: false, siteUrl: "https://pastpaperprep.com" }));
    run.mockClear();
    vi.stubEnv("RESEND_API_KEY", "");
    expect((await GET(request())).status).toBe(503);
    expect(run).not.toHaveBeenCalled();
    expect(serverLog).toHaveBeenCalledWith("error", "cron_run", { job: "payment_reminders", status: "preflight_failed", reason: "email_not_configured" });
  });

  it("returns 503 and logs a crash when the run throws", async () => {
    run.mockRejectedValue(new Error("boom"));
    expect((await GET(request())).status).toBe(503);
    expect(serverLog).toHaveBeenCalledWith("error", "cron_run", expect.objectContaining({ job: "payment_reminders", status: "crashed" }));
  });
});
