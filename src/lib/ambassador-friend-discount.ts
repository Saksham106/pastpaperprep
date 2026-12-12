import "server-only";
import { AMBASSADOR_FRIEND_DISCOUNT } from "@/lib/ambassador-hub";

/**
 * The ambassador friend discount: a percentage off a referred friend's first payment, one coupon per billing interval
 * (50% off a first month, 20% off a first year). On per interval only when that coupon's env var is set.
 *
 * Eligibility is the database's call (`ambassador_friend_discount_eligible`): the buyer was referred by an accepted
 * ambassador and has never had a Stripe purchase. The coupon is read back and must be exactly the advertised percentage,
 * once. A coupon that's missing or doesn't match is a setup problem: checkout continues at full price (with the
 * promotion-code box). An answer we couldn't get (database or Stripe unreachable) throws instead, so the route returns
 * a retryable error rather than expiring a friend's open discounted session for a full-price one.
 */
export class AmbassadorFriendDiscountUnavailableError extends Error {
  constructor() { super("Ambassador friend discount could not be checked"); this.name = "AmbassadorFriendDiscountUnavailableError"; }
}

/** Which intervals have a friend coupon configured, so the hub only promises what checkout can give. */
export function ambassadorFriendDiscountIntervals(environment: Record<string, string | undefined>) {
  return {
    monthly: Boolean(environment[AMBASSADOR_FRIEND_COUPON_ENV.monthly]?.trim()),
    annual: Boolean(environment[AMBASSADOR_FRIEND_COUPON_ENV.annual]?.trim()),
  };
}

export const AMBASSADOR_FRIEND_COUPON_ENV = {
  monthly: "STRIPE_AMBASSADOR_FRIEND_MONTHLY_COUPON_ID",
  annual: "STRIPE_AMBASSADOR_FRIEND_ANNUAL_COUPON_ID",
} as const;

type CouponReader = {
  coupons: { retrieve(id: string, params?: object, options?: { timeout?: number }): Promise<{ id: string; valid?: boolean | null; percent_off?: number | null; amount_off?: number | null; currency?: string | null; duration?: string | null }> };
};
type EligibilityReader = { rpc(name: "ambassador_friend_discount_eligible", args: { p_user_id: string }): PromiseLike<{ data: unknown; error: unknown }> };

export async function resolveAmbassadorFriendCoupon(stripe: CouponReader, admin: unknown, userId: string, interval: string, environment: Record<string, string | undefined>): Promise<string | null> {
  if (interval !== "monthly" && interval !== "annual") return null;
  const couponId = environment[AMBASSADOR_FRIEND_COUPON_ENV[interval]]?.trim();
  if (!couponId) return null;
  const { data, error } = await (admin as EligibilityReader).rpc("ambassador_friend_discount_eligible", { p_user_id: userId });
  if (error) throw new AmbassadorFriendDiscountUnavailableError();
  if (data !== true) return null;
  try {
    const coupon = await stripe.coupons.retrieve(couponId, {}, { timeout: 10_000 });
    if (coupon.valid !== true || coupon.percent_off !== AMBASSADOR_FRIEND_DISCOUNT[interval] || coupon.duration !== "once" || coupon.amount_off != null) {
      console.error("Ambassador friend coupon does not match; checkout continues without it", {
        interval, valid: coupon.valid ?? null, percentOff: coupon.percent_off ?? null, amountOff: coupon.amount_off ?? null, duration: coupon.duration ?? null,
      });
      return null;
    }
    return coupon.id;
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code === "resource_missing") {
      console.error("Ambassador friend coupon not found; checkout continues without it", { interval });
      return null;
    }
    console.error("Ambassador friend coupon could not be read", { error: error instanceof Error ? error.name : "unknown" });
    throw new AmbassadorFriendDiscountUnavailableError();
  }
}
