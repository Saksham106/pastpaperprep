import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClient, getClaims, from, rpc, loadBankAssetManifest } = vi.hoisted(() => ({ createClient: vi.fn(), getClaims: vi.fn(), from: vi.fn(), rpc: vi.fn(), loadBankAssetManifest: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/asset-manifest", () => ({ loadBankAssetManifest }));
import { POST } from "./route";

const ids = Array.from({ length: 60 }, (_, index) => `2017-may-p1-tz1-q${index + 1}`);
const parts = [ids.slice(0, 30), ids.slice(30)];
const operationId = "6f1c1a8e-3b7a-4c55-9a51-0d7c2a9b1e10";
const body = { bank: "ib-sl", name: " Mixed revision ", contentMode: "questions", operationId, parts };
const splitCalls = () => rpc.mock.calls.filter(([name]) => name === "save_worksheet_split");
const req = (value: unknown) => new Request("https://example.test/api/worksheets/split", { method: "POST", headers: { "content-type": "application/json" }, body: typeof value === "string" ? value : JSON.stringify(value) });
const row = (index: number, extra = {}) => ({ id: `w${index}`, user_id: "user-id", bank_slug: "ib-sl", title: `Mixed revision (${index} of 2)`, question_ids: parts[index - 1], content_mode: "questions", revision: 1, created_at: "c", updated_at: "u", split_operation_id: operationId, split_part: index, ...extra });

function setup({ userId = "user-id", entitlements = [{ product_id: "bundle_all", status: "active", starts_at: "2026-01-01T00:00:00Z", expires_at: null }], result = { data: [row(1), row(2)] as unknown, error: null as unknown } } = {}) {
  getClaims.mockResolvedValue({ data: { claims: userId ? { sub: userId } : {} } });
  from.mockImplementation(() => ({ select: () => ({ eq: () => Promise.resolve({ data: entitlements, error: null }) }) }));
  // The access read also uses rpc; only the split call gets the scripted result.
  rpc.mockImplementation(async (name: string) => name === "save_worksheet_split" ? result : { data: [], error: null });
  createClient.mockResolvedValue({ auth: { getClaims }, from, rpc });
  loadBankAssetManifest.mockResolvedValue(new Map(ids.map((id) => [id, {}])));
}

describe("POST /api/worksheets/split", () => {
  beforeEach(() => { vi.clearAllMocks(); setup(); });

  it("saves every part in one call with server-numbered titles and returns only public fields", async () => {
    const response = await POST(req(body));
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("private, no-store, max-age=0");
    expect(splitCalls()).toHaveLength(1);
    expect(rpc).toHaveBeenCalledWith("save_worksheet_split", {
      p_operation_id: operationId, p_bank_slug: "ib-sl", p_titles: ["Mixed revision (1 of 2)", "Mixed revision (2 of 2)"],
      p_parts: parts, p_content_mode: "questions", p_source_id: null, p_source_revision: null,
    });
    const { worksheets } = await response.json();
    expect(worksheets).toHaveLength(2);
    expect(Object.keys(worksheets[0]).sort()).toEqual(["bank_slug", "content_mode", "created_at", "id", "question_ids", "revision", "title", "updated_at"]);
  });

  it("passes the edited set and its revision, and reports a stale revision as a conflict", async () => {
    const source = { id: "0c6e7a1d-2f3b-4d5e-8f90-1a2b3c4d5e6f", revision: 3 };
    setup({ result: { data: null, error: { code: "40001", message: "worksheet changed elsewhere" } } });
    const response = await POST(req({ ...body, source }));
    expect(response.status).toBe(409);
    expect(rpc).toHaveBeenCalledWith("save_worksheet_split", expect.objectContaining({ p_source_id: source.id, p_source_revision: 3 }));
  });

  it("fails closed on malformed input before any database call", async () => {
    const bad: unknown[] = [
      null, [], "x", "{",
      { ...body, operationId: "not-a-uuid" },
      { ...body, parts: [ids.slice(0, 40)] },
      { ...body, parts: [ids.slice(0, 20), ids.slice(20, 40), ids.slice(40)] }, // more sets than needed
      { ...body, parts: [ids.slice(0, 51), ids.slice(51)] }, // a set over the limit
      { ...body, parts: [ids.slice(0, 30), [ids[0], ...ids.slice(31)]] }, // one question in two sets
      { ...body, name: "   " },
      { ...body, source: { id: "x", revision: 1 } },
      { ...body, source: { id: "0c6e7a1d-2f3b-4d5e-8f90-1a2b3c4d5e6f", revision: 0 } },
    ];
    for (const value of bad) expect((await POST(req(value))).status, JSON.stringify(value)?.slice(0, 60)).toBe(400);
    expect(createClient).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("requires sign-in, current access and questions from the current bank", async () => {
    setup({ userId: "" }); expect((await POST(req(body))).status).toBe(401);
    setup({ entitlements: [] }); expect((await POST(req(body))).status).toBe(403);
    setup(); loadBankAssetManifest.mockResolvedValue(new Map(ids.slice(1).map((id) => [id, {}]))); expect((await POST(req(body))).status).toBe(400);
    expect(splitCalls()).toHaveLength(0);
  });

  it("saves no set when the bank's manifest can't be read", async () => {
    loadBankAssetManifest.mockRejectedValue(new Error("ENOENT"));
    const response = await POST(req(body));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ error: "Worksheets could not be saved" });
    expect(splitCalls()).toHaveLength(0);
  });

  it("treats a database failure or a short result as not saved", async () => {
    setup({ result: { data: null, error: { code: "XX000", message: "boom" } } }); expect((await POST(req(body))).status).toBe(503);
    setup({ result: { data: [row(1)], error: null } }); expect((await POST(req(body))).status).toBe(503);
  });
});
