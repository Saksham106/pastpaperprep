import { BANK_PRODUCTS, type ProductId } from "@/lib/access";
import type { Bank, BankSlug } from "@/lib/banks";
import { formatPrice, priceForBankCount, type BillingInterval } from "@/lib/pricing-model";

/** A plan the student picked and can be sent back to checkout with. Checkout re-validates all of it. */
export type CheckoutSelection = { interval: BillingInterval; productId: ProductId; selectedBankIds?: BankSlug[] };

/** An abandoned checkout the student can pick up again. `sessionId` only keys "already shown" in the browser. */
export type ResumableCheckout = CheckoutSelection & { sessionId: string; startedAt: string };

/** What /api/billing/checkout-resume sends: the checkout plus its label and today's price. */
export type CheckoutResumeOffer = ResumableCheckout & CheckoutPlanSummary & { monthlyPrice?: string };

/** How long after leaving checkout the prompt is still offered (most who come back on their own pay within days). */
export const RESUME_WINDOW_SECONDS = 7 * 24 * 60 * 60;
/** Younger sessions are skipped: the student may still be on the Stripe tab. */
export const RESUME_MIN_AGE_SECONDS = 15 * 60;

const SESSION_ID = /^cs_(live|test)_[A-Za-z0-9]{8,200}$/;
const MAX_CUSTOM_BANKS = 5;

type SessionLike = {
  id?: unknown;
  status?: unknown;
  mode?: unknown;
  created?: unknown;
  cancel_url?: unknown;
  metadata?: Record<string, string> | null;
};

const isInterval = (value: unknown): value is BillingInterval => value === "monthly" || value === "annual";
const bankProducts = new Set<string>(Object.values(BANK_PRODUCTS));

function parseBankIds(value: string | undefined, known: ReadonlySet<string>): BankSlug[] | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed) || parsed.length < 2 || parsed.length > MAX_CUSTOM_BANKS) return null;
    if (!parsed.every((id): id is string => typeof id === "string" && known.has(id))) return null;
    if (new Set(parsed).size !== parsed.length) return null;
    return [...parsed].sort() as BankSlug[];
  } catch {
    return null;
  }
}

/** Six or more builder picks bill as All Access, so only the return link keeps them. */
const MIN_PROMOTED_BANKS = 6;

function promotedBuilderBanks(cancelUrl: unknown, interval: BillingInterval, known: ReadonlySet<string>): BankSlug[] | null {
  if (typeof cancelUrl !== "string") return null;
  try {
    const params = new URL(cancelUrl).searchParams;
    if (params.get("product") !== "bundle_custom" || params.get("interval") !== interval) return null;
    const ids = (params.get("banks") ?? "").split(",");
    if (ids.length < MIN_PROMOTED_BANKS || new Set(ids).size !== ids.length || !ids.every((id) => known.has(id))) return null;
    return [...ids].sort() as BankSlug[];
  } catch {
    return null;
  }
}

/**
 * The plan a subscription Checkout Session was for, or null when it isn't one we'd send a student back to.
 * Resuming sends the same request as the first time, so checkout can reuse a still-open session and
 * Back from Stripe lands on the same picks.
 */
export function selectionFromSession(session: SessionLike, knownBankIds: ReadonlySet<string>): CheckoutSelection | null {
  const metadata = session.metadata ?? {};
  const interval = metadata.billing_interval;
  const productId = metadata.product_id;
  if (!isInterval(interval) || typeof productId !== "string") return null;
  if (productId === "bundle_all") {
    const selectedBankIds = promotedBuilderBanks(session.cancel_url, interval, knownBankIds);
    return selectedBankIds ? { interval, productId: "bundle_custom", selectedBankIds } : { interval, productId };
  }
  if (bankProducts.has(productId)) return { interval, productId: productId as ProductId };
  if (productId === "bundle_custom") {
    const selectedBankIds = parseBankIds(metadata.selected_bank_ids, knownBankIds);
    return selectedBankIds ? { interval, productId, selectedBankIds } : null;
  }
  // Grandfathered fixed bundles and anything else: not offered again.
  return null;
}

/**
 * The student's latest subscription checkout, when they left it without paying 15 minutes to 7 days
 * ago. Only the newest session counts: if they paid or started again since, there is nothing to resume.
 * Lifetime, exam pass and Pepper credit-pack sessions are ignored (they carry `purchase_type`), and so are
 * sessions a parent opened from a pay link (`parent_link_id`): the student never saw those.
 */
export function findResumableCheckout(
  sessions: readonly SessionLike[],
  { userId, nowSeconds, knownBankIds }: { userId: string; nowSeconds: number; knownBankIds: ReadonlySet<string> },
): ResumableCheckout | null {
  const own = sessions.filter((session) => session.mode === "subscription"
    && typeof session.created === "number"
    && session.metadata?.user_id === userId
    && !session.metadata?.purchase_type
    && !session.metadata?.parent_link_id);
  const latest = own.reduce<SessionLike | null>((best, session) => !best || (session.created as number) > (best.created as number) ? session : best, null);
  if (!latest || typeof latest.id !== "string" || !SESSION_ID.test(latest.id)) return null;
  if (latest.status !== "open" && latest.status !== "expired") return null;
  const age = nowSeconds - (latest.created as number);
  if (age < RESUME_MIN_AGE_SECONDS || age > RESUME_WINDOW_SECONDS) return null;
  const selection = selectionFromSession(latest, knownBankIds);
  if (!selection) return null;
  return { ...selection, sessionId: latest.id, startedAt: new Date((latest.created as number) * 1000).toISOString() };
}

/** What checkout a /pricing URL asks for, from the parsed intent. Null when it doesn't name one plan. */
export function selectionFromIntent(intent: { initialInterval: BillingInterval; initialProductId?: ProductId; initialBankIds?: readonly BankSlug[] }): CheckoutSelection | null {
  const { initialInterval: interval, initialProductId: productId, initialBankIds: bankIds } = intent;
  if (bankIds?.length) {
    if (bankIds.length === 1) {
      const single = BANK_PRODUCTS[bankIds[0]];
      return single ? { interval, productId: single } : null;
    }
    // Six or more banks bill as All Access; the server promotes the selection itself.
    return { interval, productId: "bundle_custom", selectedBankIds: [...bankIds].sort() };
  }
  if (productId === "bundle_all" || (productId && bankProducts.has(productId))) return { interval, productId };
  return null;
}

/** `price` is always per month ("$7/mo"); annual plans also carry `billedYearly`. */
export type CheckoutPlanSummary = { label: string; price: string; banks?: string; billedYearly?: true };

/** The bank names in a builder plan, up to three, then "+N more". */
function bankNames(ids: readonly string[], banks: readonly Pick<Bank, "slug" | "shortName">[]): string | undefined {
  const names = ids.map((id) => banks.find((bank) => bank.slug === id)?.shortName);
  if (names.some((name) => !name)) return undefined;
  return `${names.slice(0, 3).join(", ")}${names.length > 3 ? ` +${names.length - 3} more` : ""}`;
}

/** "Physics HL", "2 banks" (with their names) or "All Access", with today's site price per month ("$7/mo"). */
export function checkoutPlanSummary(selection: CheckoutSelection, banks: readonly Pick<Bank, "slug" | "shortName">[]): CheckoutPlanSummary | null {
  let count: number;
  let label: string;
  if (selection.productId === "bundle_all") {
    count = 6;
    label = "All Access";
  } else if (selection.productId === "bundle_custom") {
    count = selection.selectedBankIds?.length ?? 0;
    if (count < 2) return null;
    label = count >= 6 ? "All Access" : `${count} banks`;
  } else {
    const slug = (Object.keys(BANK_PRODUCTS) as BankSlug[]).find((bankSlug) => BANK_PRODUCTS[bankSlug] === selection.productId);
    const bank = slug ? banks.find((candidate) => candidate.slug === slug) : undefined;
    if (!bank) return null;
    count = 1;
    label = bank.shortName;
  }
  const cents = priceForBankCount(selection.interval, count);
  const annual = selection.interval === "annual";
  const price = `${formatPrice(annual ? cents / 12 : cents)}/mo`;
  const names = selection.productId === "bundle_custom" && count < 6 ? bankNames(selection.selectedBankIds ?? [], banks) : undefined;
  return { label, price, ...(names ? { banks: names } : {}), ...(annual ? { billedYearly: true as const } : {}) };
}
