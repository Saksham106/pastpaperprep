import { beforeEach, describe, expect, it, vi } from "vitest";
import { decodeReferral, encodeReferral, REFERRAL_COOKIE } from "@/lib/referral";
import { FRIEND_OFFER_COOKIE } from "@/lib/friend-offer";

const { lookup, rpc } = vi.hoisted(() => ({ lookup: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: lookup, rpc }) }));
import { GET } from "./route";

const code = "c_0123456789abcdef01234567";
const request = (cookie?: string) => new Request(`https://pastpaperprep.com/invite/${code}`, {
  headers: cookie ? { cookie } : undefined,
});

describe("customer invite link", () => {
  beforeEach(() => {
    process.env.REFERRAL_COOKIE_SECRET = "test-only-secret";
    lookup.mockReset();
    rpc.mockReset();
    rpc.mockResolvedValue({ data: null, error: null });
    lookup.mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { code }, error: null }) }) }) });
  });

  it("redirects and signs a first-party invite cookie for a real customer code", async () => {
    const response = await GET(request(), { params: Promise.resolve({ code }) });
    expect(response.headers.get("location")).toBe("https://pastpaperprep.com/");
    const cookie = response.cookies.get(REFERRAL_COOKIE);
    expect(cookie).toBeDefined();
    expect(decodeReferral(cookie?.value)?.code).toBe(code);
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.secure).toBe(true);
  });

  it("never replaces a valid tutor-first attribution", async () => {
    const partner = encodeReferral("pietro")!;
    const response = await GET(request(`${REFERRAL_COOKIE}=${partner}`), { params: Promise.resolve({ code }) });
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("does not sign an unknown or malformed code", async () => {
    lookup.mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) });
    const missing = await GET(request(), { params: Promise.resolve({ code }) });
    expect(missing.headers.get("set-cookie")).toBeNull();
    const notAnAmbassador = await GET(request(), { params: Promise.resolve({ code: "pietro" }) });
    expect(notAnAmbassador.headers.get("set-cookie")).toBeNull();
    for (const bad of ["ab", "c_123", "9lives", "a".repeat(21), "x--y", "../admin"]) {
      const malformed = await GET(request(), { params: Promise.resolve({ code: bad }) });
      expect(malformed.headers.get("set-cookie"), bad).toBeNull();
    }
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("resolves an ambassador's short code to their customer code", async () => {
    rpc.mockResolvedValue({ data: code, error: null });
    const response = await GET(request(), { params: Promise.resolve({ code: "Maya" }) });
    expect(rpc).toHaveBeenCalledWith("resolve_ambassador_code", { p_code: "maya" });
    expect(lookup).not.toHaveBeenCalled();
    expect(decodeReferral(response.cookies.get(REFERRAL_COOKIE)?.value)?.code).toBe(code);
    expect(response.headers.get("location")).toBe("https://pastpaperprep.com/");
  });

  it("ignores a short code that resolves to nothing usable", async () => {
    for (const data of [null, "pietro", 42]) {
      rpc.mockResolvedValue({ data, error: null });
      const response = await GET(request(), { params: Promise.resolve({ code: "maya" }) });
      expect(response.headers.get("set-cookie")).toBeNull();
    }
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    expect((await GET(request(), { params: Promise.resolve({ code: "maya" }) })).headers.get("set-cookie")).toBeNull();
  });

  describe("an ambassador's friend", () => {
    const owner = "user-ambassador";
    const links = (accepted: boolean) => (table: string) => table === "customer_referral_links"
      ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { code, user_id: owner }, error: null }) }) }) }
      : { select: () => ({ eq: (_c: string, value: string) => ({ eq: () => ({ limit: async () => ({ data: accepted && value === owner ? [{ user_id: owner }] : [], error: null }) }) }) }) };

    beforeEach(() => {
      process.env.STRIPE_AMBASSADOR_FRIEND_MONTHLY_COUPON_ID = "coupon_m";
      process.env.STRIPE_AMBASSADOR_FRIEND_ANNUAL_COUPON_ID = "coupon_a";
    });

    it("lands on pricing with a readable discount hint", async () => {
      lookup.mockImplementation(links(true));
      const response = await GET(request(), { params: Promise.resolve({ code }) });
      expect(response.headers.get("location")).toBe("https://pastpaperprep.com/pricing");
      expect(decodeReferral(response.cookies.get(REFERRAL_COOKIE)?.value)?.code).toBe(code);
      const offer = response.cookies.get(FRIEND_OFFER_COOKIE);
      expect(offer?.value).toBe("ma");
      expect(offer?.httpOnly).toBe(false);
    });

    it("only hints at the intervals with a coupon configured", async () => {
      delete process.env.STRIPE_AMBASSADOR_FRIEND_ANNUAL_COUPON_ID;
      rpc.mockResolvedValue({ data: code, error: null });
      const response = await GET(request(), { params: Promise.resolve({ code: "maya" }) });
      expect(response.cookies.get(FRIEND_OFFER_COOKIE)?.value).toBe("m");
      delete process.env.STRIPE_AMBASSADOR_FRIEND_MONTHLY_COUPON_ID;
      const none = await GET(request(), { params: Promise.resolve({ code: "maya" }) });
      expect(none.headers.get("location")).toBe("https://pastpaperprep.com/");
      expect(none.cookies.get(FRIEND_OFFER_COOKIE)).toBeUndefined();
    });

    it("keeps an ordinary customer's invite on the home page", async () => {
      lookup.mockImplementation(links(false));
      const response = await GET(request(), { params: Promise.resolve({ code }) });
      expect(response.headers.get("location")).toBe("https://pastpaperprep.com/");
      expect(response.cookies.get(REFERRAL_COOKIE)).toBeDefined();
      expect(response.cookies.get(FRIEND_OFFER_COOKIE)).toBeUndefined();
    });

    it("shows no discount to someone already signed in", async () => {
      lookup.mockImplementation(links(true));
      const response = await GET(request("sb-project-auth-token=base64-eyJ9"), { params: Promise.resolve({ code }) });
      expect(response.headers.get("location")).toBe("https://pastpaperprep.com/");
      expect(response.cookies.get(FRIEND_OFFER_COOKIE)).toBeUndefined();
    });
  });
});
