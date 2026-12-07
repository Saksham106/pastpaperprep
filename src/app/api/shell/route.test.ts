import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getClaims: vi.fn(), access: vi.fn(), pass: vi.fn(), recent: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getClaims: mocks.getClaims } }) }));
vi.mock("@/lib/custom-bundle-access", () => ({ fetchAccessEntitlements: mocks.access }));
vi.mock("@/lib/parent-access-pass", () => ({ readPass: mocks.pass }));
vi.mock("@/lib/shell-subjects", async (original) => ({ ...(await original<typeof import("@/lib/shell-subjects")>()), recentBanks: mocks.recent }));

import { GET } from "@/app/api/shell/route";

describe("GET /api/shell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "user-1", email: "maya@school.org" } } });
    mocks.access.mockResolvedValue({ rows: [], error: null });
    mocks.pass.mockResolvedValue(null);
    mocks.recent.mockResolvedValue([]);
  });

  it("returns a free student's state, never cached", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(await response.json()).toEqual({ subjects: [], plan: "free", offer: "upgrade", name: "maya" });
    expect(mocks.recent).toHaveBeenCalledWith(expect.anything(), "user-1");
  });

  it("marks a current plan as paid and lists practised banks", async () => {
    mocks.access.mockResolvedValue({ rows: [{ productId: "bundle_all", status: "active", startsAt: "2026-01-01T00:00:00Z", expiresAt: null }], error: null });
    mocks.recent.mockResolvedValue(["igcse"]);
    const body = await (await GET()).json();
    expect(body.plan).toBe("paid");
    expect(body.subjects.map((subject: { slug: string }) => subject.slug)).toEqual(["igcse"]);
  });

  it("needs a sign-in and fails closed when access can't be read", async () => {
    mocks.getClaims.mockResolvedValueOnce({ data: { claims: null } });
    expect((await GET()).status).toBe(401);
    mocks.access.mockResolvedValueOnce({ rows: [], error: new Error("db") });
    expect((await GET()).status).toBe(503);
  });
});
