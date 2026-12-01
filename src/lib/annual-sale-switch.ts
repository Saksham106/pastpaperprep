import "server-only";
import type Stripe from "stripe";
import { annualSaleCents, annualSaleCoupon } from "@/lib/annual-sale";
import { resolveAnnualSaleCoupon } from "@/lib/annual-sale-checkout";
import { readEditableCurrentPlan, resolveAccountPlanTarget } from "@/lib/account-plan-target";
import { recurringPriceSubtotal } from "@/lib/account-billing-view";
import type { StripeConfig } from "@/lib/stripe-config";

/**
 * The charge lines Stripe bills for a graduated price at this quantity: one per tier used, with that
 * tier's units and gross amount. `undefined` when the price isn't graduated (one line is expected);
 * `null` when it is graduated but has a shape we don't bill (flat fees, bad bounds), so nothing matches.
 */
export function graduatedTierLines(price: Pick<Stripe.Price, "billing_scheme" | "tiers_mode" | "tiers">, quantity: number): { quantity: number; grossCents: number }[] | null | undefined {
  if (price.billing_scheme !== "tiered" || price.tiers_mode !== "graduated") return undefined;
  if (!Array.isArray(price.tiers) || !price.tiers.length || !Number.isSafeInteger(quantity) || quantity < 1) return null;
  const lines: { quantity: number; grossCents: number }[] = [];
  let lower = 0;
  for (const tier of price.tiers) {
    const upper = tier.up_to === null ? Infinity : tier.up_to;
    if ((upper !== Infinity && !Number.isSafeInteger(upper)) || upper <= lower || !Number.isSafeInteger(tier.unit_amount) || (tier.unit_amount as number) < 0 || (tier.flat_amount ?? 0) !== 0) return null;
    const units = Math.min(quantity, upper) - lower;
    if (units > 0) lines.push({ quantity: units, grossCents: units * (tier.unit_amount as number) });
    if (quantity <= upper) return lines;
    lower = upper;
  }
  return null;
}

/** A switch this account cannot make right now (shown to the user as a 409 with the message). */
export class AnnualSwitchConflict extends Error {}

export type AnnualSwitchQuote = {
  subscription: Stripe.Subscription;
  item: Stripe.SubscriptionItem;
  current: ReturnType<typeof readEditableCurrentPlan>;
  target: ReturnType<typeof resolveAccountPlanTarget>;
  couponId: string;
  percentOff: number;
  /** When the quote was made (seconds); confirm refuses quotes older than five minutes. */
  quotedAt: number;
  /** The monthly period the quote was made in; a renewal in between invalidates it. */
  currentPeriodEnd: number;
  amountDueTodayCents: number;
  creditCents: number;
  taxesCents: number;
  /** Customer balance (e.g. referral credit) Stripe takes off today's charge. */
  accountCreditCents: number;
  firstYearCents: number;
  renewsAtCents: number;
  currency: "usd";
};

type Admin = { rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }> };

/**
 * Monthly → annual, same banks, during the annual sale: charge the first year at the tier's sale
 * price today, less credit for the unused part of the current month.
 *
 * Fails closed: wrong owner, not monthly, not an active standard price, sale over, an open invoice,
 * or a Stripe estimate that is not exactly the discounted annual line minus a credit.
 */
export async function createAnnualSwitchQuote(args: {
  stripe: Stripe;
  admin: Admin;
  userId: string;
  customerId: string;
  subscription: Stripe.Subscription;
  config: StripeConfig;
  now: number;
  environment?: Record<string, string | undefined>;
}): Promise<AnnualSwitchQuote> {
  const { stripe, admin, userId, customerId, subscription, config, now } = args;
  const environment = args.environment ?? process.env;
  const owner = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
  if (owner !== customerId || subscription.metadata?.user_id !== userId) throw new AnnualSwitchConflict("Stripe billing owner mismatch");
  const current = readEditableCurrentPlan(subscription, config, environment);
  if (current.interval !== "monthly") throw new AnnualSwitchConflict("This plan is already billed annually");
  // A coupon already waiting on this plan (e.g. a retention offer) would be replaced; don't drop it silently.
  if (Array.isArray(subscription.discounts) && subscription.discounts.length) throw new AnnualSwitchConflict("This plan already has a discount. Email hello@pastpaperprep.com to switch to annual.");
  const target = resolveAccountPlanTarget({
    selectedBankIds: current.productId === "bundle_all" ? [] : current.selectedBankIds ?? [],
    allAccess: current.productId === "bundle_all",
    interval: "annual",
  }, config, environment);
  if (target.productId !== current.productId || target.quantity !== current.quantity) throw new AnnualSwitchConflict("Annual switch must keep the same banks");
  for (const plan of [current, target]) {
    const { data: rows, error } = await admin.rpc("get_checkout_price_catalog", { p_price_id: plan.priceId });
    if (error) throw error;
    if (!Array.isArray(rows) || !rows.some((row) => row.price_id === plan.priceId && row.product_id === plan.productId && row.billing_interval === plan.interval && row.active === true && row.grandfathered === false)) {
      throw new AnnualSwitchConflict("Current or annual price is not an active standard plan");
    }
  }

  const bankCount = target.productId === "bundle_custom" ? target.quantity : undefined;
  const sale = annualSaleCoupon("annual", target.productId, bankCount, now, environment);
  // Throws AnnualSaleUnavailableError for a missing or mismatched coupon; the route maps it to 503.
  const couponId = await resolveAnnualSaleCoupon(stripe as never, "annual", target.productId, bankCount, now, environment);
  if (!sale || !couponId) throw new AnnualSwitchConflict("The annual sale has ended");

  // A draft renewal would still charge a month after the switch; an open one means an unpaid bill.
  const [openInvoices, draftInvoices] = await Promise.all([
    stripe.invoices.list({ customer: customerId, status: "open", limit: 100 }),
    stripe.invoices.list({ customer: customerId, status: "draft", limit: 100 }),
  ]);
  if (openInvoices.has_more || openInvoices.data.length || draftInvoices.has_more || draftInvoices.data.length) throw new AnnualSwitchConflict("A bill on this account is still being processed. Try again in an hour.");

  const annualPrice = await stripe.prices.retrieve(target.priceId, { expand: ["tiers"] });
  if (annualPrice.id !== target.priceId || !annualPrice.active || annualPrice.currency !== "usd" || annualPrice.recurring?.interval !== "year" || annualPrice.recurring?.interval_count !== 1) {
    throw new AnnualSwitchConflict("Annual price does not match the active plan");
  }
  const renewsAtCents = recurringPriceSubtotal(annualPrice, target.quantity);
  if (renewsAtCents === null || renewsAtCents <= 0) throw new AnnualSwitchConflict("Annual rate is unavailable");
  const firstYearCents = annualSaleCents(renewsAtCents, sale.percentOff);

  const item = subscription.items.data[0];
  const quotedAt = Math.floor(now / 1000);
  if (!Number.isSafeInteger(item.current_period_end)) throw new AnnualSwitchConflict("Subscription period is invalid");
  const preview = await stripe.invoices.createPreview({
    customer: customerId,
    subscription: subscription.id,
    discounts: [{ coupon: couponId }],
    // Flexible billing mode keeps the old monthly anchor on an interval change unless it is reset:
    // without this the "year" would end on the old cycle (~11 months, prorated). Stripe does not
    // allow a fixed proration_date with an anchor reset, so confirm re-quotes and caps the amount.
    subscription_details: { items: [{ id: item.id, price: target.priceId, quantity: target.quantity }], billing_cycle_anchor: "now", proration_behavior: "always_invoice" },
  });
  const lines = preview.lines?.data;
  // Expected shape (verified on a flexible-mode test clock): credit lines for the unused month,
  // marked as prorations, and one charge line for the new year (a fresh period, so not a proration).
  if (!Array.isArray(lines) || lines.length === 0 || preview.lines.has_more
    || lines.some((line) => line.currency !== "usd" || !Number.isSafeInteger(line.amount) || !line.parent?.subscription_item_details
      || (line.amount <= 0 && line.parent.subscription_item_details.proration !== true))) {
    throw new AnnualSwitchConflict("Stripe returned an unsafe or unexpected estimate");
  }
  // Stripe has returned the discounted proration as the line amount; accept a gross amount with
  // discount_amounts too, so either shape is compared on what is actually charged.
  const net = (line: (typeof lines)[number]) => line.amount - (line.discount_amounts ?? []).reduce((sum, discount) => sum + (Number.isSafeInteger(discount.amount) ? discount.amount : Number.NaN), 0);
  const charges = lines.filter((line) => net(line) > 0);
  const creditCents = lines.reduce((sum, line) => sum + (line.amount < 0 ? -line.amount : 0), 0);
  const taxesCents = preview.total_taxes?.reduce((sum, tax) => sum + tax.amount, 0) ?? 0;
  const amount = preview.amount_due;
  // The positive lines are the discounted first year. A fixed price gives exactly one line. A graduated
  // multi-bank price gives one line per tier used (live 2026-11-30, 3 banks: 1 × $48 tier 1 + 2 × $36
  // tier 2, each with its share of the coupon), and each of those must be that tier, on this item and
  // the annual price, for the same fresh year. Anything else means the coupon or the change did not
  // apply as advertised, so nothing is offered. Old-month credits stay the proration lines checked above.
  const expectedTiers = graduatedTierLines(annualPrice, target.quantity);
  const tierLinesMatch = Array.isArray(expectedTiers) && expectedTiers.length > 0 && charges.length === expectedTiers.length
    && charges.every((line, index) => {
      const details = line.parent?.subscription_item_details;
      const price = line.pricing?.price_details?.price;
      const tier = expectedTiers[index];
      const discount = line.amount - net(line);
      return details?.proration === false && details.subscription_item === item.id && details.subscription === subscription.id
        && (typeof price === "string" ? price : price?.id) === target.priceId
        && line.quantity === tier.quantity && line.amount === tier.grossCents
        // The coupon's share on this tier, to the cent Stripe may round either way.
        && Math.abs(discount - tier.grossCents * sale.percentOff / 100) <= 1;
    });
  const period = charges[0]?.period;
  const samePeriod = !!period && charges.every((line) => line.period?.start === period.start && line.period?.end === period.end);
  // ...and the year starts now (anchor reset), not at the old monthly anchor, and runs 365 or 366 days.
  const startsNow = samePeriod && Math.abs(period.start - quotedAt) <= 600;
  const yearDays = startsNow ? (period.end - period.start) / 86_400 : Number.NaN;
  const chargedCents = charges.reduce((sum, line) => sum + net(line), 0);
  if (preview.currency !== "usd" || !Number.isSafeInteger(amount) || !Number.isSafeInteger(taxesCents) || amount < 0
    || (expectedTiers === undefined ? charges.length !== 1 : !tierLinesMatch)
    || chargedCents !== firstYearCents || amount > firstYearCents + taxesCents
    || !(yearDays >= 364.9 && yearDays <= 366.1)) {
    throw new AnnualSwitchConflict("Stripe estimate does not match the sale price");
  }
  const accountCreditCents = Math.max(0, firstYearCents - creditCents + taxesCents - amount);
  return {
    subscription, item, current, target, couponId, percentOff: sale.percentOff, quotedAt, currentPeriodEnd: item.current_period_end,
    amountDueTodayCents: amount, creditCents, taxesCents, accountCreditCents, firstYearCents, renewsAtCents, currency: "usd",
  };
}
