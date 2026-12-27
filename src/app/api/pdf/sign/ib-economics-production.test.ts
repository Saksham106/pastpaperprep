import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createClient, getClaims, from, rpc, createSignedUrls, getSignedUrl } = vi.hoisted(() => ({
  createClient: vi.fn(),
  getClaims: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  createSignedUrls: vi.fn(),
  getSignedUrl: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ storage: { from: () => ({ createSignedUrls }) } }) }));
vi.mock("@aws-sdk/s3-request-presigner", () => ({ getSignedUrl }));

// The production-mode manifest, built as prebuild builds it; CI's test job only generates the preview one.
vi.mock("@/lib/asset-manifest", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/asset-manifest")>(),
  loadBankAssetManifest: async (bank: BankSlug) => new Map(Object.entries(buildBankAssetManifest(await loadBankQuestions(bank)))),
}));

import { buildBankAssetManifest } from "@/lib/asset-manifest-build";
import type { BankSlug } from "@/lib/banks";
import { loadBankQuestions } from "@/lib/question-loader";
import { POST } from "@/app/api/pdf/sign/route";

function request(body: unknown) {
  return new Request("https://pastpaperprep.com/api/pdf/sign", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("IB Economics production PDF entitlement and quota gates", () => {
  beforeEach(() => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "test-server-secret");
    vi.clearAllMocks();
    vi.stubEnv("ASSET_STORAGE_PROVIDER", "supabase");
    vi.stubEnv("R2_ACCOUNT_ID", "a".repeat(32));
    vi.stubEnv("R2_ACCESS_KEY_ID", "test-access");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "test-secret");
    vi.stubEnv("R2_BUCKET_NAME", "pastpaperprep-assets");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PASTPAPERPREP_ENABLE_IB_ECONOMICS_PRODUCTION", "true");
    vi.stubEnv("PASTPAPERPREP_IB_ECONOMICS_ASSETS_VERIFIED", "true");
    getClaims.mockResolvedValue({ data: { claims: { sub: "user-id" } } });
    const entitlementQuery = {
      select: vi.fn(() => entitlementQuery),
      eq: vi.fn().mockResolvedValue({ data: [{ product_id: "bank_ib_economics_hl", status: "active", starts_at: "2026-01-01T00:00:00Z", expires_at: null }], error: null }),
    };
    from.mockReturnValue(entitlementQuery);
    rpc.mockImplementation(async (name: string) => ({ data: name === "get_custom_bundle_access" ? [] : true, error: null }));
    createClient.mockResolvedValue({ auth: { getClaims }, from, rpc });
    createSignedUrls.mockImplementation(async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: `https://assets.example/${path}` })), error: null }));
    getSignedUrl.mockImplementation(async (_client: unknown, command: { input: { Key: string } }) => `https://r2.example/${command.input.Key}`);
  });

  afterEach(() => vi.unstubAllEnvs());

  it("denies a locked Economics bank before signing or quota consumption", async () => {
    from.mockReturnValueOnce({
      select: vi.fn(() => ({ eq: vi.fn().mockResolvedValue({ data: [], error: null }) })),
    });
    const response = await POST(request({ bank: "ib-economics-hl", questionIds: ["2021-may-none-hl-p2-q01"], content: "questions" }));
    expect(response.status).toBe(403);
    expect(createSignedUrls).not.toHaveBeenCalled();
    expect(getSignedUrl).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledExactlyOnceWith("get_custom_bundle_access", { p_user_id: "user-id" });
  });

  it("signs an entitled Economics export and consumes exact quota counts", async () => {
    // 2025 is a paid year for IB Economics; 2021 is the explicit free year, so a paid
    // export must be asserted on a non-preview question.
    const response = await POST(request({ bank: "ib-economics-hl", questionIds: ["2025-may-none-hl-p3-q01"], content: "questions" }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store, max-age=0");
    expect(createSignedUrls).not.toHaveBeenCalled();
    expect(getSignedUrl).toHaveBeenCalledTimes(7);
    expect(rpc).toHaveBeenCalledWith("consume_pdf_export_allowance", { p_export_key: expect.stringMatching(/^[0-9a-f]{64}$/), p_asset_count: 7, p_pdf_question_count: 1 });
  });

  it("does not charge the paid allowance for the explicit free exam year", async () => {
    const response = await POST(request({ bank: "ib-economics-hl", questionIds: ["2021-may-none-hl-p2-q01"], content: "questions" }));
    expect(response.status).toBe(200);
    expect(createSignedUrls).not.toHaveBeenCalled();
    expect(getSignedUrl).toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("consume_pdf_export_allowance", { p_export_key: expect.stringMatching(/^[0-9a-f]{64}$/), p_asset_count: 0, p_pdf_question_count: 1 });
  });

  it("fails closed on exhausted Economics PDF quota without returning assets", async () => {
    rpc.mockImplementationOnce(async () => ({ data: [], error: null })).mockResolvedValueOnce({ data: false, error: null });
    const response = await POST(request({ bank: "ib-economics-hl", questionIds: ["2025-may-none-hl-p3-q01"], content: "questions" }));
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: expect.stringContaining("2,000 worksheet questions in 7 days") });
  });
});
