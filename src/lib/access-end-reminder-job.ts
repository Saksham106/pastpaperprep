import {
  buildReminderEmail, evaluateReminder, formatRenewalAmount, maskEmail, otherAccessOutlasts, otherSubscriptionOutlasts, planLabel, undoWouldWork,
  type EntitlementLike, type PlanEditable, type ReminderInterval, type ReminderSubscription,
} from "@/lib/access-end-reminder";
import type { EmailMessage, EmailPayload, EmailResult } from "@/lib/transactional-email";
import { safeFailureCode } from "@/lib/safe-failure-code";

/**
 * The daily "your access ends soon" run. All I/O is injected so the rules can be tested without
 * Stripe or Supabase. Reads are live Stripe (the synced row doesn't store a scheduled cancellation).
 *
 * Dry run reads everything and writes nothing. A real run claims (subscription, end) in the
 * database before sending, so two overlapping runs or a retry never email twice.
 */

export type ReminderJobDeps = {
  /** Every `active` subscription with a scheduled cancellation, across all customers. */
  listCancellingSubscriptions(): Promise<ReminderSubscription[]>;
  listCustomerSubscriptions(customerId: string): Promise<ReminderSubscription[]>;
  /** The subscription as Stripe has it right now, read just before claiming. */
  retrieveSubscription(subscriptionId: string): Promise<ReminderSubscription>;
  /** An open Checkout session or invoice: the undo route refuses until it is resolved. */
  hasOpenBilling(customerId: string): Promise<boolean>;
  planEditable: PlanEditable;
  customerIdFor(userId: string): Promise<string | null>;
  entitlementsFor(userId: string): Promise<EntitlementLike[]>;
  emailFor(userId: string): Promise<{ email: string; confirmed: boolean } | null>;
  /** The renewal the student would pay if they keep their plan; null when Stripe can't say. */
  previewRenewal(customerId: string, subscriptionId: string): Promise<{ cents: number; currency: string } | null>;
  alreadyReminded(subscriptionId: string, endsAt: string): Promise<boolean>;
  /** The payload to send now (the frozen original on a retry), or null when this run must not send. */
  claim(subscriptionId: string, endsAt: string, userId: string, payload: EmailPayload): Promise<EmailPayload | null>;
  finish(subscriptionId: string, endsAt: string, status: "sent" | "failed"): Promise<void>;
  send(message: EmailMessage): Promise<EmailResult>;
};

export type ReminderOutcome =
  | "would_send" | "sent" | "send_failed" | "send_outcome_unknown" | "recipient_changed"
  | "already_reminded" | "no_longer_due" | "owner_mismatch" | "other_access" | "undo_unavailable" | "no_confirmed_email" | "lookup_failed";

export type ReminderRow = {
  outcome: ReminderOutcome;
  /** Masked; the full address never leaves the server. */
  email: string | null;
  plan: string;
  interval: ReminderInterval;
  endsAt: string;
  daysLeft: number;
  renewal: string | null;
  /** Safe code for a lookup_failed row (e.g. 42501), never the error message. */
  failure?: string;
};

export type ReminderRunResult = {
  dryRun: boolean;
  scanned: number;
  notDue: number;
  rows: ReminderRow[];
  counts: Partial<Record<ReminderOutcome, number>>;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A safety cap: about 60 subscriptions exist today; far more due in one day means something is wrong. */
export const MAX_REMINDERS_PER_RUN = 50;

function customerIdOf(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && typeof (value as { id?: unknown }).id === "string") return (value as { id: string }).id;
  return null;
}

/** The fresh record still says this plan ends at the same moment, inside its window, for this owner. */
function stillDue(fresh: ReminderSubscription | undefined, expected: { subscriptionId: string; endsAt: number; customerId: string; userId: string }, nowSeconds: number) {
  if (!fresh || fresh.id !== expected.subscriptionId || customerIdOf(fresh.customer) !== expected.customerId || fresh.metadata?.user_id !== expected.userId) return false;
  const evaluation = evaluateReminder(fresh, nowSeconds);
  return evaluation.due && evaluation.endsAt === expected.endsAt;
}

export async function runAccessEndReminders(deps: ReminderJobDeps, options: { nowSeconds: number; dryRun: boolean; siteUrl: string }): Promise<ReminderRunResult> {
  const { nowSeconds, dryRun, siteUrl } = options;
  const subscriptions = await deps.listCancellingSubscriptions();
  const due = subscriptions.flatMap((subscription) => {
    const evaluation = evaluateReminder(subscription, nowSeconds);
    return evaluation.due ? [{ subscription, evaluation }] : [];
  });
  if (due.length > MAX_REMINDERS_PER_RUN) throw new Error("Access-end reminder run exceeds its safety cap");

  const rows: ReminderRow[] = [];
  for (const { subscription, evaluation } of due) {
    const endsAt = new Date(evaluation.endsAt * 1000).toISOString();
    const row: ReminderRow = {
      outcome: "lookup_failed", email: null, plan: planLabel(evaluation.plan), interval: evaluation.interval, endsAt,
      daysLeft: Math.round(((evaluation.endsAt - nowSeconds) / 86_400) * 10) / 10, renewal: null,
    };
    rows.push(row);
    try {
      const userId = subscription.metadata?.user_id;
      const customerId = customerIdOf(subscription.customer);
      if (!userId || !UUID.test(userId) || !customerId) { row.outcome = "owner_mismatch"; continue; }
      // The subscription's owner must match the account's own customer mapping.
      if (await deps.customerIdFor(userId) !== customerId) { row.outcome = "owner_mismatch"; continue; }

      const [customerSubscriptions, entitlements, account] = await Promise.all([
        deps.listCustomerSubscriptions(customerId), deps.entitlementsFor(userId), deps.emailFor(userId),
      ]);
      if (customerSubscriptions.some((other) => customerIdOf(other.customer) !== customerId || (other.metadata?.user_id !== undefined && other.metadata.user_id !== userId))) { row.outcome = "owner_mismatch"; continue; }
      // The scan may be minutes old: judge everything below from this customer's fresh records.
      const expected = { subscriptionId: subscription.id, endsAt: evaluation.endsAt, customerId, userId };
      if (!stillDue(customerSubscriptions.find((other) => other.id === subscription.id), expected, nowSeconds)) { row.outcome = "no_longer_due"; continue; }
      if (otherSubscriptionOutlasts(customerSubscriptions, subscription.id, evaluation.endsAt) || otherAccessOutlasts(entitlements, evaluation.endsAt)) { row.outcome = "other_access"; continue; }
      // Only remind students whose "Keep my plan" works: legacy prices, extra subscriptions or an open bill would land on an error.
      if (!undoWouldWork(customerSubscriptions, subscription.id, { customerId, userId }, deps.planEditable) || await deps.hasOpenBilling(customerId)) { row.outcome = "undo_unavailable"; continue; }
      if (!account?.confirmed || !account.email) { row.outcome = "no_confirmed_email"; continue; }
      row.email = maskEmail(account.email);
      // A real run lets the claim decide, so a stale claim (timed-out send) can be retried; the dry run just reports.
      if (dryRun && await deps.alreadyReminded(subscription.id, endsAt)) { row.outcome = "already_reminded"; continue; }

      const preview = await deps.previewRenewal(customerId, subscription.id).catch(() => null);
      row.renewal = preview ? formatRenewalAmount(preview.cents, preview.currency, evaluation.interval) : null;
      if (dryRun) { row.outcome = "would_send"; continue; }

      // Last look at the exact subscription before claiming: renewal may have been turned back on.
      if (!stillDue(await deps.retrieveSubscription(subscription.id), expected, nowSeconds)) { row.outcome = "no_longer_due"; continue; }
      const rendered: EmailPayload = { to: account.email, ...buildReminderEmail({ plan: evaluation.plan, endsAt: evaluation.endsAt, renewal: row.renewal, siteUrl }) };
      const payload = await deps.claim(subscription.id, endsAt, userId, rendered);
      if (!payload) { row.outcome = "already_reminded"; continue; }
      // A retry resends the frozen original byte-for-byte (same key, same body). If the address has
      // changed since, the first attempt may already have reached the old one: leave it for a person.
      if (payload.to !== account.email) { row.outcome = "recipient_changed"; continue; }
      const result = await deps.send({ ...payload, idempotencyKey: `access-end-reminder/${subscription.id}/${evaluation.endsAt}` });
      if (result.ok) {
        row.outcome = "sent";
        // Sent is sent: a failed bookkeeping write leaves the claim, and any retry reuses the key and payload.
        await deps.finish(subscription.id, endsAt, "sent").catch(() => undefined);
      } else if (result.outcome === "unknown") {
        // It may have gone out. The claim stays; a later run may resend the same payload under the same
        // key while Resend still deduplicates, after which it waits for manual reconciliation.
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

  const counts: Partial<Record<ReminderOutcome, number>> = {};
  for (const row of rows) counts[row.outcome] = (counts[row.outcome] ?? 0) + 1;
  return { dryRun, scanned: subscriptions.length, notDue: subscriptions.length - due.length, rows, counts };
}
