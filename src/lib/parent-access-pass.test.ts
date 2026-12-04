import { describe, expect, it, vi } from "vitest";
import { canExportPdf, hasBankAccess, type AccessEntitlement } from "@/lib/access";
import { fetchPracticeAccess, passEntitlement, readPass, withoutPass } from "@/lib/parent-access-pass";

const fetchAccess = vi.fn();
vi.mock("@/lib/custom-bundle-access", () => ({ fetchAccessEntitlements: (...args: unknown[]) => fetchAccess(...args) }));

const NOW = Date.parse("2026-12-05T10:00:00Z");
const row = (overrides = {}) => ({ product_id: "bundle_custom", selected_bank_ids: ["ib-hl", "ib-sl"], starts_at: "2026-12-04T10:00:00Z", expires_at: "2026-12-07T10:00:00Z", revoked_at: null, ...overrides });
const client = (data: unknown, error: unknown = null) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data, error }) }) }) }) });

describe("parent practice pass", () => {
  it("opens the plan's banks until it expires or is revoked", () => {
    const pass = passEntitlement(row(), NOW)!;
    expect(pass.source).toBe("parent_pass");
    expect(hasBankAccess("ib-hl", [pass], new Date(NOW))).toBe(true);
    expect(hasBankAccess("ib-physics-hl", [pass], new Date(NOW))).toBe(false);
    expect(passEntitlement(row({ expires_at: "2026-12-05T09:59:00Z" }), NOW)).toBeNull();
    expect(passEntitlement(row({ revoked_at: "2026-12-05T09:00:00Z" }), NOW)).toBeNull();
    expect(passEntitlement(row({ product_id: "lifetime_all_access" }), NOW)).toBeNull();
  });

  it("never counts for PDF export", () => {
    const pass = passEntitlement(row({ product_id: "bundle_all", selected_bank_ids: [] }), Date.now() - 1000)!;
    const paid: AccessEntitlement = { productId: "bank_ib_sl", status: "active", startsAt: "2026-01-01T00:00:00Z", expiresAt: null };
    const rows = [paid, pass];
    expect(withoutPass(rows)).toEqual([paid]);
    expect(canExportPdf("ib-hl", withoutPass(rows))).toBe(false);
  });

  it("a failed pass read is just no pass", async () => {
    expect(await readPass(client(null, { code: "42501" }), "u")).toBeNull();
    expect(await readPass({ from: () => { throw new Error("boom"); } }, "u")).toBeNull();
  });

  it("merges a live pass into practice access, and leaves entitlement errors alone", async () => {
    fetchAccess.mockResolvedValueOnce({ rows: [], error: null });
    const merged = await fetchPracticeAccess(client(row({ expires_at: new Date(Date.now() + 3_600_000).toISOString() })), "u");
    expect(merged.rows).toHaveLength(1);
    const failure = new Error("read failed");
    fetchAccess.mockResolvedValueOnce({ rows: [], error: failure });
    expect(await fetchPracticeAccess(client(row()), "u")).toEqual({ rows: [], error: failure });
  });
});
