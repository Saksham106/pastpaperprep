import { NextResponse } from "next/server";
import { findAccessEndingNotice, otherAccessOutlasts, planEditableWith, reminderMode, type ReminderSubscription } from "@/lib/access-end-reminder";
import { LAPSED_SUBSCRIPTION_STATUSES } from "@/lib/checkout-errors";
import { safeFailureCode } from "@/lib/safe-failure-code";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { findFailedRenewal, hasLapsedSubscription, readPaymentFailureReason, withFailureReason } from "@/lib/payment-failed-notice";
import { createStripeClient } from "@/lib/stripe";
import { listCustomerSubscriptions } from "@/lib/stripe-customer-subscriptions";
import { getStripeConfig, isStripeBillingEnabled } from "@/lib/stripe-config";
import { serverLog } from "@/lib/server-logs";
import { hasOpenBilling } from "@/lib/subscription-lifecycle";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };
const INVOICE_ID = /^in_[A-Za-z0-9]{8,64}$/;

/**
 * Read-only: is the signed-in account's latest renewal unpaid, and would checkout still refuse a
 * purchase? Reads Stripe live, because the synced subscription row stores a past-due renewal as
 * "active" during the grace window. Accounts with no Stripe customer return early without a
 * Stripe call.
 *
 * `?invoice=in_…` also reports whether that exact invoice, under this account's customer, is now
 * paid. The checkout step uses it so "Payment received" is only ever said about a verified payment.
 */
async function handleGET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401, headers: NO_STORE });
  const invoiceParam = new URL(request.url).searchParams.get("invoice");
  if (invoiceParam !== null && !INVOICE_ID.test(invoiceParam)) return NextResponse.json({ error: "Invalid invoice" }, { status: 400, headers: NO_STORE });
  const clear = { notice: null, ending: null, purchaseBlocked: false, ...(invoiceParam ? { invoicePaid: false } : {}) };
  if (!isStripeBillingEnabled()) return NextResponse.json(clear, { headers: NO_STORE });

  try {
    const admin = createAdminClient();
    const { data: customerId, error } = await admin.rpc("get_stripe_customer_id", { p_user_id: user.id });
    if (error) throw error;
    if (typeof customerId !== "string" || !customerId) return NextResponse.json(clear, { headers: NO_STORE });

    const stripeConfig = getStripeConfig();
    const stripe = createStripeClient(stripeConfig.secretKey);
    // Shared with Pepper's account note (stripe-customer-subscriptions.ts): every status, latest invoice expanded.
    const subscriptions = await listCustomerSubscriptions(stripe, customerId);

    let invoicePaid: boolean | undefined;
    if (invoiceParam) {
      try {
        const invoice = await stripe.invoices.retrieve(invoiceParam);
        const invoiceCustomer = typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
        invoicePaid = invoice.id === invoiceParam && invoiceCustomer === customerId && invoice.status === "paid";
      } catch (cause) {
        // Another account's or a deleted invoice reads as "not paid", never as an error that reveals it.
        if ((cause as { code?: unknown })?.code !== "resource_missing") throw cause;
        invoicePaid = false;
      }
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    const renewal = findFailedRenewal(subscriptions, { customerId, userId: user.id, nowSeconds });
    // Why it failed, so the notice can say so; a failed read just leaves the reason out.
    const notice = renewal ? withFailureReason(renewal, await readPaymentFailureReason(stripe, renewal.notice.invoiceId)) : null;
    // "Your plan ends soon": only with reminders switched on, and never beside an unpaid bill.
    let ending = !notice && reminderMode() === "send" && process.env.STRIPE_PLAN_EDITOR_ENABLED === "true"
      ? findAccessEndingNotice(subscriptions as unknown as ReminderSubscription[], { customerId, userId: user.id, nowSeconds }, planEditableWith(stripeConfig))
      : null;
    if (ending) {
      // Lifetime or complimentary All Access keeps the student studying: nothing is ending for them.
      const { data: entitlements, error: entitlementError } = await admin.from("entitlements").select("product_id,status,source,expires_at").eq("user_id", user.id);
      // A failed read hides the strip; log it so a permissions or schema break can't stay silent.
      if (entitlementError) serverLog("error", "payment_notice_entitlement_read_failed", { failure_code: safeFailureCode(entitlementError) });
      if (entitlementError || otherAccessOutlasts(entitlements ?? [], Date.parse(ending.endsAt) / 1000)) ending = null;
      // Same guard as the undo: with an open Checkout or bill, "Keep my plan" would be refused, so don't offer it.
      else if (await hasOpenBilling(stripe, customerId).catch(() => true)) ending = null;
    }
    return NextResponse.json({
      notice,
      ending,
      purchaseBlocked: hasLapsedSubscription(subscriptions, LAPSED_SUBSCRIPTION_STATUSES),
      ...(invoiceParam ? { invoicePaid } : {}),
    }, { headers: NO_STORE });
  } catch (error) {
    console.error("Payment notice read failed", error instanceof Error ? { name: error.name } : { type: typeof error });
    return NextResponse.json({ error: "Payment status is temporarily unavailable" }, { status: 503, headers: NO_STORE });
  }
}

export const GET = withFailureReporting("/api/billing/payment-notice", handleGET);
