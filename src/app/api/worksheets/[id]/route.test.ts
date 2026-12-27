import { beforeEach, describe, expect, it, vi } from "vitest";
const { createClient, getClaims, from, loadBankAssetManifest } = vi.hoisted(() => ({ createClient: vi.fn(), getClaims: vi.fn(), from: vi.fn(), loadBankAssetManifest: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/asset-manifest", () => ({ loadBankAssetManifest }));
import { DELETE, GET, PATCH } from "./route";
const id = "worksheet-id";
const savedRow = { id, bank_slug: "ib-sl", title: "Old", question_ids: ["q1"], content_mode: "questions", revision: 4, created_at: "created", updated_at: "updated" };
const editBody = { revision: 4, bank: "ib-sl", name: "New", questionIds: ["q1"], contentMode: "both" };
const ctx = { params: Promise.resolve({ id }) };
function request(body: unknown) { return new Request("https://example.test", { method: "PATCH", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) }); }
function setup({ userId = "user-id", row: current = savedRow as typeof savedRow | null, entitlements = [{ product_id: "bundle_all", status: "active", starts_at: "2026-01-01T00:00:00Z", expires_at: null }] } = {}) {
 getClaims.mockResolvedValue({ data: { claims: userId ? { sub: userId } : {} } });
 const q: Record<string, ReturnType<typeof vi.fn>> = { select: vi.fn(() => q), eq: vi.fn(() => q), maybeSingle: vi.fn(async () => ({ data: current, error: null })), update: vi.fn(() => q) };
 let savedQueryCount = 0;
 from.mockImplementation((table: string) => table === "entitlements" ? { select: () => ({ eq: async () => ({ data: entitlements, error: null }) }) } : (savedQueryCount++ === 0 ? q : q));
 q.maybeSingle.mockImplementation(async () => ({ data: current, error: null }));
 q.select.mockImplementation(() => q); q.eq.mockImplementation(() => q);
 createClient.mockResolvedValue({ auth: { getClaims }, from, rpc: vi.fn().mockResolvedValue({ data: [], error: null }) }); loadBankAssetManifest.mockResolvedValue(new Map([["q1", {}]]));
 // Last maybeSingle is the update's readback; override by counting calls.
 q.maybeSingle.mockImplementation(async () => ({ data: current, error: null }));
 return q;
}
describe("worksheet item routes", () => {
 beforeEach(() => { vi.clearAllMocks(); setup(); });
 it("requires authentication", async () => { setup({ userId: "" }); expect((await PATCH(request(editBody), ctx)).status).toBe(401); });
 it("returns 404 for an unknown or foreign-owned worksheet", async () => { setup({ row: null }); expect((await GET(new Request("https://example.test"), ctx)).status).toBe(404); });
 it("rejects changing the worksheet bank", async () => { setup({ row: { ...savedRow, bank_slug: "ib-sl" } }); expect((await PATCH(request({ ...editBody, bank: "ib-hl" }), ctx)).status).toBe(400); });
 it("denies edits after bank entitlement lapses", async () => { setup({ entitlements: [] }); expect((await PATCH(request(editBody), ctx)).status).toBe(403); });
 it("rejects question IDs absent from the current bank", async () => { const q = setup(); loadBankAssetManifest.mockResolvedValue(new Map()); expect((await PATCH(request(editBody), ctx)).status).toBe(400); expect(q.update).not.toHaveBeenCalled(); });
 it("changes nothing when the bank's manifest can't be read, but still renames", async () => {
   const q = setup();
   loadBankAssetManifest.mockRejectedValue(new Error("ENOENT"));
   const failed = await PATCH(request(editBody), ctx);
   expect(failed.status).toBe(503);
   await expect(failed.json()).resolves.toEqual({ error: "Worksheet could not be updated" });
   expect(q.update).not.toHaveBeenCalled();
   loadBankAssetManifest.mockClear();
   expect((await PATCH(request({ name: "Renamed", revision: 4 }), ctx)).status).toBe(200);
   expect(loadBankAssetManifest).not.toHaveBeenCalled();
 });
 it("allows owner to rename after access lapses without changing content", async () => {
   const q = setup({ entitlements: [] });
   q.maybeSingle.mockResolvedValueOnce({ data: savedRow, error: null }).mockResolvedValueOnce({ data: { ...savedRow, title: "Renamed", revision: 5 }, error: null });
   const response = await PATCH(request({ name: "Renamed", revision: 4 }), ctx);
   expect(response.status).toBe(200);
   expect(q.update).toHaveBeenCalledWith(expect.objectContaining({ title: "Renamed", revision: 5 }));
   expect(q.update.mock.calls[0][0]).not.toHaveProperty("question_ids");
 });
 it("returns conflict when revision compare-and-swap changes no row", async () => { const q = setup(); q.maybeSingle.mockResolvedValueOnce({ data: savedRow, error: null }).mockResolvedValueOnce({ data: null, error: null }); expect((await PATCH(request(editBody), ctx)).status).toBe(409); });
 it("does not expose another owner's worksheet", async () => { const q = setup({ row: null }); expect((await GET(new Request("https://example.test"), ctx)).status).toBe(404); expect(q.eq).toHaveBeenCalledWith("user_id", "user-id"); });
 it("rejects null, array and primitive PATCH bodies with 400 and no database call", async () => {
   for (const value of [null, [], "x", 5, true]) { createClient.mockClear(); const r = await PATCH(request(value), ctx); expect(r.status).toBe(400); expect(createClient).not.toHaveBeenCalled(); }
 });
 describe("cache headers", () => {
   const PRIVATE = "private, no-store, max-age=0";
   const cc = (r: Response) => r.headers.get("cache-control");
   it("marks GET success, 401, 404, 403 private", async () => {
     const g = new Request("https://example.test");
     const ok = await GET(g, ctx); expect(ok.status).toBe(200); expect(cc(ok)).toBe(PRIVATE);
     setup({ userId: "" }); const unauth = await GET(g, ctx); expect(unauth.status).toBe(401); expect(cc(unauth)).toBe(PRIVATE);
     setup({ row: null }); const missing = await GET(g, ctx); expect(missing.status).toBe(404); expect(cc(missing)).toBe(PRIVATE);
     setup({ entitlements: [] }); const denied = await GET(g, ctx); expect(denied.status).toBe(403); expect(cc(denied)).toBe(PRIVATE);
   });
   it("marks PATCH 400, 401, 409 private", async () => {
     expect(cc(await PATCH(request(null), ctx))).toBe(PRIVATE);
     setup({ userId: "" }); expect(cc(await PATCH(request(editBody), ctx))).toBe(PRIVATE);
     const q = setup(); q.maybeSingle.mockResolvedValueOnce({ data: savedRow, error: null }).mockResolvedValueOnce({ data: null, error: null });
     const conflict = await PATCH(request(editBody), ctx); expect(conflict.status).toBe(409); expect(cc(conflict)).toBe(PRIVATE);
   });
   it("marks DELETE 204 and 401 private", async () => {
     const q = setup(); (q as Record<string, unknown>).delete = vi.fn(() => q); q.eq.mockImplementationOnce(() => q).mockImplementationOnce(() => Promise.resolve({ error: null }));
     const ok = await DELETE(new Request("https://example.test", { method: "DELETE" }), ctx); expect(ok.status).toBe(204); expect(cc(ok)).toBe(PRIVATE);
     setup({ userId: "" }); const unauth = await DELETE(new Request("https://example.test", { method: "DELETE" }), ctx); expect(unauth.status).toBe(401); expect(cc(unauth)).toBe(PRIVATE);
   });
 });
});
