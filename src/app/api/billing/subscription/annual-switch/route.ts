import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { ANNUAL_SALE, isAnnualSaleWindow } from "@/lib/annual-sale";
import { AnnualSaleUnavailableError } from "@/lib/annual-sale-checkout";
import { AnnualSwitchConflict, createAnnualSwitchQuote, type AnnualSwitchQuote } from "@/lib/annual-sale-switch";
import { createStripeClient } from "@/lib/stripe";
import { getStripeConfig, isStripeBillingEnabled } from "@/lib/stripe-config";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { withFailureReporting } from "@/lib/route-failure-reporting";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store, max-age=0", "Referrer-Policy": "no-referrer" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
class Conflict extends Error {}

/**
 * What the browser was shown and sends back. Confirm re-quotes and proceeds only if the plan it
 * would change is the same one (subscription, item, product, banks, current period, prices, coupon)
 * and today's charge is not above the amount shown.
 */
type Snapshot = {
  quotedAt: number; amountDueTodayCents: number; currency: string; firstYearCents: number;
  subscriptionId: string; itemId: string; currentPriceId: string; currentPeriodEnd: number; productId: string; bankIds: string;
  targetPriceId: string; quantity: number; couponId: string;
};
const BOUND_KEYS = ["currency", "firstYearCents", "subscriptionId", "itemId", "currentPriceId", "currentPeriodEnd", "productId", "bankIds", "targetPriceId", "quantity", "couponId"] as const;
const snapshotOf = (quote: AnnualSwitchQuote): Snapshot => ({
  quotedAt: quote.quotedAt, amountDueTodayCents: quote.amountDueTodayCents, currency: quote.currency, firstYearCents: quote.firstYearCents,
  subscriptionId: quote.subscription.id, itemId: quote.item.id, currentPriceId: quote.current.priceId, currentPeriodEnd: quote.currentPeriodEnd,
  productId: quote.current.productId, bankIds: (quote.current.selectedBankIds ?? []).join(","),
  targetPriceId: quote.target.priceId, quantity: quote.target.quantity, couponId: quote.couponId,
});
const stillQuoted = (fresh: Snapshot, shown: Snapshot) => BOUND_KEYS.every((key) => fresh[key] === shown[key]) && fresh.amountDueTodayCents <= shown.amountDueTodayCents;
// readEditableCurrentPlan / resolveAccountPlanTarget refusals: the plan can't be switched here (409, not an outage).
const EDITOR_ERRORS = [
  "Subscription is not editable", "Expected exactly one subscription item", "Subscription price is not currently editable", "Unsupported billing interval", "Bank is unavailable",
  "Invalid subscription quantity", "Unsupported Stripe interval", "Missing subscription product metadata", "Inconsistent subscription metadata", "Missing custom bundle metadata",
  "Unexpected All Access bank metadata", "Missing selected bank metadata", "Invalid selected bank metadata", "Invalid custom bundle selection", "Unexpected fixed bank selection",
  "Invalid fixed bank quantity", "Fixed product does not identify exactly one available bank",
];

async function loadSubscription(stripe: Stripe, customerId: string, userId: string) {
  const [subscriptions, sessions] = await Promise.all([
    stripe.subscriptions.list({ customer: customerId, status: "all", limit: 100 }),
    stripe.checkout.sessions.list({ customer: customerId, status: "open", limit: 100 }),
  ]);
  if (subscriptions.has_more || sessions.has_more) throw new Conflict("Billing state exceeds the safe limit");
  if (subscriptions.data.some((s) => (typeof s.customer === "string" ? s.customer : s.customer.id) !== customerId || s.metadata?.user_id !== userId)) throw new Conflict("Stripe billing owner mismatch");
  const active = subscriptions.data.filter((s) => s.status === "active");
  if (active.length !== 1 || subscriptions.data.some((s) => s.status !== "active" && s.status !== "canceled" && s.status !== "incomplete_expired")) throw new Conflict("Exactly one active subscription is required");
  if (sessions.data.length) throw new Conflict("An open Checkout session must be resolved first");
  return active[0];
}

function isSnapshot(value: unknown): value is Snapshot {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return ["quotedAt", "amountDueTodayCents", "firstYearCents", "currentPeriodEnd", "quantity"].every((key) => Number.isSafeInteger(v[key]))
    && ["currency", "subscriptionId", "itemId", "currentPriceId", "productId", "targetPriceId", "couponId"].every((key) => typeof v[key] === "string" && (v[key] as string).length > 0 && (v[key] as string).length < 200)
    && typeof v.bankIds === "string" && v.bankIds.length < 400;
}

async function handlePOST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return json({ error: "Origin not allowed" }, 403);
  if (process.env.STRIPE_PLAN_EDITOR_ENABLED !== "true") return json({ error: "Plan editor is unavailable" }, 404);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ error: "Authentication required" }, 401);
  if (!isStripeBillingEnabled()) return json({ error: "Billing is not available" }, 503);
  let body: { intent?: unknown; snapshot?: unknown };
  try { body = await request.json() as typeof body; } catch { return json({ error: "Invalid JSON" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body) || (body.intent !== "preview" && body.intent !== "confirm")) return json({ error: "Invalid request" }, 400);
  if (body.intent === "confirm" && !isSnapshot(body.snapshot)) return json({ error: "Invalid quote snapshot" }, 400);
  const nowSeconds = Math.floor(Date.now() / 1000);
  const snap = body.intent === "confirm" ? body.snapshot as Snapshot : null;
  if (snap && (snap.quotedAt > nowSeconds + 5 || nowSeconds - snap.quotedAt > 300)) return json({ error: "Quote has expired; preview again" }, 409);

  const admin = createAdminClient();
  const intentId = randomUUID();
  let held = false;
  let providerAttempted = false;
  try {
    const config = getStripeConfig();
    const { data: customerId, error: mappingError } = await admin.rpc("get_stripe_customer_id", { p_user_id: user.id });
    if (mappingError) throw mappingError;
    if (typeof customerId !== "string" || !customerId) return json({ error: "No billing account found" }, 404);
    const stripe = createStripeClient(config.secretKey);

    if (!snap) {
      const subscription = await loadSubscription(stripe, customerId, user.id);
      const quote = await createAnnualSwitchQuote({ stripe, admin: admin as never, userId: user.id, customerId, subscription, config, now: Date.now() });
      return json({
        estimate: { amountDueTodayCents: quote.amountDueTodayCents, creditCents: quote.creditCents, taxesCents: quote.taxesCents, accountCreditCents: quote.accountCreditCents, firstYearCents: quote.firstYearCents, renewsAtCents: quote.renewsAtCents, percentOff: quote.percentOff, currency: quote.currency, isEstimate: true },
        snapshot: snapshotOf(quote),
      });
    }

    // Confirm: the same per-user lock as Checkout and plan changes, then a fresh quote of the same plan.
    const { data: reserved, error: reserveError } = await admin.rpc("reserve_billing_checkout", { p_user_id: user.id, p_intent_id: intentId });
    if (reserveError) throw reserveError;
    if (reserved !== true) throw new Conflict("Another billing operation is in progress");
    held = true;
    const subscription = await loadSubscription(stripe, customerId, user.id);
    const quote = await createAnnualSwitchQuote({ stripe, admin: admin as never, userId: user.id, customerId, subscription, config, now: Date.now() });
    if (!stillQuoted(snapshotOf(quote), snap)) throw new Conflict("Quote changed; preview again");
    // The quote's Stripe calls take seconds; the sale can end during them. Check again right before charging.
    if (!isAnnualSaleWindow(Date.now())) throw new AnnualSwitchConflict("The annual sale has ended");
    const confirmStartedAt = Math.floor(Date.now() / 1000);
    const metadata: Record<string, string> = { ...subscription.metadata, billing_interval: "annual", price_id: quote.target.priceId, annual_sale: ANNUAL_SALE.id };
    providerAttempted = true;
    // pending_if_incomplete: the plan only becomes annual once this invoice is paid; a declined card
    // leaves the monthly plan exactly as it was (Stripe drops the pending change after ~23 hours).
    await stripe.subscriptions.update(subscription.id, {
      items: [{ id: quote.item.id, price: quote.target.priceId, quantity: quote.target.quantity }],
      discounts: [{ coupon: quote.couponId }],
      metadata,
      payment_behavior: "pending_if_incomplete",
      proration_behavior: "always_invoice",
      // A full year from today in flexible billing mode (see createAnnualSwitchQuote).
      billing_cycle_anchor: "now",
    }, { idempotencyKey: `pastpaperprep-annual-switch-${user.id}-${intentId}`, timeout: 30000 });
    const result = await stripe.subscriptions.retrieve(subscription.id);
    const resultItem = result.items?.data?.length === 1 ? result.items.data[0] : null;
    const priceOf = (item: { price?: string | { id?: string } | null } | null | undefined) => typeof item?.price === "string" ? item.price : item?.price?.id;
    if (result.id !== subscription.id || (typeof result.customer === "string" ? result.customer : result.customer.id) !== customerId || result.metadata?.user_id !== user.id || result.status !== "active" || result.schedule || !resultItem || resultItem.id !== quote.item.id) {
      throw new Error("Subscription update readback mismatch");
    }
    // The invoice this update created: same customer and subscription, an off-cycle update invoice,
    // in dollars, created now, and not above the amount the student was shown. Only a verified
    // invoice is offered as a pay link or reported as a receipt.
    const invoiceId = typeof result.latest_invoice === "string" ? result.latest_invoice : result.latest_invoice?.id;
    let invoice: Stripe.Invoice | null = null;
    if (invoiceId) {
      try {
        const candidate = await stripe.invoices.retrieve(invoiceId);
        const parent = candidate.parent?.subscription_details?.subscription;
        const invoiceSubscription = typeof parent === "string" ? parent : parent?.id;
        if ((typeof candidate.customer === "string" ? candidate.customer : candidate.customer?.id) === customerId && invoiceSubscription === subscription.id
          && candidate.billing_reason === "subscription_update" && candidate.currency === "usd" && candidate.created >= confirmStartedAt - 60) invoice = candidate;
      } catch { /* Reported as unverified below. */ }
    }
    if (invoice && (invoice.amount_due > snap.amountDueTodayCents || invoice.total > snap.amountDueTodayCents + quote.accountCreditCents)) {
      console.error("Annual sale switch invoice is above the quoted amount", { quoted: snap.amountDueTodayCents, due: invoice.amount_due });
    }
    let payUrl: string | null = null;
    if (result.pending_update) {
      const pending = result.pending_update;
      if (priceOf(resultItem) !== quote.current.priceId || result.metadata?.billing_interval !== subscription.metadata.billing_interval) throw new Error("Current subscription changed before payment");
      if (!pending.subscription_items?.some((item) => item.id === quote.item.id && priceOf(item) === quote.target.priceId && item.quantity === quote.target.quantity)
        || !pending.discounts?.length
        || pending.metadata?.billing_interval !== "annual" || pending.metadata?.price_id !== quote.target.priceId || pending.metadata?.annual_sale !== ANNUAL_SALE.id) {
        throw new Error("Pending subscription update mismatch");
      }
      // Declined or waiting on 3D Secure: Stripe's own page for exactly this invoice, at most the shown amount.
      const url = invoice?.hosted_invoice_url;
      if (invoice && invoice.status === "open" && invoice.amount_due <= snap.amountDueTodayCents && typeof url === "string" && url.startsWith("https://invoice.stripe.com/")) payUrl = url;
    } else {
      const yearDays = (resultItem.current_period_end - resultItem.current_period_start) / 86_400;
      if (priceOf(resultItem) !== quote.target.priceId || resultItem.quantity !== quote.target.quantity || result.metadata?.billing_interval !== "annual" || result.metadata?.price_id !== quote.target.priceId || result.metadata?.product_id !== quote.current.productId) {
        throw new Error("Applied subscription update mismatch");
      }
      if (!(yearDays >= 364.9 && yearDays <= 366.1)) console.error("Annual sale switch period is not a full year", { days: yearDays });
    }
    const { data: released, error: releaseError } = await admin.rpc("release_billing_checkout", { p_user_id: user.id, p_intent_id: intentId });
    if (releaseError || released !== true) throw new Error("Billing reservation release failed");
    held = false;
    if (result.pending_update) return json({ status: "pending", ...(payUrl ? { payUrl } : {}) });
    // The receipt is the verified paid invoice, never the estimate.
    return json({ status: "processing", ...(invoice && invoice.status === "paid" ? { chargedCents: invoice.amount_paid } : {}) });
  } catch (error) {
    if (held && !providerAttempted) {
      const { data: released, error: releaseError } = await admin.rpc("release_billing_checkout", { p_user_id: user.id, p_intent_id: intentId });
      if (releaseError || released !== true) console.error("Billing reservation cleanup failed");
    }
    if (error instanceof AnnualSaleUnavailableError) return json({ error: "The sale price is not available right now", code: "SALE_UNAVAILABLE" }, 503);
    if (error instanceof Conflict || error instanceof AnnualSwitchConflict || error instanceof Error && EDITOR_ERRORS.includes(error.message)) return json({ error: error.message }, 409);
    console.error("Annual sale switch failed", error instanceof Error ? { name: error.name } : { type: typeof error });
    return json({ error: "Switching to annual is temporarily unavailable" }, 503);
  }
}

export const POST = withFailureReporting("/api/billing/subscription/annual-switch", handlePOST);
