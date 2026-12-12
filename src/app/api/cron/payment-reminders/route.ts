import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { logCronCrash, logCronOff, logCronPreflightFailed, logCronRun } from "@/lib/cron-run-log";
import { readPaymentFailureReason, type SubscriptionLike } from "@/lib/payment-failed-notice";
import { paymentReminderMode } from "@/lib/payment-reminder";
import { runPaymentReminders, type PaymentReminderJobDeps } from "@/lib/payment-reminder-job";
import { createStripeClient } from "@/lib/stripe";
import { listCustomerSubscriptions } from "@/lib/stripe-customer-subscriptions";
import { getStripeConfig, isStripeBillingEnabled } from "@/lib/stripe-config";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendTransactionalEmail, transactionalEmailConfig } from "@/lib/transactional-email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };
const MAX_PAGES = 20;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

/** Vercel's scheduler sends `Authorization: Bearer $CRON_SECRET`. No secret configured: nobody gets in. */
function authorized(request: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  if (secret.length < 16) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function liveDeps(stripe: Stripe, admin: ReturnType<typeof createAdminClient>, emailConfig: ReturnType<typeof transactionalEmailConfig>): PaymentReminderJobDeps {
  return {
    async listPastDueSubscriptions() {
      const found: SubscriptionLike[] = [];
      let startingAfter: string | undefined;
      for (let page = 0; ; page += 1) {
        if (page === MAX_PAGES) throw new Error("Subscription list exceeds safe read limit");
        const result = await stripe.subscriptions.list({ status: "past_due", limit: 100, ...(startingAfter ? { starting_after: startingAfter } : {}) });
        found.push(...(result.data as unknown as SubscriptionLike[]));
        if (!result.has_more) return found;
        startingAfter = result.data.at(-1)?.id;
        if (!startingAfter) throw new Error("Stripe subscription pagination did not advance");
      }
    },
    listCustomerSubscriptions: (customerId) => listCustomerSubscriptions(stripe, customerId),
    async customerIdFor(userId) {
      const { data, error } = await admin.rpc("get_stripe_customer_id", { p_user_id: userId });
      if (error) throw error;
      return typeof data === "string" && data ? data : null;
    },
    async entitlementsFor(userId) {
      const { data, error } = await admin.from("entitlements").select("product_id,status,source,expires_at").eq("user_id", userId);
      if (error) throw error;
      return data ?? [];
    },
    async emailFor(userId) {
      const { data, error } = await admin.auth.admin.getUserById(userId);
      if (error) throw error;
      const user = data.user;
      if (!user?.email) return null;
      return { email: user.email, confirmed: Boolean(user.email_confirmed_at) };
    },
    failureReason: (invoiceId) => readPaymentFailureReason(stripe, invoiceId),
    async alreadyReminded(subscriptionId, endsAt) {
      const { data, error } = await admin.from("subscription_end_reminders").select("status").eq("subscription_id", subscriptionId).eq("ends_at", endsAt).maybeSingle();
      if (error) throw error;
      return data !== null;
    },
    async claim(subscriptionId, endsAt, userId, payload) {
      const { data, error } = await admin.rpc("claim_subscription_end_reminder", { p_subscription_id: subscriptionId, p_ends_at: endsAt, p_user_id: userId, p_payload: payload });
      if (error) throw error;
      if (data === null || data === undefined) return null;
      const stored = data as Record<string, unknown>;
      if (typeof stored.to !== "string" || typeof stored.subject !== "string" || typeof stored.text !== "string" || typeof stored.html !== "string") throw new Error("Stored reminder payload is malformed");
      return { to: stored.to, subject: stored.subject, text: stored.text, html: stored.html };
    },
    async finish(subscriptionId, endsAt, status) {
      const { error } = await admin.rpc("finish_subscription_end_reminder", { p_subscription_id: subscriptionId, p_ends_at: endsAt, p_status: status });
      if (error) throw error;
    },
    async send(message) {
      if (!emailConfig) return { ok: false, outcome: "rejected" };
      return sendTransactionalEmail(message, emailConfig);
    },
  };
}

/**
 * Daily "your access pauses soon" emails for failed renewals (vercel.json `schedules`).
 * PAYMENT_REMINDER_MODE: `off` (default, does nothing), `dry_run` (lists who would be emailed), `send`.
 * `?dry_run=1` always lists without writing or sending, whatever the mode.
 */
const JOB = "payment_reminders";

export async function GET(request: Request) {
  if (!authorized(request)) return json({ error: "Unauthorized" }, 401);
  const mode = paymentReminderMode();
  const explicitDryRun = new URL(request.url).searchParams.get("dry_run") === "1";
  if (mode === "off" && !explicitDryRun) { logCronOff(JOB); return json({ status: "off" }); }
  const dryRun = mode !== "send" || explicitDryRun;
  if (!isStripeBillingEnabled()) { logCronPreflightFailed(JOB, "billing_unavailable"); return json({ error: "Billing is not available" }, 503); }
  const emailConfig = transactionalEmailConfig();
  if (!dryRun && !emailConfig) { logCronPreflightFailed(JOB, "email_not_configured"); return json({ error: "Email is not configured" }, 503); }

  try {
    const config = getStripeConfig();
    const result = await runPaymentReminders(
      liveDeps(createStripeClient(config.secretKey), createAdminClient(), emailConfig),
      { nowSeconds: Math.floor(Date.now() / 1000), dryRun, siteUrl: config.siteUrl },
    );
    console.info("Payment reminders", { dryRun: result.dryRun, scanned: result.scanned, notDue: result.notDue, counts: result.counts });
    logCronRun(JOB, result, result.rows.flatMap((row) => row.failure ? [row.failure] : []));
    return json(result);
  } catch (error) {
    console.error("Payment reminder run failed", error instanceof Error ? { name: error.name } : { type: typeof error });
    logCronCrash(JOB, error);
    return json({ error: "Reminder run failed" }, 503);
  }
}
