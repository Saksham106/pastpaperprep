import "server-only";
import type Stripe from "stripe";
import { EXAM_PASS_CURRENCY, EXAM_PASS_PURCHASE_TYPE, examPassFromMetadata } from "@/lib/exam-pass";
import { examPassProductMetadata } from "@/lib/exam-pass-checkout";
import { captureConversionOutcome } from "@/lib/server-conversion-analytics";

// Webhook side of the exam pass. Access is granted only after the session, its single line item, the PaymentIntent
// and the customer mapping all match what the server would charge for that pass today; the SQL function grants each
// payment once, re-checks the price, and refuses a payment already refunded or disputed.

type Admin = { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }> };
type StripeReads = {
  checkout: { sessions: { listLineItems: Stripe["checkout"]["sessions"]["listLineItems"] } };
  paymentIntents: { retrieve: Stripe["paymentIntents"]["retrieve"] };
};
export type WebhookResult = { status: number; body: Record<string, unknown> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const received: WebhookResult = { status: 200, body: { received: true } };
const invalid = (error: string): WebhookResult => ({ status: 400, body: { error } });
const retry = (error: string): WebhookResult => ({ status: 500, body: { error } });

function sameMetadata(actual: Record<string, string> | null | undefined, expected: Record<string, string>): boolean {
  if (!actual) return false;
  const keys = ["purchase_type", "product_id", "pass_session", "pass_months", "selected_bank_ids"];
  return keys.every((key) => actual[key] === expected[key]);
}

export async function fulfillExamPass(stripe: StripeReads, admin: Admin, session: Stripe.Checkout.Session, eventCreated: number): Promise<WebhookResult> {
  const metadata = session.metadata ?? {};
  const userId = session.client_reference_id ?? "";
  // Sale windows are ignored here: a buyer who opened Checkout on the last sale day still gets what they paid for.
  // The months charged must match the months left when Stripe created the session.
  const pricedAt = new Date((session.created || eventCreated) * 1000);
  const pass = UUID.test(userId) ? examPassFromMetadata(metadata, userId, pricedAt) : null;
  if (session.mode !== "payment" || !pass || typeof metadata.billing_intent_id !== "string" || !metadata.billing_intent_id) {
    return invalid("Invalid exam pass checkout");
  }
  // `completed` also fires for unpaid asynchronous methods (UPI, bank debits); those are granted on async_payment_succeeded.
  if (session.payment_status !== "paid") return received;
  const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
  const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  if (!customerId || !paymentIntentId || session.amount_total !== pass.amountCents || session.currency !== EXAM_PASS_CURRENCY) {
    return invalid("Exam pass payment verification failed");
  }
  const expectedProduct = examPassProductMetadata(pass);

  try {
    const items = await stripe.checkout.sessions.listLineItems(session.id, { limit: 2, expand: ["data.price.product"] });
    const item = items.data.length === 1 ? items.data[0] : null;
    const product = item?.price?.product;
    const productMetadata = product && typeof product === "object" && !("deleted" in product) ? product.metadata : null;
    if (items.has_more || !item || item.quantity !== 1 || item.amount_subtotal !== pass.amountCents || item.currency !== EXAM_PASS_CURRENCY ||
        item.price?.unit_amount !== pass.amountCents || item.price.currency !== EXAM_PASS_CURRENCY || item.price.recurring ||
        !sameMetadata(productMetadata, expectedProduct)) {
      return invalid("Exam pass line item verification failed");
    }
  } catch {
    return retry("Exam pass line item verification failed");
  }

  try {
    const intent = await stripe.paymentIntents.retrieve(paymentIntentId, {}, { timeout: 10_000 });
    const intentCustomer = typeof intent.customer === "string" ? intent.customer : intent.customer?.id;
    if (intent.status !== "succeeded" || intentCustomer !== customerId || intent.amount_received !== pass.amountCents ||
        intent.currency !== EXAM_PASS_CURRENCY || intent.metadata?.user_id !== userId || intent.metadata?.purchase_type !== EXAM_PASS_PURCHASE_TYPE ||
        !sameMetadata(intent.metadata, expectedProduct) || intent.metadata?.billing_intent_id !== metadata.billing_intent_id) {
      return invalid("Exam pass payment verification failed");
    }
  } catch {
    return retry("Exam pass payment verification failed");
  }

  const mapped = await admin.rpc("get_stripe_customer_id", { p_user_id: userId });
  if (mapped.error || mapped.data !== customerId) return retry("Exam pass customer ownership could not be verified");

  const purchasedAt = pricedAt.toISOString();
  const granted = await admin.rpc("fulfill_exam_pass", {
    p_user_id: userId, p_session_id: session.id, p_payment_intent_id: paymentIntentId, p_product_id: pass.productId,
    p_selected_bank_ids: pass.tier === "banks" ? pass.bankIds : null, p_pass_session: pass.session.id, p_months: pass.months,
    p_amount_cents: pass.amountCents, p_currency: EXAM_PASS_CURRENCY, p_access_until: pass.session.accessUntil, p_purchased_at: purchasedAt,
  });
  if (granted.error || !["applied", "duplicate", "revoked"].includes(granted.data as string)) return retry("Exam pass fulfillment failed");
  // Counted once, on the delivery that granted it; deduplicated by Checkout Session ID as well.
  if (granted.data === "applied") {
    await captureConversionOutcome({
      outcome: "exam_pass_paid", eventKey: `stripe:checkout:${session.id}`, userId, occurredAt: purchasedAt,
      product: pass.productId, interval: null, selectedBankIds: metadata.selected_bank_ids,
    });
  }
  return received;
}

/**
 * A full refund or a new dispute on a pass payment ends that pass (or stops it ever being granted).
 * Returns false when it could not be checked, so Stripe retries. Other payments are left alone.
 */
export async function revokeExamPassPayment(stripe: StripeReads, admin: Admin, paymentIntentId: string, reason: "refunded" | "disputed"): Promise<boolean> {
  try {
    const intent = await stripe.paymentIntents.retrieve(paymentIntentId, {}, { timeout: 10_000 });
    if (intent.metadata?.purchase_type !== EXAM_PASS_PURCHASE_TYPE) return true;
    const { error } = await admin.rpc("revoke_exam_pass", { p_payment_intent_id: paymentIntentId, p_reason: reason });
    return !error;
  } catch {
    return false;
  }
}
