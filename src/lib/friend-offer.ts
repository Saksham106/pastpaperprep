import { AMBASSADOR_FRIEND_DISCOUNT } from "@/lib/ambassador-hub";

/**
 * A display-only hint that this browser followed an ambassador's invite, so the CDN-served pricing page can show
 * the friend discount without a server call. It grants nothing: checkout decides eligibility from the database
 * (the invite cookie bound at sign-up, no earlier Stripe purchase). Signed-in visitors use the server's answer instead.
 */
export const FRIEND_OFFER_COOKIE = "ppp_friend_offer";

/** Which billing intervals carry a friend discount (each needs its coupon configured). */
export type FriendOffer = { monthly: boolean; annual: boolean };

export function encodeFriendOffer(offer: FriendOffer): string | null {
  const value = `${offer.monthly ? "m" : ""}${offer.annual ? "a" : ""}`;
  return value || null;
}

export function parseFriendOffer(value: string | null | undefined): FriendOffer | null {
  if (value !== "m" && value !== "a" && value !== "ma") return null;
  return { monthly: value.includes("m"), annual: value.includes("a") };
}

export function readFriendOfferCookie(cookieHeader: string): FriendOffer | null {
  const part = cookieHeader.split(";").map((item) => item.trim()).find((item) => item.startsWith(`${FRIEND_OFFER_COOKIE}=`));
  return parseFriendOffer(part?.slice(FRIEND_OFFER_COOKIE.length + 1));
}

/** "50% off your first month or 20% off your first year", limited to what is configured. */
export function friendOfferText(offer: FriendOffer): string {
  const parts = [
    offer.monthly ? `${AMBASSADOR_FRIEND_DISCOUNT.monthly}% off your first month` : null,
    offer.annual ? `${AMBASSADOR_FRIEND_DISCOUNT.annual}% off your first year` : null,
  ].filter(Boolean);
  return parts.join(" or ");
}
