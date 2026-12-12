import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClient, hasSupabaseAuthCookie, loadBankResults, signBankAssetRequests } = vi.hoisted(() => ({
  signBankAssetRequests: vi.fn(),
  loadBankResults: vi.fn(),
  createClient: vi.fn(),
  hasSupabaseAuthCookie: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/supabase/proxy", () => ({ hasSupabaseAuthCookie }));
vi.mock("@/lib/practice-results-server", () => ({ loadBankResults }));
vi.mock("@/lib/asset-signing-server", () => ({ signBankAssetRequests }));

import { NextRequest } from "next/server";
import { GET } from "./route";

function table(data: unknown, error: unknown = null) {
  const chain = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data, error }).then(resolve),
  };
  return chain;
}

describe("bank member bootstrap", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    loadBankResults.mockResolvedValue({ "attempted-1": { grade: "partly", source: "self" } });
  });

  it("returns anonymous access without creating a Supabase client when there is no auth cookie", async () => {
    hasSupabaseAuthCookie.mockReturnValue(false);

    const response = await GET(new NextRequest("https://pastpaperprep.com/api/banks/bootstrap?bank=ib-sl"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(body).toEqual({
      access: { authenticated: false, bankAccess: false, canExportPdf: false },
      studyState: { savedIds: [], attemptedIds: [], results: null },
    });
    expect(createClient).not.toHaveBeenCalled();
  });

  it("returns authenticated entitlements and study state without exposing the user id", async () => {
    hasSupabaseAuthCookie.mockReturnValue(true);
    const tables = {
      entitlements: table([{ product_id: "bank_ib_sl", selected_bank_ids: null, status: "active", starts_at: "2026-01-01T00:00:00Z", expires_at: null }]),
      saved_questions: table([{ question_id: "saved-1" }]),
      attempts: table([{ question_id: "attempted-1" }]),
    };
    createClient.mockResolvedValue({
      auth: { getClaims: vi.fn(async () => ({ data: { claims: { sub: "user-secret-id" } } })) },
      from: vi.fn((name: keyof typeof tables) => tables[name]),
      rpc: vi.fn(async () => ({ data: [], error: null })),
    });

    const response = await GET(new NextRequest("https://pastpaperprep.com/api/banks/bootstrap?bank=ib-sl"));
    const body = await response.json();

    expect(body.access).toEqual({ authenticated: true, bankAccess: true, canExportPdf: true });
    expect(body.studyState).toEqual({ savedIds: ["saved-1"], attemptedIds: ["attempted-1"], results: { "attempted-1": { grade: "partly", source: "self" } } });
    expect(loadBankResults).toHaveBeenCalledWith(expect.anything(), "user-secret-id", "ib-sl");
    expect(body.exportMarker).toMatch(/^[A-F0-9]{10}$/);
    expect(JSON.stringify(body)).not.toContain("user-secret-id");
  });

  it("signs the first screen it is asked for when the reader has the bank, and nothing otherwise", async () => {
    hasSupabaseAuthCookie.mockReturnValue(true);
    const signed = { expiresIn: 3600, assets: [{ questionId: "q-1", kind: "question", urls: ["https://assets.example/q-1.webp"] }] };
    signBankAssetRequests.mockResolvedValue({ ok: true, body: signed });
    const member = (rows: unknown[]) => {
      const tables = { entitlements: table(rows), saved_questions: table([]), attempts: table([]) };
      createClient.mockResolvedValue({
        auth: { getClaims: vi.fn(async () => ({ data: { claims: { sub: "user-secret-id" } } })) },
        from: vi.fn((name: keyof typeof tables) => tables[name]),
        rpc: vi.fn(async () => ({ data: [], error: null })),
      });
    };
    member([{ product_id: "bank_ib_sl", selected_bank_ids: null, status: "active", starts_at: "2026-01-01T00:00:00Z", expires_at: null }]);
    const ids = ["q-1", "q-2", "bad id!", "q-1", "q-3", "q-4", "q-5", "q-6", "q-7"].join(",");
    const body = await (await GET(new NextRequest("https://pastpaperprep.com/api/banks/bootstrap?bank=ib-sl", { headers: { "x-ppp-first-screen": ids } }))).json();
    expect(body.firstAssets).toEqual(signed);
    expect(signBankAssetRequests).toHaveBeenCalledWith(expect.objectContaining({
      bank: "ib-sl", userId: "user-secret-id",
      rawRequests: ["q-1", "q-2", "q-3", "q-4", "q-5", "q-6"].map((questionId) => ({ questionId, kind: "question" })),
    }));

    signBankAssetRequests.mockClear();
    member([]);
    const free = await (await GET(new NextRequest("https://pastpaperprep.com/api/banks/bootstrap?bank=ib-sl", { headers: { "x-ppp-first-screen": "q-1" } }))).json();
    expect(free.firstAssets).toBeUndefined();
    expect(signBankAssetRequests).not.toHaveBeenCalled();

    member([{ product_id: "bank_ib_sl", selected_bank_ids: null, status: "active", starts_at: "2026-01-01T00:00:00Z", expires_at: null }]);
    signBankAssetRequests.mockResolvedValue({ ok: false, status: 429, error: "Daily download limit reached. Try again tomorrow." });
    const limited = await GET(new NextRequest("https://pastpaperprep.com/api/banks/bootstrap?bank=ib-sl", { headers: { "x-ppp-first-screen": "q-1" } }));
    expect(limited.status).toBe(200);
    expect((await limited.json()).firstAssets).toBeUndefined();
  });

  it("a parent-pay practice pass opens the bank on screen but never PDF export", async () => {
    hasSupabaseAuthCookie.mockReturnValue(true);
    const pass = { product_id: "bundle_all", selected_bank_ids: [], starts_at: new Date(Date.now() - 3_600_000).toISOString(), expires_at: new Date(Date.now() + 3_600_000).toISOString(), revoked_at: null };
    const tables: Record<string, unknown> = {
      entitlements: table([]),
      saved_questions: table([]),
      attempts: table([]),
      parent_access_passes: { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: pass, error: null }) }) }) },
    };
    createClient.mockResolvedValue({
      auth: { getClaims: vi.fn(async () => ({ data: { claims: { sub: "user-secret-id" } } })) },
      from: vi.fn((name: string) => tables[name]),
      rpc: vi.fn(async () => ({ data: [], error: null })),
    });

    const body = await (await GET(new NextRequest("https://pastpaperprep.com/api/banks/bootstrap?bank=ib-sl"))).json();
    expect(body.access).toEqual({ authenticated: true, bankAccess: true, canExportPdf: false });
  });

  it("preserves verified access but reports unavailable study state", async () => {
    hasSupabaseAuthCookie.mockReturnValue(true);
    const tables = {
      entitlements: table([{ product_id: "bank_ib_sl", selected_bank_ids: null, status: "active", starts_at: "2026-01-01T00:00:00Z", expires_at: null }]),
      saved_questions: table(null, { message: "saved unavailable" }),
      attempts: table(null, { message: "attempts unavailable" }),
    };
    createClient.mockResolvedValue({
      auth: { getClaims: vi.fn(async () => ({ data: { claims: { sub: "user-secret-id" } } })) },
      from: vi.fn((name: keyof typeof tables) => tables[name]),
      rpc: vi.fn(async () => ({ data: [], error: null })),
    });

    const response = await GET(new NextRequest("https://pastpaperprep.com/api/banks/bootstrap?bank=ib-sl"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.access.bankAccess).toBe(true);
    expect(body.studyState).toEqual({ savedIds: [], attemptedIds: [], results: { "attempted-1": { grade: "partly", source: "self" } } });
    expect(body.studyStateUnavailable).toBe(true);
  });

  it("sends null results when they can't be read, so the explorer hides grading", async () => {
    hasSupabaseAuthCookie.mockReturnValue(true);
    loadBankResults.mockResolvedValueOnce(null);
    const tables = {
      entitlements: table([]),
      saved_questions: table([]),
      attempts: table([]),
    };
    createClient.mockResolvedValue({
      auth: { getClaims: vi.fn(async () => ({ data: { claims: { sub: "user-secret-id" } } })) },
      from: vi.fn((name: keyof typeof tables) => tables[name]),
      rpc: vi.fn(async () => ({ data: [], error: null })),
    });
    const body = await (await GET(new NextRequest("https://pastpaperprep.com/api/banks/bootstrap?bank=ib-sl"))).json();
    expect(body.studyState.results).toBeNull();
  });
});
