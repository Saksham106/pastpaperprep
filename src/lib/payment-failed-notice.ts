import { pastDueGraceSeconds } from "@/lib/stripe-subscriptions";
import { isPauseRelevant } from "@/lib/subscription-pause";

/** What the browser needs to show the failed-renewal notice. Nothing here identifies the customer. */
export type PaymentFailedNotice = {
  invoiceId: string;
  amountCents: number;
  currency: string;
  /** When in-app access ends if the bill stays unpaid (the past-due grace), or null when unknown. */
  accessEndsAt: string | null;
  /** Access has already stopped: the grace ran out, or Stripe gave up retrying (`unpaid`). */
  accessEnded: boolean;
  /** Stripe's next automatic retry, when one is scheduled. */
  nextRetryAt: string | null;
  /** Stripe's hosted page for this exact invoice; null sends the student to the billing portal instead. */
  payUrl: string | null;
  /** Why the last attempt failed, as one of a few safe categories, or null when Stripe gave no usable reason. */
  reason: PaymentFailureReason | null;
  /** Charging the saved card again could work: there is one, and the failure wasn't about the card itself. */
  canRetry: boolean;
};

/**
 * Allowlisted failure categories. Only these reach the browser and analytics; raw Stripe codes never do.
 * - insufficient_funds: the card or Link bank account was short.
 * - declined: the bank said no without a specific reason (do_not_honor, generic_decline, Radar blocks).
 * - link_declined: the payment through Link failed without a specific reason.
 * - expired_card / incorrect_details / card_unusable: the saved card can't work again; a new one is needed.
 * - authentication_required: the bank wants the student to confirm (3D Secure), which needs Stripe's page.
 */
export type PaymentFailureReason =
  | "insufficient_funds" | "declined" | "link_declined" | "expired_card" | "incorrect_details" | "card_unusable" | "authentication_required";

export const PAYMENT_FAILURE_REASONS: readonly PaymentFailureReason[] = [
  "insufficient_funds", "declined", "link_declined", "expired_card", "incorrect_details", "card_unusable", "authentication_required",
];

const INCORRECT_DETAILS = new Set(["incorrect_cvc", "invalid_cvc", "incorrect_number", "invalid_number", "invalid_expiry_month", "invalid_expiry_year", "incorrect_zip"]);
const CARD_UNUSABLE = new Set([
  "lost_card", "stolen_card", "pickup_card", "restricted_card", "card_not_supported", "currency_not_supported",
  "transaction_not_allowed", "revocation_of_authorization", "revocation_of_all_authorizations", "security_violation", "service_not_allowed",
]);
const AUTHENTICATION = new Set(["authentication_required", "payment_intent_authentication_failure", "authentication_not_handled"]);
/** Retrying the same saved card can't succeed for these: the student has to use another card or confirm on Stripe's page. */
const NO_RETRY = new Set<PaymentFailureReason>(["expired_card", "incorrect_details", "card_unusable", "authentication_required"]);

type PaymentErrorLike = { code?: unknown; decline_code?: unknown; payment_method?: { type?: unknown } | null } | null | undefined;

/** Maps Stripe's last payment error (from a PaymentIntent or a card error) to a safe category. */
export function paymentFailureReason(error: PaymentErrorLike): PaymentFailureReason | null {
  if (!error || typeof error !== "object") return null;
  const codes = [error.decline_code, error.code].filter((value): value is string => typeof value === "string");
  if (codes.length === 0) return null;
  if (codes.some((code) => code === "insufficient_funds" || code === "partner_insufficient_funds")) return "insufficient_funds";
  if (codes.some((code) => code === "expired_card")) return "expired_card";
  if (codes.some((code) => AUTHENTICATION.has(code))) return "authentication_required";
  if (codes.some((code) => INCORRECT_DETAILS.has(code))) return "incorrect_details";
  if (codes.some((code) => CARD_UNUSABLE.has(code))) return "card_unusable";
  if (error.payment_method && error.payment_method.type === "link") return "link_declined";
  return "declined";
}

export function retryAllowed(reason: PaymentFailureReason | null, hasSavedMethod: boolean) {
  return hasSavedMethod && !(reason && NO_RETRY.has(reason));
}

type SubscriptionLister = {
  subscriptions: { list(params: { customer: string; status: "all"; limit: number; expand: string[]; starting_after?: string }): Promise<{ data: { id: string }[]; has_more: boolean }> };
};

/** Every subscription of one customer with `latest_invoice` expanded, paged to a hard cap. */
export async function listSubscriptionsWithLatestInvoice(stripe: SubscriptionLister, customerId: string, maxPages = 5): Promise<SubscriptionLike[]> {
  const subscriptions: SubscriptionLike[] = [];
  let startingAfter: string | undefined;
  for (let page = 0; ; page += 1) {
    if (page === maxPages) throw new Error("Subscription list exceeds safe read limit");
    const result = await stripe.subscriptions.list({
      customer: customerId, status: "all", limit: 100, expand: ["data.latest_invoice"],
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });
    subscriptions.push(...(result.data as unknown as SubscriptionLike[]));
    if (!result.has_more) return subscriptions;
    startingAfter = result.data.at(-1)?.id;
    if (!startingAfter) throw new Error("Stripe subscription pagination did not advance");
  }
}

type InvoicePaymentsReader = {
  invoicePayments: { list(params: { invoice: string; limit: number; expand: string[] }): Promise<{ data: unknown[] }> };
};

/**
 * Reads why the invoice's last attempt failed. Best effort: any read error or unexpected shape gives null,
 * so a missing reason never hides the notice.
 */
export async function readPaymentFailureReason(stripe: InvoicePaymentsReader, invoiceId: string): Promise<PaymentFailureReason | null> {
  try {
    const { data } = await stripe.invoicePayments.list({ invoice: invoiceId, limit: 10, expand: ["data.payment.payment_intent"] });
    const payments = (Array.isArray(data) ? data : []) as { invoice?: unknown; is_default?: unknown; payment?: { payment_intent?: unknown } }[];
    const mine = payments.filter((payment) => customerIdOf(payment?.invoice) === invoiceId);
    const chosen = mine.find((payment) => payment.is_default === true) ?? mine[0];
    const intent = chosen?.payment?.payment_intent;
    if (!intent || typeof intent !== "object") return null;
    return paymentFailureReason((intent as { last_payment_error?: PaymentErrorLike }).last_payment_error);
  } catch {
    return null;
  }
}

type InvoiceLike = {
  id?: unknown; object?: unknown; status?: unknown; customer?: unknown; amount_remaining?: unknown; currency?: unknown;
  attempt_count?: unknown; next_payment_attempt?: unknown; hosted_invoice_url?: unknown; billing_reason?: unknown; created?: unknown;
  default_payment_method?: unknown;
};
export type SubscriptionLike = {
  id: string;
  status: string;
  customer: unknown;
  metadata?: Record<string, string> | null;
  pause_collection?: unknown;
  schedule?: unknown;
  default_payment_method?: unknown;
  latest_invoice?: unknown;
  items?: { data?: { current_period_start?: unknown; current_period_end?: unknown }[] };
};

const LAPSED = new Set(["past_due", "unpaid"]);

/** The id of a Stripe reference that may be a bare id or an expanded object. */
function customerIdOf(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && typeof (value as { id?: unknown }).id === "string") return (value as { id: string }).id;
  return null;
}

function unixSeconds(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;
}

function iso(seconds: number) {
  return new Date(seconds * 1000).toISOString();
}

/** Only Stripe's own hosted invoice pages, never another host smuggled into the field. */
export function trustedHostedInvoiceUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "invoice.stripe.com" && !url.username && !url.password && !url.port && url.pathname.startsWith("/i/") ? url.href : null;
  } catch {
    return null;
  }
}

/** Ownership rule shared with /api/billing/subscription: the mapped customer, and no conflicting owner. */
function ownedBy(subscription: SubscriptionLike, customerId: string, userId: string) {
  const owner = subscription.metadata?.user_id;
  return customerIdOf(subscription.customer) === customerId && (owner === undefined || owner === userId);
}

/**
 * Would checkout refuse a new purchase for this account? Mirrors the checkout gate, which blocks on
 * any past_due, unpaid or incomplete subscription under the customer (not only the one shown).
 */
export function hasLapsedSubscription(subscriptions: readonly SubscriptionLike[], lapsedStatuses: ReadonlySet<string>) {
  return subscriptions.some((subscription) => lapsedStatuses.has(subscription.status));
}

/** The failed renewal on show plus the server-only facts the retry route needs. Never sent to the browser. */
/**
 * `paymentMethodId` is the saved card "Retry my card" charges: the subscription's default, and only when
 * the invoice doesn't name a different card of its own (an invoice-level default would win in Stripe).
 * `hasSavedMethod` is false when there's no such card, so no retry is offered.
 */
export type FailedRenewal = { notice: PaymentFailedNotice; subscriptionId: string; hasSavedMethod: boolean; paymentMethodId: string | null };

type Candidate = FailedRenewal & { renewal: boolean; created: number };

/**
 * The failed renewal to show, if any. Reads every subscription listed for this customer with
 * `latest_invoice` expanded, and picks deliberately: a renewal (`subscription_cycle`) before
 * other bills such as a proration, then one Stripe can take payment for on its hosted page,
 * then the newest. Display only: anything unexpected (another owner, a different customer, an
 * invoice that is not open with a failed attempt) shows nothing.
 */
export function findPaymentFailedNotice(
  subscriptions: readonly SubscriptionLike[],
  context: { customerId: string; userId: string; nowSeconds: number },
): PaymentFailedNotice | null {
  return findFailedRenewal(subscriptions, context)?.notice ?? null;
}

/**
 * When in-app access ends for a past-due subscription, mirroring the webhook's grace (buildSubscriptionSync):
 * no plain grace while an app-owned pause touches the period (isPauseRelevant, even after Stripe cleared
 * `pause_collection`), while `pause_collection` is set, or with a scheduled plan change (an unpaid scheduled
 * target gets none). Null then, or when the shape is unexpected.
 */
export function pastDueGraceEnd(subscription: SubscriptionLike): number | null {
  if (subscription.status !== "past_due" || subscription.pause_collection || subscription.schedule != null) return null;
  const items = subscription.items?.data;
  const item = Array.isArray(items) && items.length === 1 ? items[0] : null;
  const periodStart = unixSeconds(item?.current_period_start);
  const periodEnd = unixSeconds(item?.current_period_end);
  if (!periodStart || !periodEnd) return null;
  if (isPauseRelevant(false, (subscription.metadata ?? {}) as Record<string, string>, periodStart)) return null;
  return Math.min(periodStart + pastDueGraceSeconds(periodStart), periodEnd);
}

/**
 * One subscription's failed bill, judged on its own: its latest invoice must be open, owned and attempted.
 * `renewal` says whether that bill is the cycle renewal (`subscription_cycle`) rather than a proration.
 */
export function evaluateFailedRenewal(
  subscription: SubscriptionLike,
  { customerId, userId, nowSeconds }: { customerId: string; userId: string; nowSeconds: number },
): (FailedRenewal & { renewal: boolean; created: number }) | null {
  if (!LAPSED.has(subscription.status) || !ownedBy(subscription, customerId, userId)) return null;

  const invoice = subscription.latest_invoice as InvoiceLike | null | undefined;
  if (!invoice || typeof invoice !== "object" || typeof invoice.id !== "string") return null;
  if (invoice.status !== "open" || customerIdOf(invoice.customer) !== customerId) return null;
  const amount = invoice.amount_remaining;
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount <= 0) return null;
  if (typeof invoice.currency !== "string" || !/^[a-z]{3}$/.test(invoice.currency)) return null;
  // A renewal that has not been attempted yet has not failed.
  if (typeof invoice.attempt_count !== "number" || invoice.attempt_count < 1) return null;

  // Stripe stopped retrying: the webhook revokes an `unpaid` subscription.
  let accessEnded = subscription.status === "unpaid";
  const graceEnd = pastDueGraceEnd(subscription);
  const accessEndsAt = graceEnd ? iso(graceEnd) : null;
  if (graceEnd && graceEnd <= nowSeconds) accessEnded = true;
  const retry = unixSeconds(invoice.next_payment_attempt);
  // Stripe retries with the subscription's saved method first; Checkout always sets one on our subscriptions.
  // An invoice that names another card would be charged with that one instead, so then no retry.
  const savedMethod = customerIdOf(subscription.default_payment_method);
  const invoiceMethod = customerIdOf(invoice.default_payment_method);
  const paymentMethodId = savedMethod && (!invoiceMethod || invoiceMethod === savedMethod) ? savedMethod : null;
  const hasSavedMethod = paymentMethodId !== null;

  return {
    renewal: invoice.billing_reason === "subscription_cycle",
    created: unixSeconds(invoice.created) ?? 0,
    subscriptionId: subscription.id,
    hasSavedMethod,
    paymentMethodId,
    notice: {
      invoiceId: invoice.id,
      amountCents: amount,
      currency: invoice.currency,
      accessEndsAt: accessEnded ? null : accessEndsAt,
      accessEnded,
      nextRetryAt: retry && retry > nowSeconds ? iso(retry) : null,
      payUrl: trustedHostedInvoiceUrl(invoice.hosted_invoice_url),
      // The reason needs another Stripe read (readPaymentFailureReason); the route fills it in.
      reason: null,
      canRetry: retryAllowed(null, hasSavedMethod),
    },
  };
}

/** Same pick as findPaymentFailedNotice, with the subscription it belongs to. */
export function findFailedRenewal(
  subscriptions: readonly SubscriptionLike[],
  context: { customerId: string; userId: string; nowSeconds: number },
): FailedRenewal | null {
  const candidates: Candidate[] = subscriptions.flatMap((subscription) => {
    const candidate = evaluateFailedRenewal(subscription, context);
    return candidate ? [candidate] : [];
  });
  candidates.sort((a, b) =>
    Number(b.renewal) - Number(a.renewal) ||
    Number(Boolean(b.notice.payUrl)) - Number(Boolean(a.notice.payUrl)) ||
    b.created - a.created);
  const best = candidates[0];
  return best ? { notice: best.notice, subscriptionId: best.subscriptionId, hasSavedMethod: best.hasSavedMethod, paymentMethodId: best.paymentMethodId } : null;
}

/** Adds the failure reason to a notice and settles whether a retry is offered. */
export function withFailureReason(renewal: FailedRenewal, reason: PaymentFailureReason | null): PaymentFailedNotice {
  return { ...renewal.notice, reason, canRetry: retryAllowed(reason, renewal.hasSavedMethod) };
}
