import { maskEmail, otherAccessOutlasts, planLabel, reminderPlan, type EntitlementLike } from "@/lib/access-end-reminder";
import { findFailedRenewal, type PaymentFailureReason, type SubscriptionLike } from "@/lib/payment-failed-notice";
import { buildPaymentReminderEmail, formatAmount, graceEndOf, paymentReminderDue, renewalGraceEnd } from "@/lib/payment-reminder";
import { safeFailureCode } from "@/lib/safe-failure-code";
import type { EmailMessage, EmailPayload, EmailResult } from "@/lib/transactional-email";

/**
 * The daily "your access pauses soon" run for failed renewals. All I/O is injected so the rules can be
 * tested without Stripe or Supabase. Shares the access-end reminder's sent-once table: its rows are keyed
 * by (subscription, grace end), which never equals a period end (graceEndOf), so the two can't collide.
 *
 * Dry run reads everything and writes nothing. A real run claims before sending, so overlapping runs
 * or retries never email twice.
 */

export type PaymentReminderJobDeps = {
  /** Every past_due subscription, across all customers. */
  listPastDueSubscriptions(): Promise<SubscriptionLike[]>;
  /** One customer's subscriptions, any status, latest invoice expanded. */
  listCustomerSubscriptions(customerId: string): Promise<SubscriptionLike[]>;
  customerIdFor(userId: string): Promise<string | null>;
  entitlementsFor(userId: string): Promise<EntitlementLike[]>;
  emailFor(userId: string): Promise<{ email: string; confirmed: boolean } | null>;
  /** Best effort: null when Stripe gives no usable reason. */
  failureReason(invoiceId: string): Promise<PaymentFailureReason | null>;
  alreadyReminded(subscriptionId: string, endsAt: string): Promise<boolean>;
  claim(subscriptionId: string, endsAt: string, userId: string, payload: EmailPayload): Promise<EmailPayload | null>;
  finish(subscriptionId: string, endsAt: string, status: "sent" | "failed"): Promise<void>;
  send(message: EmailMessage): Promise<EmailResult>;
};

export type PaymentReminderOutcome =
  | "would_send" | "sent" | "send_failed" | "send_outcome_unknown" | "recipient_changed"
  | "already_reminded" | "no_longer_due" | "owner_mismatch" | "other_access" | "no_confirmed_email" | "lookup_failed";

export type PaymentReminderRow = {
  outcome: PaymentReminderOutcome;
  /** Masked; the full address never leaves the server. */
  email: string | null;
  plan: string;
  amount: string | null;
  endsAt: string;
  daysLeft: number;
  reason: PaymentFailureReason | null;
  failure?: string;
};

export type PaymentReminderRunResult = {
  dryRun: boolean;
  scanned: number;
  notDue: number;
  rows: PaymentReminderRow[];
  counts: Partial<Record<PaymentReminderOutcome, number>>;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A safety cap: a handful of renewals fail each month; far more due in one run means something is wrong. */
export const MAX_PAYMENT_REMINDERS_PER_RUN = 25;

function customerIdOf(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && typeof (value as { id?: unknown }).id === "string") return (value as { id: string }).id;
  return null;
}

/** The failed renewal the notice would show for this account, if it is this subscription's and still ends at `graceEnd`. */
function currentRenewal(subscriptions: readonly SubscriptionLike[], expected: { subscriptionId: string; customerId: string; userId: string; graceEnd: number }, nowSeconds: number) {
  const renewal = findFailedRenewal(subscriptions, { customerId: expected.customerId, userId: expected.userId, nowSeconds });
  if (!renewal || renewal.subscriptionId !== expected.subscriptionId) return null;
  const subscription = subscriptions.find((candidate) => candidate.id === expected.subscriptionId);
  if (!subscription || subscription.metadata?.user_id !== expected.userId) return null;
  if (graceEndOf(subscription) !== expected.graceEnd || renewalGraceEnd(renewal) !== expected.graceEnd) return null;
  return paymentReminderDue(expected.graceEnd, nowSeconds) ? { renewal, subscription } : null;
}

export async function runPaymentReminders(deps: PaymentReminderJobDeps, options: { nowSeconds: number; dryRun: boolean; siteUrl: string }): Promise<PaymentReminderRunResult> {
  const { nowSeconds, dryRun, siteUrl } = options;
  const subscriptions = await deps.listPastDueSubscriptions();
  const due = subscriptions.flatMap((subscription) => {
    const graceEnd = graceEndOf(subscription);
    return graceEnd !== null && paymentReminderDue(graceEnd, nowSeconds) ? [{ subscription, graceEnd }] : [];
  });
  if (due.length > MAX_PAYMENT_REMINDERS_PER_RUN) throw new Error("Payment reminder run exceeds its safety cap");

  const rows: PaymentReminderRow[] = [];
  for (const { subscription, graceEnd } of due) {
    const endsAt = new Date(graceEnd * 1000).toISOString();
    const row: PaymentReminderRow = {
      outcome: "lookup_failed", email: null, plan: planLabel(reminderPlan(subscription.metadata)), amount: null, endsAt,
      daysLeft: Math.round(((graceEnd - nowSeconds) / 86_400) * 10) / 10, reason: null,
    };
    rows.push(row);
    try {
      const userId = subscription.metadata?.user_id;
      const customerId = customerIdOf(subscription.customer);
      if (!userId || !UUID.test(userId) || !customerId) { row.outcome = "owner_mismatch"; continue; }
      if (await deps.customerIdFor(userId) !== customerId) { row.outcome = "owner_mismatch"; continue; }

      const [customerSubscriptions, entitlements, account] = await Promise.all([
        deps.listCustomerSubscriptions(customerId), deps.entitlementsFor(userId), deps.emailFor(userId),
      ]);
      const expected = { subscriptionId: subscription.id, customerId, userId, graceEnd };
      // The scan may be minutes old: judge from this customer's fresh records (paid since? retried?).
      const current = currentRenewal(customerSubscriptions, expected, nowSeconds);
      if (!current) { row.outcome = "no_longer_due"; continue; }
      const { notice } = current.renewal;
      row.amount = formatAmount(notice.amountCents, notice.currency);
      // Lifetime or complimentary All Access keeps them studying: nothing pauses for them.
      if (otherAccessOutlasts(entitlements, graceEnd)) { row.outcome = "other_access"; continue; }
      if (!account?.confirmed || !account.email) { row.outcome = "no_confirmed_email"; continue; }
      row.email = maskEmail(account.email);
      if (dryRun && await deps.alreadyReminded(subscription.id, endsAt)) { row.outcome = "already_reminded"; continue; }

      row.reason = await deps.failureReason(notice.invoiceId).catch(() => null);
      if (dryRun) { row.outcome = "would_send"; continue; }

      // Last look right before claiming: a payment in the last few seconds must not get this email.
      const latest = currentRenewal(await deps.listCustomerSubscriptions(customerId), expected, nowSeconds);
      if (!latest || latest.renewal.notice.invoiceId !== notice.invoiceId) { row.outcome = "no_longer_due"; continue; }
      const rendered: EmailPayload = {
        to: account.email,
        ...buildPaymentReminderEmail({
          metadata: subscription.metadata, amountCents: notice.amountCents, currency: notice.currency,
          reason: row.reason, graceEnd, payUrl: latest.renewal.notice.payUrl, siteUrl,
        }),
      };
      const payload = await deps.claim(subscription.id, endsAt, userId, rendered);
      if (!payload) { row.outcome = "already_reminded"; continue; }
      if (payload.to !== account.email) { row.outcome = "recipient_changed"; continue; }
      const result = await deps.send({ ...payload, idempotencyKey: `payment-reminder/${subscription.id}/${graceEnd}` });
      if (result.ok) {
        row.outcome = "sent";
        await deps.finish(subscription.id, endsAt, "sent").catch(() => undefined);
      } else if (result.outcome === "unknown") {
        row.outcome = "send_outcome_unknown";
      } else {
        await deps.finish(subscription.id, endsAt, "failed");
        row.outcome = "send_failed";
      }
    } catch (error) {
      row.outcome = "lookup_failed";
      row.failure = safeFailureCode(error);
    }
  }

  const counts: Partial<Record<PaymentReminderOutcome, number>> = {};
  for (const row of rows) counts[row.outcome] = (counts[row.outcome] ?? 0) + 1;
  return { dryRun, scanned: subscriptions.length, notDue: subscriptions.length - due.length, rows, counts };
}
