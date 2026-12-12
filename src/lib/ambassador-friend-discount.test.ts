import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { AMBASSADOR_FRIEND_COUPON_ENV, AmbassadorFriendDiscountUnavailableError, ambassadorFriendDiscountIntervals, resolveAmbassadorFriendCoupon } from "./ambassador-friend-discount";

const good = { id: "amb-m", valid: true, percent_off: 50, amount_off: null, duration: "once" };
const env = { [AMBASSADOR_FRIEND_COUPON_ENV.monthly]: "amb-m", [AMBASSADOR_FRIEND_COUPON_ENV.annual]: "amb-y" };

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
    expect(await resolveAmbassadorFriendCoupon(stripe, admin, "u1", "monthly", {})).toBeNull();
    expect(await resolveAmbassadorFriendCoupon(stripe, admin, "u1", "lifetime", env)).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
    expect(retrieve).not.toHaveBeenCalled();
  });

  it("applies the interval's matching coupon to an eligible friend", async () => {
    expect(await resolveAmbassadorFriendCoupon(stripe, admin, "u1", "monthly", env)).toBe("amb-m");
    retrieve.mockResolvedValueOnce({ ...good, id: "amb-y", percent_off: 20 });
    expect(await resolveAmbassadorFriendCoupon(stripe, admin, "u1", "annual", env)).toBe("amb-y");
    expect(retrieve).toHaveBeenLastCalledWith("amb-y", {}, { timeout: 10_000 });
    expect(rpc).toHaveBeenCalledWith("ambassador_friend_discount_eligible", { p_user_id: "u1" });
  });

  it("skips buyers the database doesn't approve, before reading the coupon", async () => {
    for (const answer of [{ data: false, error: null }, { data: "true", error: null }]) {
      rpc.mockResolvedValueOnce(answer);
      expect(await resolveAmbassadorFriendCoupon(stripe, admin, "u1", "monthly", env)).toBeNull();
    }
    expect(retrieve).not.toHaveBeenCalled();
  });

  it("falls back to full price when the coupon isn't exactly the advertised percentage, once", async () => {
    for (const wrong of [
      { ...good, valid: false }, { ...good, percent_off: 20 }, { ...good, duration: "forever" },
      { ...good, duration: "repeating" }, { ...good, percent_off: null, amount_off: 300 },
    ]) {
      retrieve.mockResolvedValueOnce(wrong);
      expect(await resolveAmbassadorFriendCoupon(stripe, admin, "u1", "monthly", env)).toBeNull();
    }
    retrieve.mockResolvedValueOnce(good);
    expect(await resolveAmbassadorFriendCoupon(stripe, admin, "u1", "annual", env)).toBeNull();
    retrieve.mockRejectedValueOnce(Object.assign(new Error("missing"), { code: "resource_missing" }));
    expect(await resolveAmbassadorFriendCoupon(stripe, admin, "u1", "monthly", env)).toBeNull();
  });

  it("throws (retryable) when it can't get an answer, instead of quietly charging full price", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "timeout" } });
    await expect(resolveAmbassadorFriendCoupon(stripe, admin, "u1", "monthly", env)).rejects.toBeInstanceOf(AmbassadorFriendDiscountUnavailableError);
    retrieve.mockRejectedValueOnce(Object.assign(new Error("socket hang up"), { type: "StripeConnectionError" }));
    await expect(resolveAmbassadorFriendCoupon(stripe, admin, "u1", "monthly", env)).rejects.toBeInstanceOf(AmbassadorFriendDiscountUnavailableError);
  });

  it("reports which intervals are configured", () => {
    expect(ambassadorFriendDiscountIntervals(env)).toEqual({ monthly: true, annual: true });
    expect(ambassadorFriendDiscountIntervals({ [AMBASSADOR_FRIEND_COUPON_ENV.annual]: " " })).toEqual({ monthly: false, annual: false });
  });
});
