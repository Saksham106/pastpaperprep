import { NextResponse, type NextRequest } from "next/server";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { getBillingBanks, getEntitlementBanks } from "@/lib/banks";
import { fetchAccessEntitlements } from "@/lib/custom-bundle-access";
import { isFutureIssuedJwtError } from "@/lib/access-recovery";
import { captureServerException } from "@/lib/server-error-tracking";
import { parentPayLinkEnabled } from "@/lib/parent-pay";
import { ambassadorFriendDiscountIntervals } from "@/lib/ambassador-friend-discount";
import { REFERRAL_COOKIE } from "@/lib/referral";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolvePricingAccount, SIGNED_OUT_PRICING_ACCOUNT, type PricingEntitlementRow } from "@/lib/pricing-account";
import { hasSupabaseAuthCookie } from "@/lib/supabase/proxy";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

/**
 * The friend discount this signed-in buyer would get at checkout, for display. Only asked when the browser still
 * carries an invite cookie, so ordinary visits cost nothing extra; any failure just hides the hint.
 */
async function friendDiscountFor(request: NextRequest, userId: string) {
  if (!request.cookies.get(REFERRAL_COOKIE)?.value) return null;
  const intervals = ambassadorFriendDiscountIntervals(process.env);
  if (!intervals.monthly && !intervals.annual) return null;
  try {
    const { data, error } = await createAdminClient().rpc("ambassador_friend_discount_eligible", { p_user_id: userId });
    return !error && data === true ? intervals : null;
  } catch {
    return null;
  }
}

/** The signed-in plan state for the CDN-served pricing page. Display only; checkout re-verifies. */
async function handleGET(request: NextRequest) {
  // Anonymous visitors stay local: no Supabase client, auth call or database read.
  if (!hasSupabaseAuthCookie(request.cookies.getAll())) return NextResponse.json(SIGNED_OUT_PRICING_ACCOUNT, { headers: NO_STORE });

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = typeof claimsData?.claims?.sub === "string" ? claimsData.claims.sub : null;
  if (!userId) return NextResponse.json(SIGNED_OUT_PRICING_ACCOUNT, { headers: NO_STORE });

  const result = await fetchAccessEntitlements(supabase as never, userId);
  if (result.error) {
    // PostgREST 14.5 can retain a stale JWT validation clock. Its PGRST303
    // may outlast the bounded read retry; never guess the subscriber's access
    // or offer checkout when the access lookup could not be completed.
    if (isFutureIssuedJwtError(result.error)) {
      captureServerException(new Error("Access verification failed"), {
        route: "/pricing", route_type: "render", stage: "entitlement",
        storage_provider: "supabase", error_code: "PGRST303", user_id: userId,
      });
      return NextResponse.json({ error: "access_check_delayed" }, { status: 503, headers: NO_STORE });
    }
    throw result.error;
  }
  const account = resolvePricingAccount(result.rows as PricingEntitlementRow[], getBillingBanks(), getEntitlementBanks());
  const friendDiscount = account.hasPaidAccess ? null : await friendDiscountFor(request, userId);
  return NextResponse.json({ ...account, ...(parentPayLinkEnabled() ? { parentPay: true } : {}), ...(friendDiscount ? { friendDiscount } : {}) }, { headers: NO_STORE });
}

export const GET = withFailureReporting("/api/pricing/account", handleGET);
