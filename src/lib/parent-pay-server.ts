import "server-only";
import { randomUUID } from "node:crypto";
import type Stripe from "stripe";
import { hasBankAccess, type AccessEntitlement } from "@/lib/access";
import { getEntitlementBanks } from "@/lib/banks";
import { fetchAccessEntitlements } from "@/lib/custom-bundle-access";
import { expireOpenCheckoutSession, hasUnsettledLifetimePayment } from "@/lib/lifetime-payment-fence";
import type { CheckoutSessionLike, ParentCheckoutDeps, ParentLinkRow } from "@/lib/parent-pay-checkout";
import { getCheckoutReferral } from "@/lib/referral-account";
import { getBillingPlan, type StripeConfig } from "@/lib/stripe-config";
import type { createAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof createAdminClient>;

export const LINK_COLUMNS = "id, user_id, product_id, billing_interval, selected_bank_ids, display_name, parent_email_masked, status, created_at, expires_at, checkout_session_id";

export type ParentLinkView = ParentLinkRow & { display_name: string | null; parent_email_masked: string | null; created_at: string };

export async function findLinkByHash(admin: Admin, tokenHash: string): Promise<ParentLinkView | null> {
  const { data, error } = await admin.from("parent_pay_links").select(LINK_COLUMNS).eq("token_hash", tokenHash).maybeSingle();
  if (error) throw error;
  return data as ParentLinkView | null;
}

/** Paid access the student holds now (3-day passes live in their own table, so they never count). */
export async function hasPaidAccess(client: Admin | unknown, userId: string): Promise<boolean> {
  const result = await fetchAccessEntitlements(client as never, userId);
  if (result.error) throw result.error;
  const rows = result.rows as AccessEntitlement[];
  return getEntitlementBanks().some(({ slug }) => hasBankAccess(slug, rows));
}

/**
 * Read the session a link started; a paid one marks the link paid, even when the student cancelled or replaced
 * it while the parent was already paying. Used by the student's status and the parent page.
 */
export async function settleLinkFromStripe(admin: Admin, stripe: Stripe, link: ParentLinkRow): Promise<ParentLinkRow["status"]> {
  if (link.status === "paid") return "paid";
  if (link.checkout_session_id) {
    const session = await stripe.checkout.sessions.retrieve(link.checkout_session_id);
    if (session.status === "complete" && session.metadata?.parent_link_id === link.id) {
      await admin.from("parent_pay_links").update({ status: "paid", closed_at: new Date().toISOString() }).eq("id", link.id).neq("status", "paid");
      return "paid";
    }
  }
  if (link.status !== "open") return link.status;
  if (Date.parse(link.expires_at) <= Date.now()) {
    await admin.from("parent_pay_links").update({ status: "expired", closed_at: new Date().toISOString() }).eq("id", link.id).eq("status", "open");
    return "expired";
  }
  return "open";
}

/**
 * Ends the Checkout Session of a link the student cancelled or replaced, so the parent can't pay for it.
 * Best effort: a session that already completed or expired can't be expired, and a paid one is honoured.
 */
export async function expireParentSession(stripe: Stripe, sessionId: string | null | undefined): Promise<void> {
  if (!sessionId) return;
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.status === "open") await expireOpenCheckoutSession(stripe, sessionId);
  } catch (error) {
    console.error("Parent checkout session could not be expired", { code: (error as { code?: string })?.code ?? "unknown" });
  }
}

export function liveParentCheckoutDeps(admin: Admin, stripe: Stripe, config: StripeConfig): ParentCheckoutDeps {
  return {
    findLink: (tokenHash) => findLinkByHash(admin, tokenHash),
    async closeLink(linkId, status) {
      const { data, error } = await admin.from("parent_pay_links").update({ status, closed_at: new Date().toISOString() }).eq("id", linkId).eq("status", "open").select("id");
      if (error) throw error;
      return Array.isArray(data) && data.length === 1;
    },
    async attachSession(linkId, sessionId) {
      const { data, error } = await admin.from("parent_pay_links").update({ checkout_session_id: sessionId }).eq("id", linkId).eq("status", "open").select("id");
      if (error) throw error;
      return Array.isArray(data) && data.length === 1;
    },
    async retrieveSession(sessionId) {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      return { id: session.id, status: session.status, url: session.url, expires_at: session.expires_at, metadata: session.metadata } satisfies CheckoutSessionLike;
    },
    async student(userId) {
      const { data, error } = await admin.auth.admin.getUserById(userId);
      if (error) throw error;
      return data.user?.email ? { email: data.user.email } : null;
    },
    studentHasPaidAccess: (userId) => hasPaidAccess(admin, userId),
    async reserve(userId, intentId) {
      const { data, error } = await admin.rpc("reserve_billing_checkout", { p_user_id: userId, p_intent_id: intentId });
      if (error) throw error;
      return data === true;
    },
    async confirm(userId, intentId) {
      const { data, error } = await admin.rpc("confirm_billing_checkout", { p_user_id: userId, p_intent_id: intentId });
      if (error) throw error;
      return data === true;
    },
    async release(userId, intentId) {
      const { error } = await admin.rpc("release_billing_checkout", { p_user_id: userId, p_intent_id: intentId });
      if (error) console.error("Parent checkout reservation release failed", { code: error.code });
    },
    async customerFor(userId, email) {
      const claim = async (customerId: string) => {
        const { data, error } = await admin.rpc("claim_stripe_customer", { p_user_id: userId, p_customer_id: customerId });
        if (error) throw error;
        if (typeof data !== "string" || !data) throw new Error("Stripe customer claim did not return a customer");
        return data;
      };
      const { data: mapped, error } = await admin.rpc("get_stripe_customer_id", { p_user_id: userId });
      if (error) throw error;
      if (typeof mapped === "string" && mapped) return mapped;
      const found = await stripe.customers.search({ query: `metadata['user_id']:'${userId}'`, limit: 2 });
      if (found.data.length > 1) throw new Error("Multiple Stripe customers found");
      if (found.data[0]) return claim(found.data[0].id);
      const customer = await stripe.customers.create({ email, metadata: { user_id: userId } }, { idempotencyKey: `pastpaperprep-customer-${userId}` });
      return claim(customer.id);
    },
    async hasConflictingBilling(customerId, userId) {
      const subscriptions = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 100 });
      if (subscriptions.has_more) return true;
      const live = subscriptions.data.some((subscription) => subscription.status !== "canceled" && subscription.status !== "incomplete_expired");
      const foreign = subscriptions.data.some((subscription) => subscription.metadata?.user_id && subscription.metadata.user_id !== userId);
      return live || foreign || await hasUnsettledLifetimePayment(stripe, customerId);
    },
    async expireOpenSessions(customerId) {
      const sessions = await stripe.checkout.sessions.list({ customer: customerId, status: "open", limit: 100 });
      await Promise.all(sessions.data.map(({ id }) => expireOpenCheckoutSession(stripe, id)));
    },
    referralCode: (userId) => getCheckoutReferral(userId),
    price(snapshot) {
      const plan = getBillingPlan(snapshot.productId, snapshot.interval, config, snapshot.productId === "bundle_custom" ? snapshot.selectedBankIds : undefined);
      if (plan.productId !== snapshot.productId) throw new Error("Plan changed since the link was made");
      return { priceId: plan.priceId, quantity: "quantity" in plan && typeof plan.quantity === "number" ? plan.quantity : 1 };
    },
    expireSession: (sessionId) => expireParentSession(stripe, sessionId),
    async createSession(params, idempotencyKey) {
      const session = await stripe.checkout.sessions.create(params as Stripe.Checkout.SessionCreateParams, { idempotencyKey, timeout: 30_000 });
      return { id: session.id, url: session.url };
    },
    newIntentId: () => randomUUID(),
    now: () => Date.now(),
  };
}
