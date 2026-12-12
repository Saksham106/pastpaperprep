import { planLabel, reminderDate, reminderPlan } from "@/lib/access-end-reminder";
import { pastDueGraceEnd, type FailedRenewal, type PaymentFailureReason, type SubscriptionLike } from "@/lib/payment-failed-notice";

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

/**
 * Where the grace runs out for a past-due subscription, by the webhook's own rule (pastDueGraceEnd, which
 * gives none while a pause touches the period or a plan change is scheduled). A grace that reaches the period
 * end is skipped too: it would share a row key with the access-end reminder.
 */
export function graceEndOf(subscription: SubscriptionLike): number | null {
  const graceEnd = pastDueGraceEnd(subscription);
  const periodEnd = subscription.items?.data?.[0]?.current_period_end;
  return graceEnd !== null && typeof periodEnd === "number" && graceEnd < periodEnd ? graceEnd : null;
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

/** Reasons where charging the saved card again can't work: the student has to act on the payment page. */
const NEW_CARD_REASONS = new Set<PaymentFailureReason>(["expired_card", "incorrect_details", "card_unusable"]);

/** What the student should do, matched to why it failed (the same split as the in-app notice). */
function actionLine(reason: PaymentFailureReason | null): string {
  if (reason === "authentication_required") return "Open the payment page to confirm it with your bank, or use a different card.";
  if (reason && NEW_CARD_REASONS.has(reason)) return "Your saved card can't be charged again, so please pay with a different card.";
  return "You can pay with the same card or a different one.";
}

/**
 * Short, no guilt, one action: the reason, the date and how to pay. It mentions Stripe's automatic retry only
 * when one is scheduled and could work (`canRetry`, as the in-app notice decides), with its date.
 * A transactional message about the student's own bill: no offer, so no marketing consent or unsubscribe link.
 */
export function buildPaymentReminderEmail(input: {
  metadata: Record<string, string> | null | undefined;
  amountCents: number;
  currency: string;
  reason: PaymentFailureReason | null;
  graceEnd: number;
  /** Stripe's next automatic attempt (unix seconds), or null when none is scheduled. */
  nextRetryAt: number | null;
  /** Retrying the saved card could succeed (retryAllowed: a saved card, and a reason that isn't the card itself). */
  canRetry: boolean;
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
  const pauses = `Your access pauses on ${date} unless it's paid. ${actionLine(input.reason)}`;
  const retry = input.canRetry && input.nextRetryAt && input.nextRetryAt < input.graceEnd
    ? `We'll also try your card again on ${reminderDate(input.nextRetryAt)}. `
    : "";
  const after = `${retry}Once it's paid, your access comes straight back.`;
  const footer = `You're getting this because of your PastPaperPrep subscription. Manage it at ${accountUrl}. Questions: hello@pastpaperprep.com`;
  const text = `${failed}\n\n${pauses}\n\nPay now: ${payUrl}\n\n${after}\n\n--\n${footer}\n`;
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#faf8f5;font-family:Georgia,'Times New Roman',serif;color:#1f1d1a">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px">
<p style="margin:0 0 16px;font-size:17px;line-height:1.5">${escapeHtml(failed)}</p>
<p style="margin:0 0 20px;font-size:17px;line-height:1.5">${escapeHtml(pauses)}</p>
<p style="margin:0 0 20px"><a href="${escapeHtml(payUrl)}" style="display:inline-block;background:#1f1d1a;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-family:Arial,sans-serif;font-size:15px">Pay now</a></p>
<p style="margin:0;font-size:14px;line-height:1.5;color:#55524c">${escapeHtml(after)}</p>
</div>
<p style="max-width:480px;margin:16px auto 0;font-family:Arial,sans-serif;font-size:12px;line-height:1.5;color:#7a766f">You&#39;re getting this because of your PastPaperPrep subscription. <a href="${escapeHtml(accountUrl)}" style="color:#7a766f">Manage it</a>. Questions: hello@pastpaperprep.com</p>
</body></html>`;
  return { subject, text, html };
}

export type PaymentReminderMode = "off" | "dry_run" | "send";
export function paymentReminderMode(value = process.env.PAYMENT_REMINDER_MODE): PaymentReminderMode {
  return value === "send" || value === "dry_run" ? value : "off";
}
