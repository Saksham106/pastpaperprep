import { planLabel, reminderDate, reminderPlan } from "@/lib/access-end-reminder";
import type { FailedRenewal, PaymentFailureReason } from "@/lib/payment-failed-notice";
import { PAST_DUE_GRACE_SECONDS } from "@/lib/stripe-subscriptions";

/**
 * "Your access pauses soon": one email for a failed renewal, shortly before the past-due grace runs out.
 * Stripe's own failed-payment emails don't give a date, and the in-app notice only reaches students who
 * visit, so this says when access pauses and how to fix it. Billing state only (see /privacy).
 */

/** Days before the grace ends that the email goes out. */
export const PAYMENT_REMINDER_LEAD_DAYS = 2;
/** Closer than this to the cut-off, the email would arrive too late to help. */
export const PAYMENT_REMINDER_MIN_LEAD_SECONDS = 12 * 3600;
/** Fallback when Stripe gives no hosted invoice page: the account page shows the notice with its pay buttons. */
export const PAYMENT_REMINDER_FALLBACK_PATH = "/account/subscription";

type ScannedSubscription = {
  status: string;
  pause_collection?: unknown;
  schedule?: unknown;
  items?: { data?: { current_period_start?: unknown; current_period_end?: unknown }[] };
};

function unixSeconds(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;
}

/**
 * Where the grace runs out for a past-due subscription, as the webhook computes it, or null when the
 * webhook wouldn't grant a plain grace (a pause or scheduled change) or the shape is unexpected.
 * A grace that reaches the period end is skipped too: it would share a row key with the access-end reminder.
 */
export function graceEndOf(subscription: ScannedSubscription): number | null {
  if (subscription.status !== "past_due" || subscription.pause_collection || subscription.schedule != null) return null;
  const items = subscription.items?.data;
  if (!Array.isArray(items) || items.length !== 1) return null;
  const start = unixSeconds(items[0].current_period_start);
  const end = unixSeconds(items[0].current_period_end);
  if (!start || !end) return null;
  const graceEnd = start + PAST_DUE_GRACE_SECONDS;
  return graceEnd < end ? graceEnd : null;
}

/** Is a grace end inside the reminder window? */
export function paymentReminderDue(graceEnd: number, nowSeconds: number): boolean {
  const remaining = graceEnd - nowSeconds;
  return remaining <= PAYMENT_REMINDER_LEAD_DAYS * 86_400 && remaining >= PAYMENT_REMINDER_MIN_LEAD_SECONDS;
}

/** The failed renewal's grace end, when the notice rules agree it is still open and not yet over. */
export function renewalGraceEnd(renewal: FailedRenewal): number | null {
  const { accessEndsAt, accessEnded } = renewal.notice;
  if (accessEnded || !accessEndsAt) return null;
  const ms = Date.parse(accessEndsAt);
  return Number.isFinite(ms) ? Math.round(ms / 1000) : null;
}

const REASON_LINE: Record<PaymentFailureReason, string> = {
  insufficient_funds: "Your bank said there weren't enough funds.",
  declined: "Your bank declined it.",
  link_declined: "The payment through Link didn't go through.",
  expired_card: "Your card has expired.",
  incorrect_details: "Some of the card details didn't match.",
  card_unusable: "Your bank won't allow this card for the payment.",
  authentication_required: "Your bank wants you to confirm the payment.",
};

export function formatAmount(cents: number, currency: string): string | null {
  if (!Number.isSafeInteger(cents) || cents <= 0 || !/^[a-z]{3}$/i.test(currency)) return null;
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);
  } catch { return null; }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] as string);
}

/**
 * Short, no guilt, one action: the reason, the date, pay (with this card or another), and that we keep retrying.
 * A transactional message about the student's own bill: no offer, so no marketing consent or unsubscribe link.
 */
export function buildPaymentReminderEmail(input: {
  metadata: Record<string, string> | null | undefined;
  amountCents: number;
  currency: string;
  reason: PaymentFailureReason | null;
  graceEnd: number;
  payUrl: string | null;
  siteUrl: string;
}) {
  const date = reminderDate(input.graceEnd);
  const plan = planLabel(reminderPlan(input.metadata));
  const amount = formatAmount(input.amountCents, input.currency);
  const payUrl = input.payUrl ?? new URL(PAYMENT_REMINDER_FALLBACK_PATH, input.siteUrl).href;
  const accountUrl = new URL("/account/subscription", input.siteUrl).href;
  const subject = `Your PastPaperPrep access pauses on ${date}`;
  const failed = `We couldn't take the ${amount ? `${amount} ` : ""}payment for your ${plan} plan.${input.reason ? ` ${REASON_LINE[input.reason]}` : ""}`;
  const pauses = `Your access pauses on ${date} unless it's paid. You can pay with the same card or a different one.`;
  const retry = "We'll also keep trying your card automatically. Once it's paid, your access comes straight back.";
  const footer = `You're getting this because of your PastPaperPrep subscription. Manage it at ${accountUrl}. Questions: hello@pastpaperprep.com`;
  const text = `${failed}\n\n${pauses}\n\nPay now: ${payUrl}\n\n${retry}\n\n--\n${footer}\n`;
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#faf8f5;font-family:Georgia,'Times New Roman',serif;color:#1f1d1a">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px">
<p style="margin:0 0 16px;font-size:17px;line-height:1.5">${escapeHtml(failed)}</p>
<p style="margin:0 0 20px;font-size:17px;line-height:1.5">Your access pauses on <strong>${escapeHtml(date)}</strong> unless it&#39;s paid. You can pay with the same card or a different one.</p>
<p style="margin:0 0 20px"><a href="${escapeHtml(payUrl)}" style="display:inline-block;background:#1f1d1a;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-family:Arial,sans-serif;font-size:15px">Pay now</a></p>
<p style="margin:0;font-size:14px;line-height:1.5;color:#55524c">${escapeHtml(retry)}</p>
</div>
<p style="max-width:480px;margin:16px auto 0;font-family:Arial,sans-serif;font-size:12px;line-height:1.5;color:#7a766f">You&#39;re getting this because of your PastPaperPrep subscription. <a href="${escapeHtml(accountUrl)}" style="color:#7a766f">Manage it</a>. Questions: hello@pastpaperprep.com</p>
</body></html>`;
  return { subject, text, html };
}

export type PaymentReminderMode = "off" | "dry_run" | "send";
export function paymentReminderMode(value = process.env.PAYMENT_REMINDER_MODE): PaymentReminderMode {
  return value === "send" || value === "dry_run" ? value : "off";
}
