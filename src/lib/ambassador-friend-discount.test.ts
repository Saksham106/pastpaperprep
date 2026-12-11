import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { AMBASSADOR_FRIEND_COUPON_ENV, resolveAmbassadorFriendCoupon } from "./ambassador-friend-discount";

const good = { id: "amb3", valid: true, amount_off: 300, currency: "usd", duration: "once", percent_off: null };
const env = { [AMBASSADOR_FRIEND_COUPON_ENV]: "amb3" };

describe("ambassador friend coupon", () => {
  const retrieve = vi.fn();
  const rpc = vi.fn();
  const stripe = { coupons: { retrieve } };
  const admin = { rpc };
  beforeEach(() => {
    retrieve.mockReset().mockResolvedValue(good);
    rpc.mockReset().mockResolvedValue({ data: true, error: null });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("is off without the env var, and never asks Stripe or the database", async () => {
    expect(await resolveAmbassadorFriendCoupon(stripe, admin, "u1", {})).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
    expect(retrieve).not.toHaveBeenCalled();
  });

  it("applies the matching coupon to an eligible friend", async () => {
    expect(await resolveAmbassadorFriendCoupon(stripe, admin, "u1", env)).toBe("amb3");
    expect(rpc).toHaveBeenCalledWith("ambassador_friend_discount_eligible", { p_user_id: "u1" });
  });

  it("skips buyers the database doesn't approve, before reading the coupon", async () => {
    for (const answer of [{ data: false, error: null }, { data: null, error: { message: "x" } }, { data: "true", error: null }]) {
      rpc.mockResolvedValueOnce(answer);
      expect(await resolveAmbassadorFriendCoupon(stripe, admin, "u1", env)).toBeNull();
    }
    expect(retrieve).not.toHaveBeenCalled();
  });

  it("falls back to full price when the coupon isn't exactly $3 once in USD", async () => {
    for (const wrong of [
      { ...good, valid: false }, { ...good, amount_off: 500 }, { ...good, currency: "gbp" },
      { ...good, duration: "forever" }, { ...good, amount_off: null, percent_off: 50 },
    ]) {
      retrieve.mockResolvedValueOnce(wrong);
      expect(await resolveAmbassadorFriendCoupon(stripe, admin, "u1", env)).toBeNull();
    }
    retrieve.mockRejectedValueOnce(Object.assign(new Error("missing"), { code: "resource_missing" }));
    expect(await resolveAmbassadorFriendCoupon(stripe, admin, "u1", env)).toBeNull();
  });
});
