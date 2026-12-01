// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
vi.mock("server-only", () => ({}));
const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/post-auth-destination", () => ({ postAuthDestination: vi.fn().mockResolvedValue("/dashboard") }));
vi.mock("@/lib/referral-account", () => ({ bindReferralToAuthenticatedUser: vi.fn().mockResolvedValue(false) }));
vi.mock("@/lib/server-conversion-analytics", () => ({ captureConversionOutcome: vi.fn().mockResolvedValue(undefined) }));
import { GET } from "./route";

const source = { landing: "/banks/ib-hl", at: "2026-12-01T10:00:00.000Z", referrer: "chatgpt.com" };
const now = new Date().toISOString();

const flow = "flow_abcdefgh12";
function callback(user: Record<string, unknown>, cookie = JSON.stringify({ flow, source }), flowId = flow) {
  const updateUser = vi.fn().mockResolvedValue({ error: null });
  createClient.mockResolvedValue({ auth: {
    exchangeCodeForSession: vi.fn().mockResolvedValue({ data: {}, error: null }),
    getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-1", ...user } }, error: null }),
    updateUser,
  } });
  const request = new NextRequest(`https://pastpaperprep.com/auth/callback?code=abc&provider=google&next=/dashboard&sb_flow_id=${flowId}`, {
    headers: cookie ? { cookie: `ppp_signup_source=${encodeURIComponent(cookie)}` } : {},
  });
  return { updateUser, response: GET(request) };
}

describe("Google callback sign-up source", () => {
  beforeEach(() => vi.clearAllMocks());

  it("records the source on a first Google sign-in and clears the cookie", async () => {
    const { updateUser, response } = callback({ app_metadata: { provider: "google" }, created_at: now, last_sign_in_at: now, user_metadata: {} });
    const result = await response;
    expect(updateUser).toHaveBeenCalledWith({ data: { signup_source: source } });
    expect(result.headers.get("location")).toBe("https://pastpaperprep.com/dashboard");
    expect(result.cookies.get("ppp_signup_source")?.value).toBe("");
  });

  it("never touches a returning user or an account that already has a source", async () => {
    const returning = callback({ app_metadata: { provider: "google" }, created_at: "2026-10-01T00:00:00Z", last_sign_in_at: now, user_metadata: {} });
    await returning.response;
    expect(returning.updateUser).not.toHaveBeenCalled();
    const recorded = callback({ app_metadata: { provider: "google" }, created_at: now, last_sign_in_at: now, user_metadata: { signup_source: { landing: "/", at: now } } });
    await recorded.response;
    expect(recorded.updateUser).not.toHaveBeenCalled();
  });

  it("ignores a source set by a different Google attempt, and clears it", async () => {
    const { updateUser, response } = callback({ app_metadata: { provider: "google" }, created_at: now, last_sign_in_at: now, user_metadata: {} }, JSON.stringify({ flow: "flow_otherattempt", source }));
    const result = await response;
    expect(updateUser).not.toHaveBeenCalled();
    expect(result.cookies.get("ppp_signup_source")?.value).toBe("");
  });

  it("signs the user in even when the source is missing or malformed", async () => {
    for (const cookie of ["", "{bad", JSON.stringify(source)]) {
      const { updateUser, response } = callback({ app_metadata: { provider: "google" }, created_at: now, last_sign_in_at: now, user_metadata: {} }, cookie);
      expect((await response).headers.get("location")).toBe("https://pastpaperprep.com/dashboard");
      expect(updateUser).not.toHaveBeenCalled();
    }
  });
});
