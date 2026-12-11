import "server-only";
import { AMBASSADOR_FRIEND_DISCOUNT_CENTS } from "@/lib/ambassador-hub";

/**
 * The ambassador friend discount: a fixed amount off a referred friend's first payment, whatever the plan or interval
 * (a percentage fair on a monthly plan is far too generous on an annual one). On only when the coupon env var is set.
 *
 * Eligibility is the database's call (`ambassador_friend_discount_eligible`): the buyer was referred by an accepted
 * ambassador and has never had a Stripe purchase. The coupon is read back and must be exactly the advertised amount,
 * once, in USD. Unlike the annual sale, any problem falls back to the normal checkout (with the promotion-code box):
 * no price was shown for this discount, so a missing one must never block a purchase.
 */
export const AMBASSADOR_FRIEND_COUPON_ENV = "STRIPE_AMBASSADOR_FRIEND_COUPON_ID";

type CouponReader = {
  coupons: { retrieve(id: string, params?: object, options?: { timeout?: number }): Promise<{ id: string; valid?: boolean | null; percent_off?: number | null; amount_off?: number | null; currency?: string | null; duration?: string | null }> };
};
type EligibilityReader = { rpc(name: "ambassador_friend_discount_eligible", args: { p_user_id: string }): PromiseLike<{ data: unknown; error: unknown }> };

export async function resolveAmbassadorFriendCoupon(stripe: CouponReader, admin: unknown, userId: string, environment: Record<string, string | undefined>): Promise<string | null> {
  const couponId = environment[AMBASSADOR_FRIEND_COUPON_ENV]?.trim();
  if (!couponId) return null;
  try {
    const { data, error } = await (admin as EligibilityReader).rpc("ambassador_friend_discount_eligible", { p_user_id: userId });
    if (error || data !== true) return null;
    const coupon = await stripe.coupons.retrieve(couponId, {}, { timeout: 10_000 });
    if (coupon.valid !== true || coupon.amount_off !== AMBASSADOR_FRIEND_DISCOUNT_CENTS || coupon.currency !== "usd" || coupon.duration !== "once" || coupon.percent_off != null) {
      console.error("Ambassador friend coupon does not match; checkout continues without it", {
        valid: coupon.valid ?? null, amountOff: coupon.amount_off ?? null, currency: coupon.currency ?? null, duration: coupon.duration ?? null,
      });
      return null;
    }
    return coupon.id;
  } catch (error) {
    console.error("Ambassador friend coupon unavailable; checkout continues without it", { error: error instanceof Error ? error.name : "unknown" });
    return null;
  }
}
