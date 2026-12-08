import "server-only";
import { hasBankAccess, type AccessEntitlement } from "@/lib/access";
import { getEntitlementBanks } from "@/lib/banks";
import { HELPER_NAME } from "@/lib/helper/config";
import { HELPER_FREE_WEEKLY_MESSAGES, HELPER_GUEST_WEEKLY_MESSAGES, type HelperCredits } from "@/lib/helper/credits";
import { findPaymentFailedNotice, type PaymentFailedNotice, type SubscriptionLike } from "@/lib/payment-failed-notice";
import { createStripeClient } from "@/lib/stripe";
import { listCustomerSubscriptions } from "@/lib/stripe-customer-subscriptions";
import { getStripeConfig, isStripeBillingEnabled } from "@/lib/stripe-config";
import { createAdminClient } from "@/lib/supabase/admin";

// What Pepper is told about the person it is helping, as an operator note after their message (never in the cached
// prefix). Plan, credits and billing state only: no email, name, card or payment details. Billing is read live from
// Stripe, and only when the message is about money or access, so ordinary study questions cost no Stripe call.

/** Words that make a billing read worth it. Broad on purpose: a missed read only means a vaguer answer. */
const BILLING_WORDS = /\b(pay|paid|payment|bill|billing|billed|charge|charged|card|invoice|receipt|subscri\w*|renew\w*|cancel\w*|refund\w*|plan|plans|price|pricing|cost|money|trial|lifetime|upgrade|downgrade|pause\w*|resume|expir\w*|locked|access|premium|unlock\w*|declin\w*|fail\w*)\b/i;

export const asksAboutBilling = (text: string): boolean => BILLING_WORDS.test(text);

const day = (iso: string | number) => new Date(typeof iso === "number" ? iso * 1000 : iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const money = (cents: number, currency: string) => `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`;

/** Which banks the account's plan opens right now. */
export function planLine(entitlements: readonly AccessEntitlement[], now = new Date(), banks: readonly { slug: string; title: string }[] = getEntitlementBanks()): string {
  const lifetime = entitlements.some((row) => row.productId === "lifetime_all_access" && (row.status === "active" || row.status === "trialing"));
  const open = banks.filter((bank) => hasBankAccess(bank.slug as never, entitlements, now));
  if (lifetime && open.length) return "Plan: Lifetime All Access (every bank, no renewals).";
  const passEnd = entitlements
    .filter((row) => (row.productId === "exam_pass_banks" || row.productId === "exam_pass_all") && row.expiresAt && banks.some((bank) => hasBankAccess(bank.slug as never, [row], now)))
    .map((row) => row.expiresAt as string).sort().at(-1);
  if (passEnd && open.length) {
    const scope = open.length === banks.length ? "every bank" : `${open.length} ${open.length === 1 ? "bank" : "banks"}: ${open.slice(0, 8).map((bank) => bank.title).join(", ")}${open.length > 8 ? ", and more" : ""}`;
    return `Plan: exam pass (${scope}), paid once, no renewals; access ends ${day(passEnd)}.`;
  }
  if (!open.length) return "Plan: free account (free questions in every bank; no paid banks).";
  if (open.length === banks.length) return "Plan: All Access (every bank).";
  const names = open.slice(0, 8).map((bank) => bank.title).join(", ");
  return `Plan: ${open.length} ${open.length === 1 ? "bank" : "banks"}: ${names}${open.length > 8 ? ", and more" : ""}.`;
}

export function creditsLine(credits: HelperCredits): string {
  const pack = credits.packLeft > 0 ? ` plus ${credits.packLeft} pack credits` : "";
  return `Pepper credits left after this message: ${credits.planLeft} of ${credits.weekly} this week${pack}; the week resets ${day(credits.resetsAt)}.`;
}

export function guestNote(left: number): string {
  return `The student is not signed in. Guests get ${HELPER_GUEST_WEEKLY_MESSAGES} messages a week and have ${left} left after this one; a free account gets ${HELPER_FREE_WEEKLY_MESSAGES} a week and saves progress. You can help them with free questions (Ask ${HELPER_NAME} on the question, or they name it here), but without an account you can't build practice sets or mark a photo of their working: say a free account (/login) unlocks that when it comes up.`;
}

type Raw = SubscriptionLike & { cancel_at_period_end?: unknown; cancel_at?: unknown; items?: { data?: { current_period_end?: unknown; price?: { recurring?: { interval?: unknown } | null } | null }[] } };

/** Pure: the billing lines for an account's subscriptions. Exported for tests. */
export function billingLines(subscriptions: readonly SubscriptionLike[], notice: PaymentFailedNotice | null): string[] {
  const lines: string[] = [];
  if (notice) {
    lines.push(notice.accessEnded
      ? `A payment of ${money(notice.amountCents, notice.currency)} is unpaid and paid access has stopped until it is paid.`
      : `A payment of ${money(notice.amountCents, notice.currency)} is unpaid.${notice.accessEndsAt ? ` Paid access continues until ${day(notice.accessEndsAt)} unless it is paid.` : ""}${notice.nextRetryAt ? ` The card will be tried again on ${day(notice.nextRetryAt)}.` : ""}`);
    lines.push("They can pay it now on /account/billing (open it for them). Say this plainly and first.");
  }
  for (const subscription of (subscriptions as Raw[]).filter((sub) => ["active", "trialing", "past_due", "unpaid", "paused"].includes(sub.status)).slice(0, 3)) {
    const item = subscription.items?.data?.[0];
    const end = typeof item?.current_period_end === "number" ? item.current_period_end : null;
    const interval = item?.price?.recurring?.interval === "year" ? "yearly" : item?.price?.recurring?.interval === "month" ? "monthly" : "";
    const what = `A ${interval ? `${interval} ` : ""}subscription`;
    if (subscription.pause_collection || subscription.status === "paused") lines.push(`${what} is paused.`);
    else if (subscription.cancel_at_period_end === true || typeof subscription.cancel_at === "number") {
      const until = typeof subscription.cancel_at === "number" ? subscription.cancel_at : end;
      lines.push(`${what} is set to cancel${until ? `; access lasts until ${day(until)}` : ""}.`);
    } else if (subscription.status === "trialing") lines.push(`${what} is in a free trial${end ? ` until ${day(end)}` : ""}.`);
    else if (subscription.status === "active" && !notice && end) lines.push(`${what} renews on ${day(end)}.`);
  }
  return lines;
}

/** Live billing state from Stripe, or null when there's nothing to say or it can't be read in time. */
export async function billingNote(userId: string, timeoutMs = 2_500): Promise<string | null> {
  if (!isStripeBillingEnabled()) return null;
  const read = (async () => {
    const { data: customerId, error } = await createAdminClient().rpc("get_stripe_customer_id", { p_user_id: userId });
    if (error || typeof customerId !== "string" || !customerId) return null;
    const subscriptions = await listCustomerSubscriptions(createStripeClient(getStripeConfig().secretKey), customerId);
    const notice = findPaymentFailedNotice(subscriptions, { customerId, userId, nowSeconds: Math.floor(Date.now() / 1000) });
    const lines = billingLines(subscriptions, notice);
    // Nothing found is not proof that nothing is due (a status we don't describe, a one-off invoice): say nothing.
    return lines.length ? lines.join(" ") : null;
  })().catch(() => null);
  try {
    return await Promise.race([read, new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs))]);
  } catch {
    return null;
  }
}

/** The whole note for a signed-in student. */
export function accountNote(lines: (string | null)[]): string {
  return `About this student's account (from our records, current right now; answer questions about it from here, don't repeat it unprompted, and send anything it doesn't cover to hello@pastpaperprep.com):\n${lines.filter(Boolean).map((line) => `- ${line}`).join("\n")}`;
}
