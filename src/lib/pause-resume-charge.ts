import type Stripe from "stripe";
import { addBillingMonths, PAUSE_RESUME_MARGIN_MS, PAUSE_RESUMES_AT_KEY } from "@/lib/subscription-pause";

/**
 * Early resume for subscriptions on Stripe's flexible billing mode.
 *
 * In flexible mode Stripe counts a voided paused month as already billed, so restarting the billing cycle either
 * charges nothing (`proration_behavior: none`) or only the days past the old period end (`always_invoice`).
 * So the month is charged first as a separate one-off invoice for the full plan price, and the pause is lifted
 * (billing date restarted today, no Stripe charge) only after that payment has gone through.
 *
 * One logical resume per subscription: before anything is charged, the subscription records the invoice in
 * progress (`pause_resume_pending`). A retry, the route's next request or the webhook first settles that invoice
 * (paid → finish the resume; void → clear) so a second charge can't start while the first is unresolved.
 */

/** Subscription metadata: the one-off invoice that paid for the period started by an early resume. */
export const RESUME_INVOICE_KEY = "pause_resume_invoice";
/** Subscription metadata: a resume invoice that exists but isn't settled into a finished resume yet. */
export const RESUME_PENDING_KEY = "pause_resume_pending";
export const RESUME_INVOICE_PURPOSE = "pause_resume";
const SKEW_MS = 60_000;
/** The restarted period starts within this of the resume write that records the invoice. */
const TRANSITION_TOLERANCE_SECONDS = 5 * 60;

export class ResumePaymentDeclined extends Error {}
export class ResumeUnavailable extends Error {}
/** The outcome isn't known yet (a void or a resume step couldn't be confirmed). The pending record stays. */
export class ResumeUnresolved extends Error {}
/** The resume definitely couldn't be applied, and the payment was refunded (refund accepted by Stripe). */
export class ResumeRefunded extends Error {}

const idOf = (value: unknown): string | null => typeof value === "string" ? value : value && typeof value === "object" && typeof (value as { id?: unknown }).id === "string" ? (value as { id: string }).id : null;
const itemOf = (subscription: Stripe.Subscription) => subscription.items?.data?.length === 1 ? subscription.items.data[0] : null;

type ChargeInput = { intentId: string; amountCents: number; currency: string; nowMs: number };

export async function chargeAndResumeFlexible(stripe: Stripe, subscription: Stripe.Subscription, input: ChargeInput): Promise<{ invoiceId: string }> {
  const customer = idOf(subscription.customer);
  const item = itemOf(subscription);
  const paymentMethod = idOf(subscription.default_payment_method);

  // 0) Settle any earlier attempt first. Never start a second charge while one might have gone through.
  const pending = subscription.metadata?.[RESUME_PENDING_KEY];
  if (pending) {
    const earlier = await stripe.invoices.retrieve(pending);
    if (earlier.status === "paid") {
      if (!(await paymentIntact(stripe, earlier))) throw new ResumeUnresolved("Earlier resume payment was refunded or disputed");
      await completeResumeTransition(stripe, subscription.id, earlier.id, input.nowMs);
      return { invoiceId: earlier.id };
    }
    if (!(await settleUnpaid(stripe, earlier))) throw new ResumeUnresolved("Earlier resume invoice isn't settled yet");
    await clearPending(stripe, subscription.id, pending);
  }

  // Only a paused plan can be resumed; an already-resumed one must never be charged again.
  if (!subscription.pause_collection) throw new ResumeUnavailable("This plan isn't paused");
  if (!customer || !item || !paymentMethod) throw new ResumeUnavailable("No saved card on this plan");
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) throw new ResumeUnavailable("Plan price unavailable");
  const metadata = {
    purpose: RESUME_INVOICE_PURPOSE, subscription_id: subscription.id, user_id: subscription.metadata?.user_id ?? "",
    expected_amount: String(input.amountCents), currency: input.currency, subscription_item: item.id, price_id: item.price.id,
    quantity: String(item.quantity ?? ""), intent_id: input.intentId,
  };
  const key = (step: string) => ({ idempotencyKey: `pastpaperprep-resume-${step}-${input.intentId}`, timeout: 30_000 });

  // 1) Draft the month's invoice and record it on the subscription before anything can be charged.
  const invoice = await stripe.invoices.create({
    customer, collection_method: "charge_automatically", auto_advance: false, pending_invoice_items_behavior: "exclude",
    currency: input.currency, default_payment_method: paymentMethod, discounts: [], description: "PastPaperPrep: your plan restarts today", metadata,
  }, key("invoice"));
  try {
    await stripe.subscriptions.update(subscription.id, { metadata: { [RESUME_PENDING_KEY]: invoice.id } }, key("pending"));
  } catch (error) {
    await stripe.invoices.del(invoice.id).catch(() => undefined);
    throw error;
  }
  await stripe.invoiceItems.create({ customer, invoice: invoice.id, amount: input.amountCents, currency: input.currency, discountable: false, description: "PastPaperPrep plan, one month from today", metadata }, key("item"));
  await stripe.invoices.finalizeInvoice(invoice.id, { auto_advance: false }, key("finalize"));

  // 2) Charge. A lost response or error is reconciled against the invoice, never assumed.
  let declined = false;
  try {
    await stripe.invoices.pay(invoice.id, { payment_method: paymentMethod, off_session: true }, key("pay"));
  } catch (error) {
    declined = (error as { type?: string })?.type === "StripeCardError";
  }
  const after = await stripe.invoices.retrieve(invoice.id);
  if (after.status !== "paid" || after.amount_paid < input.amountCents) {
    if (!(await settleUnpaid(stripe, after))) throw new ResumeUnresolved("Couldn't confirm the unpaid invoice was voided");
    await clearPending(stripe, subscription.id, invoice.id);
    throw new ResumePaymentDeclined(declined ? "Payment declined" : "Payment not completed");
  }

  // 3) Paid: finish the resume (or refund only if it definitely can't happen).
  await completeResumeTransition(stripe, subscription.id, invoice.id, input.nowMs);
  return { invoiceId: invoice.id };
}

/** Void an open invoice (or delete a draft) and confirm it. True when it's settled as unpaid. */
async function settleUnpaid(stripe: Stripe, invoice: Stripe.Invoice): Promise<boolean> {
  if (invoice.status === "void" || invoice.status === "uncollectible") return true;
  if (invoice.status === "draft") {
    const deleted = await stripe.invoices.del(invoice.id).catch(() => null);
    return Boolean(deleted && "deleted" in deleted && deleted.deleted);
  }
  if (invoice.status !== "open") return false;
  await stripe.invoices.voidInvoice(invoice.id).catch(() => undefined);
  const check = await stripe.invoices.retrieve(invoice.id).catch(() => null);
  return check?.status === "void";
}

async function clearPending(stripe: Stripe, subscriptionId: string, invoiceId: string) {
  await stripe.subscriptions.update(subscriptionId, { metadata: { [RESUME_PENDING_KEY]: "" } }, { idempotencyKey: `pastpaperprep-resume-clear-${invoiceId}`, timeout: 30_000 });
}

function transitionDone(subscription: Stripe.Subscription, invoiceId: string): boolean {
  const item = itemOf(subscription);
  const marker = Date.parse(subscription.metadata?.[PAUSE_RESUMES_AT_KEY] ?? "");
  if (!item || subscription.pause_collection || subscription.metadata?.[RESUME_INVOICE_KEY] !== invoiceId || !Number.isFinite(marker)) return false;
  // The marker and the anchor reset are written in one update, so the restarted period starts right at it.
  const transitionAt = (marker - PAUSE_RESUME_MARGIN_MS + SKEW_MS) / 1000;
  return Math.abs(item.current_period_start - transitionAt) <= TRANSITION_TOLERANCE_SECONDS;
}

/**
 * Lift the pause and restart the billing date for a paid resume invoice, idempotently, until it's confirmed.
 * Refunds only when the subscription definitely wasn't changed; otherwise leaves the pending record for a retry.
 */
export async function completeResumeTransition(stripe: Stripe, subscriptionId: string, invoiceId: string, nowMs: number): Promise<void> {
  let last: Stripe.Subscription | null = null;
  const started = Date.now();
  for (let attempt = 0; attempt < 3; attempt++) {
    // `nowMs` is the caller's clock (Stripe's, under a test clock); keep it moving with real elapsed time.
    const marker = new Date(nowMs + (Date.now() - started) - SKEW_MS + PAUSE_RESUME_MARGIN_MS).toISOString();
    try {
      await stripe.subscriptions.update(subscriptionId, {
        pause_collection: "", billing_cycle_anchor: "now", proration_behavior: "none",
        metadata: { [PAUSE_RESUMES_AT_KEY]: marker, [RESUME_INVOICE_KEY]: invoiceId, [RESUME_PENDING_KEY]: "" },
      }, { idempotencyKey: `pastpaperprep-resume-transition-${invoiceId}-${nowMs}-${attempt}`, timeout: 30_000 });
    } catch { /* Reconcile from a fresh read below. */ }
    last = await stripe.subscriptions.retrieve(subscriptionId).catch(() => null);
    // Finished means the same proof the webhook grants access from.
    if (last && transitionDone(last, invoiceId)) {
      if (await verifyResumeInvoice(stripe, last).catch(() => false)) return;
      throw new ResumeUnresolved("Resumed, but the payment proof doesn't match this plan");
    }
  }
  // Refund only when the read proves nothing was applied: still paused and the invoice isn't recorded as used.
  if (last && last.pause_collection && last.metadata?.[RESUME_INVOICE_KEY] !== invoiceId) {
    const refunded = await refundInvoice(stripe, invoiceId).catch(() => false);
    if (refunded) {
      await clearPending(stripe, subscriptionId, invoiceId).catch(() => undefined);
      throw new ResumeRefunded("Resume couldn't be applied; the payment was refunded");
    }
  }
  throw new ResumeUnresolved("Resume step couldn't be confirmed");
}

/** Refund the invoice's payment and confirm Stripe accepted it. */
async function refundInvoice(stripe: Stripe, invoiceId: string): Promise<boolean> {
  const payments = await stripe.invoicePayments.list({ invoice: invoiceId, limit: 10 });
  let refunded = false;
  for (const payment of payments.data) {
    const intent = payment.payment?.type === "payment_intent" ? idOf(payment.payment.payment_intent) : null;
    if (payment.status !== "paid" || !intent) continue;
    const refund = await stripe.refunds.create({ payment_intent: intent, metadata: { reason: "pause_resume_failed", invoice: invoiceId } }, { idempotencyKey: `pastpaperprep-resume-refund-${invoiceId}-${intent}` });
    if (refund.status !== "succeeded" && refund.status !== "pending") return false;
    refunded = true;
  }
  return refunded;
}

/** The invoice's payment is collected and neither refunded nor disputed. */
async function paymentIntact(stripe: Stripe, invoice: Stripe.Invoice): Promise<boolean> {
  const payments = await stripe.invoicePayments.list({ invoice: invoice.id, limit: 10 });
  const paid = payments.data.filter((payment) => payment.status === "paid" && payment.payment?.type === "payment_intent");
  if (!paid.length) return invoice.amount_paid === 0;
  for (const payment of paid) {
    const intent = await stripe.paymentIntents.retrieve(idOf(payment.payment.payment_intent)!, { expand: ["latest_charge"] });
    const charge = typeof intent.latest_charge === "object" ? intent.latest_charge : null;
    if (intent.status !== "succeeded" || !charge || charge.refunded || charge.amount_refunded > 0 || charge.disputed) return false;
  }
  return true;
}

/**
 * Proof that the current period was paid by an early-resume invoice. Everything must match: the subscription records
 * this invoice (written in the same update that restarted the period), the invoice is paid, intact (no refund or
 * dispute), server-marked for this subscription, customer, item, price, quantity and currency with the expected
 * amount, paid before the period started, and the period is exactly one billing month from its restart.
 */
export async function verifyResumeInvoice(stripe: Stripe, subscription: Stripe.Subscription): Promise<boolean> {
  const invoiceId = subscription.metadata?.[RESUME_INVOICE_KEY];
  const item = itemOf(subscription);
  if (!invoiceId || !item || !transitionDone(subscription, invoiceId)) return false;
  const invoice = await stripe.invoices.retrieve(invoiceId, {}, { timeout: 60_000 });
  const meta = invoice.metadata ?? {};
  const expected = Number(meta.expected_amount);
  const paidAt = invoice.status_transitions?.paid_at;
  const monthEnd = addBillingMonths(new Date(item.current_period_start * 1000), new Date(item.current_period_start * 1000), 1).getTime() / 1000;
  const matches = invoice.id === invoiceId && invoice.status === "paid" && idOf(invoice.customer) === idOf(subscription.customer) &&
    meta.purpose === RESUME_INVOICE_PURPOSE && meta.subscription_id === subscription.id &&
    meta.subscription_item === item.id && meta.price_id === item.price.id && meta.quantity === String(item.quantity ?? "") &&
    invoice.currency === item.price.currency && meta.currency === item.price.currency &&
    Number.isSafeInteger(expected) && expected > 0 && invoice.amount_paid >= expected &&
    typeof paidAt === "number" && paidAt <= item.current_period_start + 60 && item.current_period_end === monthEnd;
  return matches && await paymentIntact(stripe, invoice);
}
