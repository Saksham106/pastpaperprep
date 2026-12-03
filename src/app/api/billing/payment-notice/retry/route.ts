import { NextResponse } from "next/server";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { findFailedRenewal, listSubscriptionsWithLatestInvoice, paymentFailureReason, readPaymentFailureReason, retryAllowed } from "@/lib/payment-failed-notice";
import { createStripeClient } from "@/lib/stripe";
import { getStripeConfig, isStripeBillingEnabled } from "@/lib/stripe-config";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };
const INVOICE_ID = /^in_[A-Za-z0-9]{8,64}$/;
const MAX_PAGES = 5;
/** One real charge attempt per bill per window: repeat clicks inside it replay Stripe's first answer. */
const RETRY_WINDOW_SECONDS = 120;
/** Errors after which the charge may or may not have happened. */
const UNCLEAR_ERRORS = new Set(["StripeConnectionError", "StripeAPIError"]);

function json(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

/**
 * "Retry my card": charges the failed renewal again with the saved payment method, right now.
 *
 * The browser only names the bill it is showing. The server re-derives everything else from the
 * signed-in account: the mapped Stripe customer, the failed renewal it would show (same pick and
 * ownership rules as the notice), its saved card, and a failure reason a retry can fix. A different
 * or stale bill gets 409 with no charge. "paid" is only returned after reading the invoice back from Stripe.
 */
async function handlePOST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ error: "Authentication required" }, 401);
  // JSON only: a cross-site form can't send this content type without a CORS preflight.
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return json({ error: "Invalid request" }, 415);
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Invalid request" }, 400);
  const invoiceId = (body as { invoiceId?: unknown }).invoiceId;
  if (typeof invoiceId !== "string" || !INVOICE_ID.test(invoiceId)) return json({ error: "Invalid invoice" }, 400);
  if (!isStripeBillingEnabled()) return json({ error: "Billing is not available" }, 503);

  try {
    const admin = createAdminClient();
    const { data: customerId, error } = await admin.rpc("get_stripe_customer_id", { p_user_id: user.id });
    if (error) throw error;
    if (typeof customerId !== "string" || !customerId) return json({ status: "stale" }, 409);

    const stripe = createStripeClient(getStripeConfig().secretKey);
    const subscriptions = await listSubscriptionsWithLatestInvoice(stripe, customerId, MAX_PAGES);

    const nowSeconds = Math.floor(Date.now() / 1000);
    const renewal = findFailedRenewal(subscriptions, { customerId, userId: user.id, nowSeconds });
    // Only the bill this account would be shown right now; anything else is stale or not theirs.
    if (!renewal || renewal.notice.invoiceId !== invoiceId) return json({ status: "stale" }, 409);
    const reason = await readPaymentFailureReason(stripe, invoiceId);
    const paymentMethod = renewal.paymentMethodId;
    if (!paymentMethod || !retryAllowed(reason, renewal.hasSavedMethod)) return json({ status: "not_retryable", reason }, 409);

    let declinedReason: ReturnType<typeof paymentFailureReason> = null;
    let declined = false;
    // A timeout or Stripe-side error may still have charged: settle it from the invoice below, never as "failed".
    let unclear = false;
    try {
      // Bound to the subscription's saved card, the one Stripe's own retries use; never another card on file.
      await stripe.invoices.pay(invoiceId, { off_session: true, payment_method: paymentMethod }, {
        idempotencyKey: `pastpaperprep-renewal-retry-${invoiceId}-${paymentMethod}-${Math.floor(nowSeconds / RETRY_WINDOW_SECONDS)}`,
        timeout: 30_000,
      });
    } catch (cause) {
      const stripeError = cause as { type?: unknown; code?: unknown; statusCode?: unknown; decline_code?: unknown; payment_method?: { type?: unknown } | null };
      if (stripeError?.type === "StripeCardError") {
        declined = true;
        declinedReason = paymentFailureReason(stripeError) ?? "declined";
      } else if (stripeError?.code === "invoice_already_paid") {
        // Paid meanwhile: the read-back below confirms it.
      } else if (UNCLEAR_ERRORS.has(String(stripeError?.type)) || (typeof stripeError?.statusCode === "number" && stripeError.statusCode >= 500)) {
        unclear = true;
      } else {
        throw cause;
      }
    }

    // Whatever the call said, Stripe's invoice is the truth.
    let invoice: Awaited<ReturnType<typeof stripe.invoices.retrieve>>;
    try {
      invoice = await stripe.invoices.retrieve(invoiceId, {}, { timeout: 10_000 });
    } catch (cause) {
      // The charge may be going through; the browser re-checks this exact bill rather than offering another try.
      if (unclear) return json({ status: "pending" }, 202);
      throw cause;
    }
    const invoiceCustomer = typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
    if (invoice.id === invoiceId && invoiceCustomer === customerId && invoice.status === "paid") return json({ status: "paid" });
    if (declined) return json({ status: "declined", reason: declinedReason });
    return json({ status: "pending" }, 202);
  } catch (error) {
    console.error("Renewal retry failed", error instanceof Error ? { name: error.name } : { type: typeof error });
    return json({ error: "Retry is temporarily unavailable" }, 503);
  }
}

export const POST = withFailureReporting("/api/billing/payment-notice/retry", handlePOST);
