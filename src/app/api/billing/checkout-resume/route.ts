import { NextResponse } from "next/server";
import { hasBankAccess, type AccessEntitlement } from "@/lib/access";
import { getBillingBanks, getEntitlementBanks } from "@/lib/banks";
import { LAPSED_SUBSCRIPTION_STATUSES } from "@/lib/checkout-errors";
import { checkoutPlanSummary, findResumableCheckout, RESUME_WINDOW_SECONDS } from "@/lib/checkout-resume";
import { fetchAccessEntitlements } from "@/lib/custom-bundle-access";
import { hasLapsedSubscription } from "@/lib/payment-failed-notice";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { createStripeClient } from "@/lib/stripe";
import { listCustomerSubscriptions } from "@/lib/stripe-customer-subscriptions";
import { getStripeConfig, isStripeBillingEnabled } from "@/lib/stripe-config";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

/**
 * Read-only: did the signed-in student leave a subscription checkout unpaid in the last 7 days,
 * with no plan since? Returns the plan they picked so the app can offer to reopen checkout.
 * Students with paid access, or with an unpaid bill (checkout would refuse), get nothing.
 * The button posts to /api/billing/checkout, which re-validates everything.
 */
async function handleGET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401, headers: NO_STORE });
  const none = NextResponse.json({ resume: null }, { headers: NO_STORE });
  if (!isStripeBillingEnabled()) return none;

  try {
    // Anyone with access already has a plan; this avoids a Stripe call for every subscriber.
    const access = await fetchAccessEntitlements(supabase as never, user.id);
    if (access.error) throw access.error;
    const entitlements = access.rows as AccessEntitlement[];
    if (getEntitlementBanks().some(({ slug }) => hasBankAccess(slug, entitlements))) return none;

    const admin = createAdminClient();
    const { data: customerId, error } = await admin.rpc("get_stripe_customer_id", { p_user_id: user.id });
    if (error) throw error;
    if (typeof customerId !== "string" || !customerId) return none;

    const stripe = createStripeClient(getStripeConfig().secretKey);
    const nowSeconds = Math.floor(Date.now() / 1000);
    // Newest first; a student opens a handful of sessions at most, so one page is enough.
    const sessions = await stripe.checkout.sessions.list({ customer: customerId, created: { gte: nowSeconds - RESUME_WINDOW_SECONDS }, limit: 100 });
    const banks = getBillingBanks();
    const resume = findResumableCheckout(sessions.data, { userId: user.id, nowSeconds, knownBankIds: new Set(banks.map(({ slug }) => slug)) });
    // Label and today's price are worked out here so bank pages don't ship the bank catalogue.
    const summary = resume ? checkoutPlanSummary(resume, banks) : null;
    if (!resume || !summary) return none;
    // An unpaid bill blocks every new checkout; the failed-payment notice handles that case.
    if (hasLapsedSubscription(await listCustomerSubscriptions(stripe, customerId), LAPSED_SUBSCRIPTION_STATUSES)) return none;
    // Annual leavers also get a monthly option, priced the same way.
    const monthlyPrice = resume.interval === "annual" ? checkoutPlanSummary({ ...resume, interval: "monthly" }, banks)?.price : undefined;
    return NextResponse.json({ resume: { ...resume, ...summary, ...(monthlyPrice ? { monthlyPrice } : {}) } }, { headers: NO_STORE });
  } catch (error) {
    console.error("Checkout resume read failed", error instanceof Error ? { name: error.name } : { type: typeof error });
    return NextResponse.json({ error: "Checkout status is temporarily unavailable" }, { status: 503, headers: NO_STORE });
  }
}

export const GET = withFailureReporting("/api/billing/checkout-resume", handleGET);
