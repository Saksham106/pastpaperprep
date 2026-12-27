import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createClient, getClaims, maybeSingle, fetchAccessEntitlements } = vi.hoisted(() => ({
  createClient: vi.fn(), getClaims: vi.fn(), maybeSingle: vi.fn(), fetchAccessEntitlements: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/custom-bundle-access", () => ({ fetchAccessEntitlements }));
vi.mock("@/lib/question-loader", () => ({ loadBankQuestions: vi.fn() }));
import { GET } from "./route";

const row = { id: "w1", bank_slug: "ib-sl", title: "T", question_ids: ["q1"], content_mode: "questions", revision: 1, created_at: "c", updated_at: "u" };
const activeRows = [{ productId: "bundle_all", status: "active", startsAt: "2026-01-01T00:00:00Z", expiresAt: null }];
const ctx = { params: Promise.resolve({ id: "w1" }) };
const get = () => GET(new Request("https://example.test"), ctx);
const delayed = <T,>(ms: number, value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));
const never = () => new Promise<never>(() => {});

let unhandled: unknown[] = [];
const onUnhandled = (reason: unknown) => { unhandled.push(reason); };

beforeEach(() => {
  vi.clearAllMocks();
  unhandled = [];
  process.on("unhandledRejection", onUnhandled);
  const q: Record<string, unknown> = { select: () => q, eq: () => q, maybeSingle };
  getClaims.mockResolvedValue({ data: { claims: { sub: "user-id" } } });
  createClient.mockResolvedValue({ auth: { getClaims }, from: () => q });
  maybeSingle.mockResolvedValue({ data: row, error: null });
  fetchAccessEntitlements.mockResolvedValue({ rows: activeRows, error: null });
});
afterEach(() => { process.off("unhandledRejection", onUnhandled); vi.useRealTimers(); });

describe("GET /api/worksheets/[id] overlaps the worksheet and access reads", () => {
  it("starts both reads before either resolves", async () => {
    let releaseWorksheet!: (v: unknown) => void;
    let releaseAccess!: (v: unknown) => void;
    maybeSingle.mockReturnValue(new Promise((r) => { releaseWorksheet = r; }));
    fetchAccessEntitlements.mockReturnValue(new Promise((r) => { releaseAccess = r; }));
    const pending = get();
    await vi.waitFor(() => { expect(maybeSingle).toHaveBeenCalled(); expect(fetchAccessEntitlements).toHaveBeenCalled(); });
    releaseWorksheet({ data: row, error: null });
    releaseAccess({ rows: activeRows, error: null });
    expect((await pending).status).toBe(200);
  });

  it("waits one read, not two: 300 ms worksheet plus 200 ms access finishes at 300 ms", async () => {
    vi.useFakeTimers();
    maybeSingle.mockImplementation(() => delayed(300, { data: row, error: null }));
    fetchAccessEntitlements.mockImplementation(() => delayed(200, { rows: activeRows, error: null }));
    let status = 0;
    const started = Date.now();
    const pending = get().then((r) => { status = r.status; });
    await vi.advanceTimersByTimeAsync(300);
    expect(status).toBe(200); // sequential reads would still be waiting (500 ms)
    expect(Date.now() - started).toBe(300);
    await pending;
  });

  it("returns 404 for a missing worksheet even when access never settles", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    fetchAccessEntitlements.mockImplementation(never);
    expect((await get()).status).toBe(404);
  });

  it("returns 404 for a missing worksheet when access rejects, with no unhandled rejection", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    fetchAccessEntitlements.mockRejectedValue(new Error("boom"));
    expect((await get()).status).toBe(404);
    await new Promise((r) => setTimeout(r, 20));
    expect(unhandled).toEqual([]);
  });

  it("returns 503 for a worksheet read error even when access is slow or failing", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { code: "x" } });
    fetchAccessEntitlements.mockRejectedValue(new Error("boom"));
    expect((await get()).status).toBe(503);
    fetchAccessEntitlements.mockImplementation(never);
    expect((await get()).status).toBe(503);
    await new Promise((r) => setTimeout(r, 20));
    expect(unhandled).toEqual([]);
  });

  it("still returns 403 for a lapsed bank", async () => {
    fetchAccessEntitlements.mockResolvedValue({ rows: [], error: null });
    expect((await get()).status).toBe(403);
  });

  it("still returns 503 when access cannot be verified", async () => {
    fetchAccessEntitlements.mockResolvedValue({ rows: [], error: new Error("down") });
    expect((await get()).status).toBe(503);
  });

  it("does not start the reads for an unauthenticated request", async () => {
    getClaims.mockResolvedValue({ data: { claims: {} } });
    expect((await get()).status).toBe(401);
    expect(maybeSingle).not.toHaveBeenCalled();
    expect(fetchAccessEntitlements).not.toHaveBeenCalled();
  });
});
