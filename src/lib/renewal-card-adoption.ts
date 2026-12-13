import type Stripe from "stripe";

type AdoptionStripe = {
  invoicePayments: { list(params: { invoice: string; limit: number; expand: string[] }, options?: Stripe.RequestOptions): Promise<{ data: unknown[] }> };
  subscriptions: {
    retrieve(id: string, params?: Record<string, never>, options?: Stripe.RequestOptions): Promise<{ id: string; status: string; customer: unknown; default_payment_method: unknown; latest_invoice: unknown }>;
    update(id: string, params: { default_payment_method: string }, options?: Stripe.RequestOptions): Promise<unknown>;
  };
  charges: { list(params: { payment_intent: string; limit: number }, options?: Stripe.RequestOptions): Promise<{ data: unknown[] }> };
  paymentMethods: { retrieve(id: string, params?: Record<string, never>, options?: Stripe.RequestOptions): Promise<{ id: string; customer: unknown; type: string }> };
};

type InvoiceLike = {
  id?: string | null;
  status?: string | null;
  billing_reason?: string | null;
  customer?: unknown;
  parent?: { type?: string; subscription_details?: { subscription?: unknown } | null } | null;
};

const idOf = (value: unknown) => typeof value === "string" ? value : value && typeof value === "object" && typeof (value as { id?: unknown }).id === "string" ? (value as { id: string }).id : null;
/** Only methods Stripe can charge off-session for a renewal. */
const REUSABLE = new Set(["card", "link"]);
const LIVE_STATUSES = new Set(["active", "past_due", "trialing", "unpaid"]);
const OPTIONS = { timeout: 10_000 } as const;

export type AdoptionResult = "adopted" | "same" | "skipped";

/**
 * A student who fixes a failed renewal with a different card on Stripe's hosted invoice page should have
 * that card used next month too. Stripe saves a reusable card paid on a subscription invoice to the customer
 * (when the customer has no customer-level default), but the subscription keeps its old
 * `default_payment_method`, so the next renewal fails on the old card again.
 *
 * On a paid renewal, this makes the card that paid the subscription's default, only for the recovery it
 * was paid to fix:
 * - the invoice is still the subscription's latest, so a late or replayed event for an older bill does nothing;
 * - the subscription's card is still the one that failed on this invoice, so a card the student (or we)
 *   set in the meantime is never overwritten, and a renewal that never failed changes nothing;
 * - the paying card is already saved to the same customer.
 * Everything is read back from Stripe; the event only names the invoice.
 */
export async function adoptRenewalPaymentMethod(stripe: AdoptionStripe, invoice: InvoiceLike): Promise<AdoptionResult> {
  const invoiceId = invoice.id;
  const subscriptionId = invoice.parent?.type === "subscription_details" ? idOf(invoice.parent.subscription_details?.subscription) : null;
  const customerId = idOf(invoice.customer);
  if (!invoiceId || invoice.status !== "paid" || invoice.billing_reason !== "subscription_cycle" || !subscriptionId || !customerId) return "skipped";

  const { data } = await stripe.invoicePayments.list({ invoice: invoiceId, limit: 10, expand: ["data.payment.payment_intent"] }, OPTIONS);
  const payments = (Array.isArray(data) ? data : []) as { invoice?: unknown; status?: unknown; payment?: { type?: unknown; payment_intent?: unknown } }[];
  const paid = payments.find((payment) => idOf(payment?.invoice) === invoiceId && payment.status === "paid" && payment.payment?.type === "payment_intent");
  const intent = paid?.payment?.payment_intent;
  if (!intent || typeof intent !== "object") return "skipped";
  const { status, customer, payment_method: paymentMethod } = intent as { status?: unknown; customer?: unknown; payment_method?: unknown };
  const paymentMethodId = idOf(paymentMethod);
  if (status !== "succeeded" || idOf(customer) !== customerId || !paymentMethodId) return "skipped";

  const subscription = await stripe.subscriptions.retrieve(subscriptionId, {}, OPTIONS);
  const verdict = judge(subscription, { customerId, invoiceId, paymentMethodId });
  if (verdict !== "candidate") return verdict;

  const method = await stripe.paymentMethods.retrieve(paymentMethodId, {}, OPTIONS);
  // Not saved to this customer (a one-off payment): Stripe couldn't charge it next month anyway.
  if (idOf(method.customer) !== customerId || !REUSABLE.has(method.type)) return "skipped";
  const failedMethods = await failedOnInvoice(stripe, payments, invoiceId);
  if (!failedMethods.has(idOf(subscription.default_payment_method) ?? "")) return "skipped";

  // Read the subscription again right before writing: a card the student set while the reads above ran
  // is their latest choice and must win, not this recovery.
  const latest = await stripe.subscriptions.retrieve(subscriptionId, {}, OPTIONS);
  const latestVerdict = judge(latest, { customerId, invoiceId, paymentMethodId });
  if (latestVerdict !== "candidate") return latestVerdict;
  if (idOf(latest.default_payment_method) !== idOf(subscription.default_payment_method)) return "skipped";

  await stripe.subscriptions.update(subscriptionId, { default_payment_method: paymentMethodId }, {
    ...OPTIONS, idempotencyKey: `pastpaperprep-adopt-renewal-card-${invoiceId}`,
  });
  return "adopted";
}

type SubscriptionRead = Awaited<ReturnType<AdoptionStripe["subscriptions"]["retrieve"]>>;

/** Whether this subscription may still take the paying card: live, same customer, this invoice still its latest. */
function judge(subscription: SubscriptionRead, { customerId, invoiceId, paymentMethodId }: { customerId: string; invoiceId: string; paymentMethodId: string }): AdoptionResult | "candidate" {
  if (idOf(subscription.customer) !== customerId || !LIVE_STATUSES.has(subscription.status)) return "skipped";
  if (idOf(subscription.latest_invoice) !== invoiceId) return "skipped";
  const currentMethod = idOf(subscription.default_payment_method);
  if (currentMethod === paymentMethodId) return "same";
  return currentMethod ? "candidate" : "skipped";
}

/** The cards declined on this invoice's payments. */
async function failedOnInvoice(stripe: AdoptionStripe, payments: { invoice?: unknown; payment?: { type?: unknown; payment_intent?: unknown } }[], invoiceId: string) {
  const failed = new Set<string>();
  const intents = new Set(payments
    .filter((payment) => idOf(payment?.invoice) === invoiceId && payment.payment?.type === "payment_intent")
    .map((payment) => idOf(payment.payment?.payment_intent))
    .filter((id): id is string => Boolean(id)));
  for (const intent of [...intents].slice(0, 3)) {
    const { data } = await stripe.charges.list({ payment_intent: intent, limit: 20 }, OPTIONS);
    const charges = (Array.isArray(data) ? data : []) as { status?: unknown; payment_method?: unknown }[];
    for (const charge of charges) {
      const id = charge?.status === "failed" ? idOf(charge.payment_method) : null;
      if (id) failed.add(id);
    }
  }
  return failed;
}
