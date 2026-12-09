import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type { AccessEntitlement } from "@/lib/access";
import { fetchAccessEntitlements } from "@/lib/custom-bundle-access";
import { ExamPassInputError } from "@/lib/exam-pass";
import { buildExamPassUpgradeSessionParams, examPassCheckoutSuccessUrl, examPassUpgradeCancelUrl, openSessionMatchesUpgrade } from "@/lib/exam-pass-checkout";
import { examPassHolding, resolveExamPassUpgrade } from "@/lib/exam-pass-upgrade";
import { expireOpenCheckoutSession, oneTimePaymentUnsettled } from "@/lib/lifetime-payment-fence";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { createStripeClient } from "@/lib/stripe";
import { getStripeConfig, isStripeBillingEnabled } from "@/lib/stripe-config";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Adding subjects to the account's current exam pass. The browser sends { tier: "all" } or { tier: "banks",
// addBankIds }; the server reads the pass, prices the difference for the months left (src/lib/exam-pass-upgrade.ts)
// and opens a one-time Checkout under the per-user checkout reservation. The webhook changes the pass only after
// Stripe reports it paid, and only if the pass is still the one priced here.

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

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return json({ error: "Sign in required" }, 401);
  if (!isStripeBillingEnabled()) return json({ error: "Billing is not available yet", code: "BILLING_UNAVAILABLE" }, 503);

  const access = await fetchAccessEntitlements(supabase as never, user.id);
  if (access.error) return json({ error: "Could not verify account access", code: "CHECKOUT_UNAVAILABLE" }, 503);
  const holding = examPassHolding(access.rows as AccessEntitlement[]);
  if (!holding) return json({ error: "There is no exam pass on this account to add to", code: "NO_EXAM_PASS" }, 409);
  let upgrade;
  try {
    const input = body as { tier?: unknown; addBankIds?: unknown };
    upgrade = resolveExamPassUpgrade(holding, { tier: input.tier, addBankIds: input.addBankIds });
  } catch (error) {
    if (error instanceof ExamPassInputError) return json({ error: error.message }, 400);
    throw error;
  }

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

    // The pass was bought through Stripe, so the account already has its customer. The quote is bound to the pass's
    // own payment, so a delayed upgrade can never attach to a pass bought later.
    const [{ data: customerId, error: mapError }, { data: basePaymentIntentId, error: baseError }] = await Promise.all([
      admin.rpc("get_stripe_customer_id", { p_user_id: user.id }),
      admin.rpc("current_exam_pass_payment", { p_user_id: user.id }),
    ]);
    if (mapError) throw mapError;
    if (baseError) throw baseError;
    if (typeof basePaymentIntentId !== "string" || !basePaymentIntentId) return json({ error: "There is no exam pass on this account to add to", code: "NO_EXAM_PASS" }, 409);
    if (typeof customerId !== "string" || !customerId) return json({ error: "This pass can't be changed online", code: "BILLING_SUPPORT" }, 409);
    upgrade = { ...upgrade, basePaymentIntentId };
    const config = getStripeConfig();
    const stripe = createStripeClient(config.secretKey);

    // Settle open Checkouts first: resume this exact upgrade, expire anything else (an expire that finds a session
    // already paid throws, so no second payable checkout is created beside it).
    const cancelUrl = examPassUpgradeCancelUrl(config.siteUrl);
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
      if (!resumableUrl && openSessionMatchesUpgrade(openSession, { userId: user.id, customerId, upgrade, cancelUrl }) &&
        openSession.url && openSession.expires_at > Math.floor(Date.now() / 1000) + 60) {
        resumableUrl = openSession.url;
        continue;
      }
      await expireOpenCheckoutSession(stripe, openSession.id);
    }

    // An earlier one-time payment (the pass itself, by UPI say) must settle first; a disputed one goes to support. A
    // paid upgrade the webhook hasn't recorded yet would make this quote stale, so it waits too.
    const unsettled = await oneTimePaymentUnsettled(stripe, customerId);
    if (unsettled.block === "disputed") return json({ error: "A one-time payment on this account was disputed", code: "BILLING_SUPPORT" }, 409);
    let pending = unsettled.block === "pending";
    if (!pending && unsettled.paidUpgrades.length) {
      const { data: recorded, error: ledgerError } = await admin.from("exam_pass_upgrades").select("payment_intent_id").eq("user_id", user.id).in("payment_intent_id", unsettled.paidUpgrades);
      if (ledgerError) throw ledgerError;
      const seen = new Set((recorded ?? []).map((row: { payment_intent_id: string }) => row.payment_intent_id));
      pending = unsettled.paidUpgrades.some((id) => !seen.has(id));
    }
    if (pending) return json({ error: "A one-time payment on this account is still being confirmed", code: "ONE_TIME_PAYMENT_PENDING" }, 409);

    if (resumableUrl) return json({ url: resumableUrl });

    sessionAttempted = true;
    const session = await stripe.checkout.sessions.create(
      buildExamPassUpgradeSessionParams({ userId: user.id, customerId, upgrade, intentId, successUrl: examPassCheckoutSuccessUrl(config.siteUrl), cancelUrl }),
      { idempotencyKey: `pastpaperprep-pass-upgrade-${intentId}`, timeout: 30_000 },
    );
    if (!session.url) throw new Error("Stripe did not return checkout URL");
    sessionCreated = true;
    return json({ url: session.url });
  } catch (error) {
    console.error("Exam pass upgrade checkout failed", error instanceof Error ? { name: error.name, message: error.message } : { type: typeof error });
    return json({ error: "Checkout is temporarily unavailable", code: "CHECKOUT_UNAVAILABLE" }, 503);
  } finally {
    if (reserved && (!sessionAttempted || sessionCreated)) await admin.rpc("release_billing_checkout", { p_user_id: user.id, p_intent_id: intentId });
  }
}

export const POST = withFailureReporting("/api/billing/pass/upgrade", handlePOST);
