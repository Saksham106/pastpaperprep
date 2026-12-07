import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const run = vi.fn();
const serverLog = vi.fn();
vi.mock("@/lib/parent-updates-job", () => ({ runParentUpdates: (...args: unknown[]) => run(...args) }));
vi.mock("@/lib/parent-updates-server", () => ({ liveParentUpdatesDeps: vi.fn(() => ({})), parentSiteUrl: () => "https://pastpaperprep.com" }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({})) }));
vi.mock("@/lib/server-logs", () => ({ serverLog: (...args: unknown[]) => serverLog(...args) }));
import { GET } from "@/app/api/cron/parent-updates/route";

const SECRET = "a-long-random-cron-secret";
const request = (query = "", auth: string | null = `Bearer ${SECRET}`) =>
  new Request(`https://pastpaperprep.com/api/cron/parent-updates${query}`, { headers: auth ? { authorization: auth } : {} });
const lines = () => serverLog.mock.calls.filter(([, event]) => event === "cron_run");

beforeEach(() => {
  run.mockReset();
  serverLog.mockReset();
  run.mockResolvedValue({ dryRun: false, scanned: 1, counts: { sent: 1 }, failures: [] });
  vi.stubEnv("CRON_SECRET", SECRET);
  vi.stubEnv("PARENT_UPDATES_MODE", "send");
  vi.stubEnv("RESEND_API_KEY", "re_test_key");
  vi.stubEnv("ACCESS_END_REMINDER_FROM", "PastPaperPrep <hello@pastpaperprep.com>");
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/cron/parent-updates writes exactly one cron_run line per authorised call", () => {
  it("none for an unauthorised call", async () => {
    expect((await GET(request("", "Bearer wrong"))).status).toBe(401);
    expect(lines()).toEqual([]);
  });

  it("off", async () => {
    vi.stubEnv("PARENT_UPDATES_MODE", "");
    expect(await (await GET(request())).json()).toEqual({ status: "off" });
    expect(lines()).toEqual([["info", "cron_run", { job: "parent_updates", status: "off" }]]);
    expect(run).not.toHaveBeenCalled();
  });

  it("preflight_failed when email isn't configured for a real send", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    expect((await GET(request())).status).toBe(503);
    expect(lines()).toEqual([["error", "cron_run", { job: "parent_updates", status: "preflight_failed", reason: "email_not_configured" }]]);
    expect(run).not.toHaveBeenCalled();
  });

  it("ran, carrying the job's safe failure codes", async () => {
    run.mockResolvedValue({ dryRun: false, scanned: 2, counts: { sent: 1, lookup_failed: 1 }, failures: ["42501"] });
    await GET(request());
    expect(lines()).toEqual([["error", "cron_run", expect.objectContaining({ job: "parent_updates", status: "ran", n_lookup_failed: 1, failed: 1, failure_codes: "42501" })]]);
  });

  it("dry_run", async () => {
    vi.stubEnv("PARENT_UPDATES_MODE", "dry_run");
    run.mockResolvedValue({ dryRun: true, scanned: 1, counts: { would_send: 1 }, failures: [] });
    await GET(request());
    expect(lines()).toEqual([["info", "cron_run", expect.objectContaining({ status: "dry_run" })]]);
  });

  it("crashed, with no error text in the response or the log", async () => {
    run.mockRejectedValue(new Error("parent p@example.com"));
    const response = await GET(request());
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("p@example.com");
    expect(lines()).toEqual([["error", "cron_run", { job: "parent_updates", status: "crashed", crashed: true, failure_codes: "other" }]]);
  });
});
