import type { ProductId } from "@/lib/access";
import { validateCustomBankIds } from "@/lib/custom-bundles";
import type { BillingInterval } from "@/lib/stripe-config";
import { isPauseRelevant, pauseAccessExpiry } from "@/lib/subscription-pause";

const SUBSCRIPTION_EVENT_TYPES = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
]);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type ObjectRecord = Record<string, unknown>;

export type SubscriptionEventReference = {
  subscriptionId: string;
};

const STRIPE_PRODUCT_IDS = new Set<ProductId>([
  "bank_igcse", "bank_igcse_additional", "bank_ib_hl", "bank_ib_sl", "bank_ib_ai_hl", "bank_ib_ai_sl",
  "bank_ib_chemistry_hl", "bank_ib_chemistry_sl", "bank_ib_physics_hl", "bank_ib_physics_sl", "bank_ib_biology_hl", "bank_ib_biology_sl", "bank_ib_economics_hl", "bank_ib_economics_sl",
  "bank_igcse_biology_0610", "bank_igcse_economics_0455", "bank_igcse_chemistry_0620", "bank_igcse_physics_0625", "bank_igcse_coordinated_sciences_0654", "bank_igcse_computer_science_0478", "bank_ib_computer_science_hl", "bank_ib_computer_science_sl", "bank_ib_business_management_hl", "bank_ib_business_management_sl", "bank_ib_psychology_hl", "bank_ib_psychology_sl", "bank_ib_history_hl", "bank_ib_history_sl", "bank_ib_ess_hl", "bank_ib_ess_sl", "bank_a_level_maths_9709", "bank_a_level_physics_9702", "bank_a_level_chemistry_9701", "bank_a_level_biology_9700", "bank_a_level_economics_9708", "bank_a_level_computer_science_9618", "bank_a_level_further_maths_9231", "bank_cbse_10_maths", "bank_cbse_10_science", "bank_cbse_12_physics", "bank_cbse_12_chemistry", "bank_cbse_12_maths", "bank_cbse_12_biology", "bank_cbse_12_economics", "bank_cbse_12_accountancy",
  "bundle_igcse", "bundle_ib_aa", "bundle_ib_ai", "bundle_ib_chemistry", "bundle_ib_physics", "bundle_ib_biology", "bundle_ib_economics", "bundle_all", "bundle_custom",
]);

export type SubscriptionSync = {
  eventId: string;
  eventCreated: number;
  subscriptionId: string;
  customerId: string;
  userId: string;
  productId: ProductId;
  selectedBankIds?: ReturnType<typeof validateCustomBankIds>;
  quantity: number;
  priceId: string;
  interval: BillingInterval;
  status: "active" | "trialing" | "revoked";
  startsAt: string;
  expiresAt: string | null;
};

/** Access a failed renewal keeps while unpaid. Stripe keeps retrying for 3 weeks; a later payment restores access. */
export const PAST_DUE_GRACE_SECONDS = 7 * 24 * 60 * 60;
/** The grace before release #678 went live. Renewals that started before then were written with it. */
export const LEGACY_PAST_DUE_GRACE_SECONDS = 14 * 24 * 60 * 60;
/** When the 7-day grace went live in production (2026-12-12 12:22:24 UTC). */
export const SEVEN_DAY_GRACE_FROM_UNIX = Date.UTC(2026, 11, 12, 12, 22, 24) / 1000;

/**
 * Grace for a renewal that started at `periodStartUnix`. Renewals from before the 7-day release keep the
 * 14 days their access was already written with, so a later webhook or the banner never moves their cut-off earlier.
 */
export function pastDueGraceSeconds(periodStartUnix: number): number {
  return periodStartUnix < SEVEN_DAY_GRACE_FROM_UNIX ? LEGACY_PAST_DUE_GRACE_SECONDS : PAST_DUE_GRACE_SECONDS;
}

function record(value: unknown, message: string): ObjectRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(message);
  return value as ObjectRecord;
}

function unixDate(value: unknown): string {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw new Error("Invalid subscription period");
  }
  return new Date(value * 1000).toISOString();
}

export function getSubscriptionEventReference(eventValue: unknown): SubscriptionEventReference | null {
  const event = record(eventValue, "Invalid Stripe event");
  if (typeof event.type !== "string" || !SUBSCRIPTION_EVENT_TYPES.has(event.type)) return null;
  const data = record(event.data, "Invalid Stripe event");
  const subscription = record(data.object, "Invalid Stripe subscription");
  if (typeof subscription.id !== "string") throw new Error("Invalid Stripe subscription");
  return { subscriptionId: subscription.id };
}

export function buildSubscriptionSync(
  eventValue: unknown,
  isPriceAllowed: (productId: ProductId, priceId: string, interval?: BillingInterval) => boolean,
  { allowPastDueGrace = true, pausePeriodPaid = false }: {
    allowPastDueGrace?: boolean;
    /** The webhook verified a paid invoice for this exact period. Only consulted when a pause touches the period. */
    pausePeriodPaid?: boolean;
  } = {},
): SubscriptionSync | null {
  const event = record(eventValue, "Invalid Stripe event");
  if (typeof event.type !== "string" || !SUBSCRIPTION_EVENT_TYPES.has(event.type)) return null;
  if (typeof event.id !== "string" || typeof event.created !== "number") throw new Error("Invalid Stripe event");

  const data = record(event.data, "Invalid Stripe event");
  const subscription = record(data.object, "Invalid Stripe subscription");
  const metadata = record(subscription.metadata, "Invalid subscription metadata");
  if (
    typeof subscription.id !== "string" ||
    typeof subscription.customer !== "string" ||
    typeof metadata.user_id !== "string" ||
    !UUID_PATTERN.test(metadata.user_id) ||
    typeof metadata.product_id !== "string" ||
    !STRIPE_PRODUCT_IDS.has(metadata.product_id as ProductId)
  ) {
    throw new Error("Invalid subscription metadata");
  }

  const items = record(subscription.items, "Invalid subscription items");
  if (!Array.isArray(items.data) || items.data.length !== 1) throw new Error("Invalid subscription items");
  const item = record(items.data[0], "Invalid subscription item");
  const price = record(item.price, "Invalid subscription price");
  if (typeof price.id !== "string") throw new Error("Invalid Stripe price");
  const recurring = record(price.recurring, "Invalid Stripe recurring price");
  const stripeInterval = recurring.interval === "month"
    ? "monthly"
    : recurring.interval === "year"
      ? "annual"
      : null;
  if (!stripeInterval) throw new Error("Invalid Stripe price interval");
  if (typeof item.quantity !== "number" || !Number.isSafeInteger(item.quantity) || item.quantity < 1) {
    throw new Error("Invalid Stripe subscription quantity");
  }
  const quantity = item.quantity;

  let selectedBankIds: ReturnType<typeof validateCustomBankIds> | undefined;
  if (metadata.product_id === "bundle_custom") {
    if (typeof metadata.selected_bank_ids !== "string" || typeof metadata.billing_interval !== "string" || typeof metadata.price_id !== "string") {
      throw new Error("Invalid custom bundle metadata");
    }
    let parsedSelection: unknown;
    try {
      parsedSelection = JSON.parse(metadata.selected_bank_ids);
    } catch {
      throw new Error("Invalid custom bundle metadata");
    }
    try {
      selectedBankIds = validateCustomBankIds(parsedSelection);
    } catch {
      throw new Error("Invalid custom bundle metadata");
    }
    if (metadata.billing_interval !== stripeInterval) {
      throw new Error("Stripe price interval does not match subscription metadata");
    }
    if (metadata.price_id !== price.id) throw new Error("Stripe price metadata does not match subscription");
    if (quantity !== selectedBankIds.length) {
      throw new Error("Custom bundle quantity does not match selection");
    }
  } else if (quantity !== 1) {
    throw new Error("Stripe subscription quantity must be exactly one");
  }
  if (!isPriceAllowed(metadata.product_id as ProductId, price.id, stripeInterval)) {
    throw new Error("Stripe price does not match product");
  }

  const startsAt = unixDate(item.current_period_start);
  const deleted = event.type === "customer.subscription.deleted";
  let entitled = !deleted && (subscription.status === "active" || subscription.status === "trialing");
  const pauseCollectionSet = Boolean(subscription.pause_collection);
  // While a pause touches this period, Stripe's status proves nothing (voided invoices keep it `active`), so
  // access needs a verified paid invoice, and an unpaid `past_due` renewal gets no grace.
  const pauseTouched = isPauseRelevant(pauseCollectionSet, metadata as Record<string, string>, item.current_period_start as number);
  // Stripe is still retrying a failed renewal. Keep access for a bounded grace
  // window from the renewal date; unpaid/canceled after the last retry revokes.
  // Callers disable grace when the current metadata is an unpaid scheduled target.
  const inGrace = allowPastDueGrace && !pauseTouched && !deleted && subscription.status === "past_due";
  let expiresAt: string | null = null;
  if (entitled) {
    expiresAt = pauseAccessExpiry({ expiresAt: unixDate(item.current_period_end), periodStartUnix: item.current_period_start as number, metadata: metadata as Record<string, string>, pauseCollectionSet, periodPaid: pausePeriodPaid });
    // Wholly inside a pause: no access this period (the database also rejects an expiry at or before the start).
    if (expiresAt !== null && expiresAt <= startsAt) { entitled = false; expiresAt = null; }
  }
  if (inGrace) {
    const periodStart = item.current_period_start as number;
    const periodEnd = unixDate(item.current_period_end);
    const graceEnd = unixDate(periodStart + pastDueGraceSeconds(periodStart));
    expiresAt = graceEnd < periodEnd ? graceEnd : periodEnd;
  }

  return {
    eventId: event.id,
    eventCreated: event.created,
    subscriptionId: subscription.id,
    customerId: subscription.customer,
    userId: metadata.user_id,
    productId: metadata.product_id as ProductId,
    ...(selectedBankIds ? { selectedBankIds } : {}),
    quantity,
    priceId: price.id,
    interval: stripeInterval,
    status: entitled ? subscription.status as "active" | "trialing" : inGrace ? "active" : "revoked",
    startsAt,
    expiresAt,
  };
}
