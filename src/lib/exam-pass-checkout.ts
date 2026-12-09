import type Stripe from "stripe";
import { getEntitlementBanks } from "@/lib/banks";
import { hasBankAccess, type AccessEntitlement } from "@/lib/access";
import { examPassMetadata, formatExamPassDate, formatPassCents, type ResolvedExamPass } from "@/lib/exam-pass";
import { examPassUpgradeMetadata, examPassUpgradeProductMetadata, type ResolvedExamPassUpgrade } from "@/lib/exam-pass-upgrade";
import { formatPrice } from "@/lib/pricing-model";

/** Stripe fills in `{CHECKOUT_SESSION_ID}`, so the account page can confirm what was bought. */
export function examPassCheckoutSuccessUrl(siteUrl: string): string {
  return `${siteUrl}/account?checkout=pass-pending&session_id={CHECKOUT_SESSION_ID}`;
}

export function examPassCheckoutCancelUrl(siteUrl: string): string {
  return `${siteUrl}/pricing?plan=pass&checkout=cancelled`;
}

export function examPassName(pass: ResolvedExamPass): string {
  return pass.tier === "all" ? "Exam pass · All Access" : `Exam pass · ${pass.bankIds.length} ${pass.bankIds.length === 1 ? "bank" : "banks"}`;
}

/** Product metadata the webhook checks on the paid line item. */
export function examPassProductMetadata(pass: ResolvedExamPass): Record<string, string> {
  return {
    purchase_type: "exam_pass",
    product_id: pass.productId,
    pass_session: pass.session.id,
    pass_months: String(pass.months),
    ...(pass.tier === "banks" ? { selected_bank_ids: JSON.stringify(pass.bankIds) } : {}),
  };
}

/**
 * The one-time Checkout Session for a pass. No `payment_method_types`: the Dashboard's payment-method settings apply,
 * which is how UPI, wallets and Link reach a one-time payment. Pure, so other routes (the parent pay link) can create
 * it with their own reservation and idempotency key.
 */
export function buildExamPassSessionParams(input: {
  userId: string; customerId: string; pass: ResolvedExamPass; intentId: string; successUrl: string; cancelUrl: string;
}): Stripe.Checkout.SessionCreateParams {
  const { pass } = input;
  const metadata = examPassMetadata(pass, input.userId, input.intentId);
  return {
    mode: "payment",
    customer: input.customerId,
    client_reference_id: input.userId,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: pass.currency,
        unit_amount: pass.amountCents,
        product_data: {
          name: examPassName(pass),
          description: `Access until ${formatExamPassDate(pass.session.accessUntil)} for ${pass.session.label} exams (${pass.months} ${pass.months === 1 ? "month" : "months"}). One payment, no renewals.`,
          metadata: examPassProductMetadata(pass),
        },
      },
    }],
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    metadata,
    payment_intent_data: { metadata },
  };
}

/** True when an open Checkout Session is exactly this pass for this buyer, so it can be resumed instead of replaced. */
export function openSessionMatchesPass(session: Stripe.Checkout.Session, input: { userId: string; customerId: string; pass: ResolvedExamPass; cancelUrl: string }): boolean {
  const expected = examPassMetadata(input.pass, input.userId, "");
  const metadata = session.metadata ?? {};
  return session.mode === "payment" && session.customer === input.customerId && session.client_reference_id === input.userId &&
    session.cancel_url === input.cancelUrl && session.amount_total === input.pass.amountCents && session.currency === input.pass.currency &&
    metadata.purchase_type === expected.purchase_type && metadata.user_id === expected.user_id && metadata.product_id === expected.product_id &&
    metadata.pass_session === expected.pass_session && metadata.pass_months === expected.pass_months && metadata.selected_bank_ids === expected.selected_bank_ids;
}

/** A current pass on this account (any bank it opens). */
export function hasCurrentExamPass(entitlements: readonly AccessEntitlement[], now = new Date()): boolean {
  const passes = entitlements.filter((row) => row.productId === "exam_pass_banks" || row.productId === "exam_pass_all");
  return getEntitlementBanks().some(({ slug }) => hasBankAccess(slug, passes, now));
}

/** The latest end date among current passes, for copy ("Your pass runs until 30 June 2027"). */
export function currentExamPassUntil(entitlements: readonly AccessEntitlement[], now = new Date()): string | null {
  const ends = entitlements
    .filter((row) => (row.productId === "exam_pass_banks" || row.productId === "exam_pass_all") && row.expiresAt && hasCurrentAccessRow(row, now))
    .map((row) => row.expiresAt as string)
    .sort();
  return ends.at(-1) ?? null;
}

function hasCurrentAccessRow(row: AccessEntitlement, now: Date): boolean {
  return getEntitlementBanks().some(({ slug }) => hasBankAccess(slug, [row], now));
}

export function examPassUpgradeCancelUrl(siteUrl: string): string {
  return `${siteUrl}/pricing?checkout=cancelled#add-to-pass`;
}

function upgradeName(upgrade: ResolvedExamPassUpgrade): string {
  if (upgrade.to.tier === "all") return "Exam pass upgrade · All Access";
  const added = upgrade.to.bankIds.length - upgrade.from.bankIds.length;
  return `Exam pass upgrade · ${added} more ${added === 1 ? "bank" : "banks"}`;
}

/** The one-time Checkout Session for adding to a pass: the difference for the months left, same end date. */
export function buildExamPassUpgradeSessionParams(input: {
  userId: string; customerId: string; upgrade: ResolvedExamPassUpgrade; intentId: string; successUrl: string; cancelUrl: string;
}): Stripe.Checkout.SessionCreateParams {
  const { upgrade } = input;
  const metadata = examPassUpgradeMetadata(upgrade, input.userId, input.intentId);
  return {
    mode: "payment",
    customer: input.customerId,
    client_reference_id: input.userId,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: upgrade.currency,
        unit_amount: upgrade.amountCents,
        product_data: {
          name: upgradeName(upgrade),
          description: `Adds to your exam pass until ${formatExamPassDate(upgrade.session.accessUntil)} (${upgrade.months} ${upgrade.months === 1 ? "month" : "months"} left): ${formatPassCents(upgrade.toCents)} for the bigger pass, less ${formatPassCents(upgrade.fromCents)} for yours. One payment, no renewals.`,
          metadata: examPassUpgradeProductMetadata(upgrade),
        },
      },
    }],
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    metadata,
    payment_intent_data: { metadata },
  };
}

/** True when an open Checkout Session is exactly this upgrade for this buyer, so it can be resumed instead of replaced. */
export function openSessionMatchesUpgrade(session: Stripe.Checkout.Session, input: { userId: string; customerId: string; upgrade: ResolvedExamPassUpgrade; cancelUrl: string }): boolean {
  const expected = examPassUpgradeMetadata(input.upgrade, input.userId, "");
  const metadata = session.metadata ?? {};
  return session.mode === "payment" && session.customer === input.customerId && session.client_reference_id === input.userId &&
    session.cancel_url === input.cancelUrl && session.amount_total === input.upgrade.amountCents && session.currency === input.upgrade.currency &&
    Object.entries(expected).every(([key, value]) => key === "billing_intent_id" || metadata[key] === value) &&
    (input.upgrade.to.tier === "banks" || metadata.selected_bank_ids === undefined);
}
