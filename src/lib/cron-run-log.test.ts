import { beforeEach, describe, expect, it, vi } from "vitest";

const serverLog = vi.fn();
vi.mock("@/lib/server-logs", () => ({ serverLog: (...args: unknown[]) => serverLog(...args) }));
import { logCronCrash, logCronOff, logCronPreflightFailed, logCronRun } from "@/lib/cron-run-log";
import { safeFailureCode } from "@/lib/safe-failure-code";

beforeEach(() => serverLog.mockReset());

describe("safeFailureCode", () => {
  it("keeps SQLSTATE, PostgREST and Stripe codes and drops everything else", () => {
    expect(safeFailureCode({ code: "42501", message: "permission denied for table entitlements" })).toBe("42501");
    expect(safeFailureCode({ code: "PGRST303" })).toBe("PGRST303");
    expect(safeFailureCode({ type: "StripeConnectionError" })).toBe("StripeConnectionError");
    expect(safeFailureCode({ code: "student@example.com" })).toBe("other");
    expect(safeFailureCode(new Error("boom"))).toBe("other");
    expect(safeFailureCode(null)).toBe("other");
  });
});

describe("logCronRun", () => {
  it("a run where every due student failed is an error, with counts and codes", () => {
    logCronRun("access_end_reminders", { dryRun: true, scanned: 8, counts: { lookup_failed: 2 } }, ["42501", "42501"]);
    expect(serverLog).toHaveBeenCalledWith("error", "cron_run", {
      job: "access_end_reminders", status: "dry_run", dry_run: true, scanned: 8, n_lookup_failed: 2, failed: 2, failure_codes: "42501",
    });
  });

  it("a clean run is info", () => {
    logCronRun("parent_updates", { dryRun: false, scanned: 3, counts: { sent: 2, not_due: 1 } });
    expect(serverLog).toHaveBeenCalledWith("info", "cron_run", { job: "parent_updates", status: "ran", dry_run: false, scanned: 3, n_sent: 2, n_not_due: 1, failed: 0 });
  });

  it("a crash is an error with only a safe code", () => {
    logCronCrash("parent_updates", Object.assign(new Error("secret text"), { code: "57014" }));
    expect(serverLog).toHaveBeenCalledWith("error", "cron_run", { job: "parent_updates", status: "crashed", crashed: true, failure_codes: "57014" });
  });

  it("off is info; a setup problem is an error with a fixed reason", () => {
    logCronOff("parent_updates");
    logCronPreflightFailed("access_end_reminders", "email_not_configured");
    expect(serverLog.mock.calls).toEqual([
      ["info", "cron_run", { job: "parent_updates", status: "off" }],
      ["error", "cron_run", { job: "access_end_reminders", status: "preflight_failed", reason: "email_not_configured" }],
    ]);
  });
});
