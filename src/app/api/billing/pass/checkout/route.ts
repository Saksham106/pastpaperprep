import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getEntitlementBanks } from "@/lib/banks";
import { hasBankAccess, type AccessEntitlement } from "@/lib/access";
import { LAPSED_SUBSCRIPTION_STATUSES } from "@/lib/checkout-errors";
import { fetchAccessEntitlements } from "@/lib/custom-bundle-access";
import { ExamPassInputError, resolveExamPass } from "@/lib/exam-pass";
import {
  buildExamPassSessionParams, examPassCheckoutCancelUrl, examPassCheckoutSuccessUrl, hasCurrentExamPass, openSessionMatchesPass,
} from "@/lib/exam-pass-checkout";
import { expireOpenCheckoutSession, oneTimeAccessPaymentBlock } from "@/lib/lifetime-payment-fence";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { createStripeClient } from "@/lib/stripe";
import { getStripeConfig, isStripeBillingEnabled } from "@/lib/stripe-config";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// One-time exam pass. The browser sends { tier, session, bankIds }; price, banks and end date come from
// src/lib/exam-pass.ts. A pass is sold only to an account with no current access and no live subscription, under the
// same per-user checkout reservation as subscriptions, and the webhook grants it only after Stripe reports it paid.

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" } as const;
const json = (body: Record<string, unknown>, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

async function handlePOST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Invalid request" }, 400);
  let pass;
  try {
    const input = body as { tier?: unknown; session?: unknown; bankIds?: unknown };
    pass = resolveExamPass({ tier: input.tier, session: input.session, bankIds: input.bankIds });
  } catch (error) {
    if (error instanceof ExamPassInputError) return json({ error: error.message }, 400);
    throw error;
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return json({ error: "Sign in required" }, 401);
  if (!isStripeBillingEnabled()) return json({ error: "Billing is not available yet", code: "BILLING_UNAVAILABLE" }, 503);

  const access = await fetchAccessEntitlements(supabase as never, user.id);
  if (access.error) return json({ error: "Could not verify account access", code: "CHECKOUT_UNAVAILABLE" }, 503);
  const rows = access.rows as AccessEntitlement[];
  if (hasCurrentExamPass(rows)) return json({ error: "An exam pass is already active", code: "EXAM_PASS_ACTIVE" }, 409);
  if (getEntitlementBanks().some(({ slug }) => hasBankAccess(slug, rows))) return json({ error: "This account already has access", code: "EXAM_PASS_HAS_PLAN" }, 409);

  const admin = createAdminClient();
  const intentId = randomUUID();
  let reserved = false;
  let sessionAttempted = false;
  let sessionCreated = false;
  try {
    const { data: reservation, error: reserveError } = await admin.rpc("reserve_billing_checkout", { p_user_id: user.id, p_intent_id: intentId });
    if (reserveError) throw reserveError;
    if (reservation !== true) return json({ error: "Another checkout is already in progress", code: "CHECKOUT_IN_PROGRESS" }, 409);
    reserved = true;
    const { data: eligible, error: confirmError } = await admin.rpc("confirm_billing_checkout", { p_user_id: user.id, p_intent_id: intentId });
    if (confirmError) throw confirmError;
    if (eligible !== true) return json({ error: "Account access changed; reload before checkout", code: "ACCESS_CHANGED" }, 409);

    const config = getStripeConfig();
    const stripe = createStripeClient(config.secretKey);
    const { data: mapped, error: mapError } = await admin.rpc("get_stripe_customer_id", { p_user_id: user.id });
    if (mapError) throw mapError;
    let customerId = typeof mapped === "string" ? mapped : null;
    if (!customerId) {
      const found = await stripe.customers.search({ query: `metadata['user_id']:'${user.id}'`, limit: 2 });
      if (found.data.length > 1) throw new Error("Multiple Stripe customers mapped to account");
      customerId = found.data[0]?.id ?? null;
      if (!customerId) customerId = (await stripe.customers.create({ email: user.email, metadata: { user_id: user.id } }, { idempotencyKey: `pastpaperprep-customer-${user.id}` })).id;
      const { data: claimed, error } = await admin.rpc("claim_stripe_customer", { p_user_id: user.id, p_customer_id: customerId });
      if (error || claimed !== customerId) throw error ?? new Error("Could not claim Stripe customer");
    }

    // Settle open Checkouts FIRST: one that is paid while we look would otherwise be missed by both the open and the
    // completed reads. Each open session is either resumed (the identical pass) or expired, and an expire that finds it
    // already completed throws, so no second payable checkout is created beside it.
    const cancelUrl = examPassCheckoutCancelUrl(config.siteUrl);
    const openSessions = [];
    let openAfter: string | undefined;
    do {
      const openPage = await stripe.checkout.sessions.list({ customer: customerId, status: "open", limit: 100, ...(openAfter ? { starting_after: openAfter } : {}) });
      openSessions.push(...openPage.data);
      openAfter = openPage.has_more ? openPage.data.at(-1)?.id : undefined;
      if (openPage.has_more && !openAfter) throw new Error("Open Checkout pagination did not advance");
    } while (openAfter);
    let resumableUrl: string | undefined;
    for (const openSession of openSessions) {
      if (!resumableUrl && openSessionMatchesPass(openSession, { userId: user.id, customerId, pass, cancelUrl }) &&
        openSession.url && openSession.expires_at > Math.floor(Date.now() / 1000) + 60) {
        resumableUrl = openSession.url;
        continue;
      }
      // Any other open Checkout for this customer (another pass, a subscription) must not stay payable beside it.
      await expireOpenCheckoutSession(stripe, openSession.id);
    }

    // Then what any of them (or anything else) already bought: a subscription that Stripe still bills (or could bill
    // again) means a plan is in place, and an earlier one-time payment must settle or be sorted out first.
    let after: string | undefined;
    do {
      const page = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 100, ...(after ? { starting_after: after } : {}) });
      if (page.data.some((sub) => LAPSED_SUBSCRIPTION_STATUSES.has(sub.status))) {
        return json({ error: "A subscription on this account has an unpaid invoice", code: "PAYMENT_ISSUE" }, 409);
      }
      if (page.data.some((sub) => sub.status !== "canceled" && sub.status !== "incomplete_expired")) {
        return json({ error: "A plan is still active on this account", code: "EXAM_PASS_HAS_PLAN" }, 409);
      }
      after = page.has_more ? page.data.at(-1)?.id : undefined;
      if (page.has_more && !after) throw new Error("Subscription pagination did not advance");
    } while (after);
    const oneTimeBlock = await oneTimeAccessPaymentBlock(stripe, customerId);
    if (oneTimeBlock === "disputed") {
      return json({ error: "A one-time payment on this account was disputed", code: "BILLING_SUPPORT" }, 409);
    }
    if (oneTimeBlock) {
      return json({ error: "A one-time payment on this account is still being confirmed", code: "ONE_TIME_PAYMENT_PENDING" }, 409);
    }

    if (resumableUrl) return json({ url: resumableUrl });

    sessionAttempted = true;
    const session = await stripe.checkout.sessions.create(
      buildExamPassSessionParams({ userId: user.id, customerId, pass, intentId, successUrl: examPassCheckoutSuccessUrl(config.siteUrl), cancelUrl }),
      { idempotencyKey: `pastpaperprep-pass-${intentId}`, timeout: 30_000 },
    );
    if (!session.url) throw new Error("Stripe did not return checkout URL");
    sessionCreated = true;
    return json({ url: session.url });
  } catch (error) {
    console.error("Exam pass checkout failed", error instanceof Error ? { name: error.name, message: error.message } : { type: typeof error });
    return json({ error: "Checkout is temporarily unavailable", code: "CHECKOUT_UNAVAILABLE" }, 503);
  } finally {
    // Release once the session exists too, so Back + a different choice isn't blocked. An uncertain create keeps
    // the lease until it expires, because the session may exist.
    if (reserved && (!sessionAttempted || sessionCreated)) await admin.rpc("release_billing_checkout", { p_user_id: user.id, p_intent_id: intentId });
  }
}

export const POST = withFailureReporting("/api/billing/pass/checkout", handlePOST);
