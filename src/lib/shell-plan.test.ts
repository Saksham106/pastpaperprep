import { afterEach, describe, expect, it, vi } from "vitest";
import type { PricingEntitlementRow } from "@/lib/pricing-account";
import { shellPlanEditable } from "@/lib/shell-plan";

const row = (productId: string, source: string, extra: Partial<PricingEntitlementRow> = {}) =>
  ({ productId, source, status: "active", startsAt: "2026-01-01T00:00:00Z", expiresAt: null, ...extra }) as unknown as PricingEntitlementRow;
const later = "2099-01-01T00:00:00Z";

// The review's dead ends: "Add a subject" must only show where /pricing's plan editor opens.
afterEach(() => { vi.useRealTimers(); });

describe("shellPlanEditable", () => {
  it("is true for a billed subscription", () => {
    expect(shellPlanEditable([row("bank_igcse", "stripe")])).toBe(true);
    expect(shellPlanEditable([row("bundle_custom", "stripe", { selectedBankIds: ["igcse", "ib-hl"] })])).toBe(true);
  });

  it("is false for grants and one-time access", () => {
    expect(shellPlanEditable([])).toBe(false);
    expect(shellPlanEditable([row("bank_igcse", "manual")])).toBe(false);
    expect(shellPlanEditable([row("bundle_all", "manual")])).toBe(false);
    expect(shellPlanEditable([row("exam_pass_banks", "stripe", { selectedBankIds: ["igcse"], expiresAt: later })])).toBe(false);
    expect(shellPlanEditable([row("lifetime_all_access", "stripe")])).toBe(false);
  });

  it("is \"pass\" for an exam pass whose session is still on sale, so it can take more subjects", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-04T12:00:00Z"));
    const pass = (extra: Partial<PricingEntitlementRow> = {}) => row("exam_pass_banks", "stripe", { selectedBankIds: ["igcse"], startsAt: "2026-12-01T00:00:00Z", expiresAt: "2027-06-30T23:59:59+00:00", ...extra });
    expect(shellPlanEditable([pass()])).toBe("pass");
    expect(shellPlanEditable([row("exam_pass_all", "stripe", { expiresAt: "2027-06-30T23:59:59+00:00" })])).toBe(false);
    vi.setSystemTime(new Date("2027-06-16T00:00:00Z"));
    expect(shellPlanEditable([pass()])).toBe(false);
  });

  it("follows the subscription when a grant sits beside it", () => {
    expect(shellPlanEditable([row("bank_igcse", "stripe"), row("bank_ib_hl", "manual")])).toBe(true);
  });
});
