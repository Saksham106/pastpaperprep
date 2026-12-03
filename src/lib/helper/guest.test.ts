import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: vi.fn() }) }));

import { guestCookieHeader, guestIdFrom, helperGuestKeys, requestNetwork } from "@/lib/helper/guest";

const ID = "22222222-2222-4222-8222-222222222222";

describe("Pepper guest identity", () => {
  it("keeps a valid cookie id and replaces anything else with a new one", () => {
    expect(guestIdFrom(ID)).toEqual({ id: ID, isNew: false });
    expect(guestIdFrom(ID.toUpperCase())).toEqual({ id: ID, isNew: false });
    for (const bad of [undefined, "", "not-a-uuid", "22222222-2222-1222-8222-222222222222", `${ID}; x=1`]) {
      const result = guestIdFrom(bad);
      expect(result.isNew, String(bad)).toBe(true);
      expect(result.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(result.id).not.toBe(bad);
    }
  });

  it("sets an httpOnly cookie scoped to the helper route", () => {
    expect(guestCookieHeader(ID)).toBe(`ppp_pepper_guest=${ID}; Path=/api/helper; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`);
  });

  it("reads the network from Vercel's own header first", () => {
    expect(requestNetwork(new Headers({ "x-vercel-forwarded-for": "198.51.100.1", "x-forwarded-for": "203.0.113.5" }))).toBe("198.51.100.1");
    expect(requestNetwork(new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" }))).toBe("203.0.113.5");
    expect(requestNetwork(new Headers())).toBe("unknown");
  });

  it("hashes both keys with the server secret, never storing the id or address", () => {
    const keys = helperGuestKeys(ID, "198.51.100.1", "secret")!;
    expect(keys.guestKey).toMatch(/^[0-9a-f]{64}$/);
    expect(keys.networkKey).toMatch(/^[0-9a-f]{64}$/);
    expect(keys.guestKey).not.toBe(keys.networkKey);
    expect(helperGuestKeys(ID, "198.51.100.1", "secret")).toEqual(keys);
    expect(helperGuestKeys(ID, "198.51.100.1", "other")!.guestKey).not.toBe(keys.guestKey);
    // The same value as an id and as a network hashes differently.
    expect(helperGuestKeys("x", "x", "secret")!.guestKey).not.toBe(helperGuestKeys("x", "x", "secret")!.networkKey);
    expect(helperGuestKeys(ID, "198.51.100.1", "")).toBeNull();
  });
});
