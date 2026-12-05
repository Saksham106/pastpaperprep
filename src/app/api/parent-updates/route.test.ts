import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const getUser = vi.fn(); const rpc = vi.fn(); const send = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({ auth: { getUser } })) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({ rpc })) }));
vi.mock("@/lib/transactional-email", () => ({ transactionalEmailConfig: () => ({ apiKey: "re_x", from: "hello@pastpaperprep.com" }), sendTransactionalEmail: (...args: unknown[]) => send(...args) }));
import { POST } from "@/app/api/parent-updates/route";
import { POST as UNSUBSCRIBE } from "@/app/api/parent-updates/unsubscribe/route";

const USER = { id: "11111111-1111-4111-8111-111111111111", email: "kid@example.com", email_confirmed_at: "2026-12-01T00:00:00Z" };
const request = () => POST(new Request("https://pastpaperprep.com/api/parent-updates", { method: "POST", body: JSON.stringify({ parentEmail: "mum@example.com", studentName: "Alex", timeZone: "UTC" }) }));

describe("POST /api/parent-updates", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.PARENT_UPDATES_MODE = "dry_run";
    getUser.mockResolvedValue({ data: { user: USER } });
    rpc.mockImplementation(async (name: string) => ({ data: name === "request_parent_updates" ? "ok" : true, error: null }));
  });

  it("a definitely failed confirmation email ends the request, refunds the attempt and says so", async () => {
    send.mockResolvedValue({ ok: false, outcome: "rejected" });
    const response = await request();
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ code: "EMAIL_FAILED" });
    const [, args] = rpc.mock.calls.find(([name]) => name === "fail_parent_update_confirm")!;
    expect(args).toMatchObject({ p_user_id: USER.id, p_confirm_token_hash: expect.stringMatching(/^[0-9a-f]{64}$/) });
  });

  it("an unknown outcome waits, flagged so the student can try again", async () => {
    send.mockResolvedValue({ ok: false, outcome: "unknown" });
    const response = await request();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ update: { status: "pending" }, emailed: "unknown" });
    expect(rpc).not.toHaveBeenCalledWith("fail_parent_update_confirm", expect.anything());
  });

  it("never emails a parent who unsubscribed", async () => {
    rpc.mockResolvedValue({ data: "parent_stopped", error: null });
    const response = await request();
    expect(response.status).toBe(409);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("POST /api/parent-updates/unsubscribe", () => {
  beforeEach(() => { vi.clearAllMocks(); rpc.mockResolvedValue({ data: true, error: null }); });

  it("records the opt-out through the server-only function, and answers the same for unknown tokens", async () => {
    const token = "t".repeat(43);
    const response = await UNSUBSCRIBE(new Request(`https://pastpaperprep.com/api/parent-updates/unsubscribe?t=${token}`, { method: "POST" }));
    expect(await response.json()).toEqual({ unsubscribed: true });
    expect(rpc).toHaveBeenCalledWith("stop_parent_updates_by_parent", { p_unsubscribe_token: token });
    rpc.mockResolvedValue({ data: false, error: null });
    expect(await (await UNSUBSCRIBE(new Request(`https://pastpaperprep.com/api/parent-updates/unsubscribe?t=${"u".repeat(43)}`, { method: "POST" }))).json()).toEqual({ unsubscribed: true });
    expect((await UNSUBSCRIBE(new Request("https://pastpaperprep.com/api/parent-updates/unsubscribe?t=bad", { method: "POST" }))).status).toBe(400);
  });
});
