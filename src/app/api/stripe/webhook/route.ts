import { NextResponse } from "next/server";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { serverLog } from "@/lib/server-logs";
import type Stripe from "stripe";
import { processReferralInvoicePaid, processReferralChargeRefunded, processReferralDisputeChanged } from "@/lib/referral-events";
import { createStripeClient } from "@/lib/stripe";
import { getStripeConfig } from "@/lib/stripe-config";
import { buildSubscriptionSync, getSubscriptionEventReference } from "@/lib/stripe-subscriptions";
import { invoiceFromPausedSubscription, subscriptionPauseRelevant, verifyCurrentPeriodPaid } from "@/lib/pause-period-payment";
import { completeResumeTransition, RESUME_INVOICE_PURPOSE, RESUME_PENDING_KEY, ResumeRefunded } from "@/lib/pause-resume-charge";
import { verifyScheduledRenewalPayment } from "@/lib/account-schedule-invoice";
import { createAdminClient } from "@/lib/supabase/admin";
import { captureConversionOutcome } from "@/lib/server-conversion-analytics";
import { lifetimeCheckoutMetadataIsValid, LIFETIME_OFFER } from "@/lib/lifetime-offer";
import { finishLifetimeConversion } from "@/lib/lifetime-conversion-fulfillment";
import { fulfillHelperPack, revokeHelperPackPayment } from "@/lib/helper/pack-fulfillment";
import { fulfillExamPass, fulfillExamPassUpgrade, revokeExamPassPayment } from "@/lib/exam-pass-fulfillment";
import { adoptRenewalPaymentMethod } from "@/lib/renewal-card-adoption";

export const runtime = "nodejs";

async function handlePOST(request: Request) {
  let config;
  try {
    config = getStripeConfig();
  } catch {
    return NextResponse.json({ error: "Stripe webhooks are not configured" }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature" }, { status: 400 });

  const rawBody = await request.text();
  const stripe = createStripeClient(config.secretKey);
  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, config.webhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }
  // Event types are Stripe's enumerated names; ids, customers and amounts stay out of logs.
  serverLog("info", "stripe_webhook", { event_type: /^[a-z_.]{1,60}$/.test(event.type) ? event.type : "other", livemode: event.livemode });

  const admin = createAdminClient();
  if (event.type === "checkout.session.expired") {
    const delivered = event.data.object as Stripe.Checkout.Session;
    if (!delivered.metadata?.conversion_intent_id) return NextResponse.json({ received: true });
    try {
      const current = await stripe.checkout.sessions.retrieve(delivered.id, {}, { timeout: 10_000 });
      const owner = current.client_reference_id;
      const customer = typeof current.customer === "string" ? current.customer : current.customer?.id;
      const intent = current.metadata?.conversion_intent_id;
      if (current.status !== "expired" || current.payment_status !== "unpaid") return NextResponse.json({ received: true });
      if (!owner || !customer || current.mode !== "payment" || !intent ||
          current.metadata?.billing_intent_id !== intent || delivered.metadata.conversion_intent_id !== intent ||
          !lifetimeCheckoutMetadataIsValid(current.metadata, owner)) return NextResponse.json({ error: "Invalid expired conversion" }, { status: 400 });
      const target = await admin.from("lifetime_conversions").select("*").eq("intent_id", intent).maybeSingle();
      if (target.error || !target.data || target.data.user_id !== owner || target.data.customer_id !== customer ||
          target.data.checkout_session_id !== current.id) throw new Error("Expired conversion identity mismatch");
      if (target.data.status !== "pending") return NextResponse.json({ received: true });
      const expired = await admin.rpc("expire_lifetime_conversion", { p_session_id: current.id });
      if (expired.error || expired.data !== true) throw new Error("Conversion expiry fence failed");
      const release = await admin.rpc("release_billing_checkout", { p_user_id: owner, p_intent_id: intent });
      if (release.error) throw release.error;
      return NextResponse.json({ received: true });
    } catch {
      return NextResponse.json({ error: "Conversion expiry could not be verified" }, { status: 503 });
    }
  }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.metadata?.purchase_type === "helper_credits") {
      const result = await fulfillHelperPack(stripe, admin, session, event.created);
      return NextResponse.json(result.body, { status: result.status });
    }
    if (session.metadata?.purchase_type === "exam_pass") {
      const result = await fulfillExamPass(stripe, admin, session, event.created);
      return NextResponse.json(result.body, { status: result.status });
    }
    if (session.metadata?.purchase_type === "exam_pass_upgrade") {
      const result = await fulfillExamPassUpgrade(stripe, admin, session, event.created);
      return NextResponse.json(result.body, { status: result.status });
    }
    if (session.metadata?.purchase_type !== "lifetime") return NextResponse.json({ received: true });
    if (session.metadata.conversion_intent_id !== undefined && session.metadata.conversion_intent_id !== session.metadata.billing_intent_id) return NextResponse.json({ error: "Invalid conversion intent" }, { status: 400 });
    if (!lifetimeCheckoutMetadataIsValid(session.metadata, session.client_reference_id ?? "") || session.mode !== "payment") {
      return NextResponse.json({ error: "Invalid lifetime checkout metadata" }, { status: 400 });
    }
    // `completed` also fires for unpaid asynchronous methods. Only fulfillment
    // follows Stripe's paid status; async success is independently supported.
    if (session.payment_status !== "paid") return NextResponse.json({ received: true });
    try {
      const lineItems = await stripe.checkout.sessions.listLineItems(session.id, { limit: 2, expand: ["data.price.product"] });
      const lifetimeItems = lineItems.data;
      const lifetimeProduct = lifetimeItems.length === 1 ? lifetimeItems[0]?.price?.product : null;
      const productMetadata = lifetimeProduct && typeof lifetimeProduct === "object" && !("deleted" in lifetimeProduct) ? lifetimeProduct.metadata : null;
      const validLineItem = !lineItems.has_more && lifetimeItems.length === 1 && lifetimeItems[0]?.quantity === 1 &&
        lifetimeItems[0]?.amount_subtotal === LIFETIME_OFFER.amountCents && lifetimeItems[0]?.currency === LIFETIME_OFFER.currency &&
        lifetimeItems[0]?.price?.unit_amount === LIFETIME_OFFER.amountCents && lifetimeItems[0]?.price?.currency === LIFETIME_OFFER.currency &&
        !lifetimeItems[0]?.price?.recurring && productMetadata?.purchase_type === "lifetime" && productMetadata?.product_id === LIFETIME_OFFER.productId;
      if (!validLineItem) return NextResponse.json({ error: "Lifetime line item verification failed" }, { status: 400 });
    } catch {
      return NextResponse.json({ error: "Lifetime line item verification failed" }, { status: 500 });
    }
    const userId = session.client_reference_id!;
    const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
    const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
    if (!customerId || !paymentIntentId || session.amount_total !== LIFETIME_OFFER.amountCents || session.currency !== LIFETIME_OFFER.currency) {
      return NextResponse.json({ error: "Lifetime payment verification failed" }, { status: 400 });
    }
    try {
      const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId, {}, { timeout: 10_000 });
      const intentCustomerId = typeof paymentIntent.customer === "string" ? paymentIntent.customer : paymentIntent.customer?.id;
      if (paymentIntent.status !== "succeeded" || intentCustomerId !== customerId ||
        paymentIntent.amount_received !== LIFETIME_OFFER.amountCents || paymentIntent.currency !== LIFETIME_OFFER.currency ||
        paymentIntent.metadata?.user_id !== session.metadata.user_id ||
        paymentIntent.metadata?.product_id !== session.metadata.product_id ||
        paymentIntent.metadata?.purchase_type !== session.metadata.purchase_type ||
        typeof session.metadata.billing_intent_id !== "string" || !session.metadata.billing_intent_id ||
        paymentIntent.metadata?.billing_intent_id !== session.metadata.billing_intent_id) {
        return NextResponse.json({ error: "Lifetime payment verification failed" }, { status: 400 });
      }
    } catch {
      return NextResponse.json({ error: "Lifetime payment verification failed" }, { status: 500 });
    }
    const { data: mappedCustomer, error: mappingError } = await admin.rpc("get_stripe_customer_id", { p_user_id: userId });
    if (mappingError || mappedCustomer !== customerId) return NextResponse.json({ error: "Lifetime customer ownership could not be verified" }, { status: 500 });
    const { error } = await admin.rpc("fulfill_lifetime_purchase", {
      p_user_id: userId, p_session_id: session.id, p_payment_intent_id: paymentIntentId,
      p_amount_cents: session.amount_total, p_currency: session.currency,
      p_purchased_at: new Date((session.created || event.created) * 1000).toISOString(),
    });
    if (error) {
      // A delayed paid event cannot undo a terminal refund/chargeback. The SQL
      // payment lock rejected fulfillment; acknowledge only its exact rejection
      // AND a confirmed durable terminal state. Open disputes remain retryable
      // so a later win can still fulfill an as-yet unrecorded purchase.
      if (error.code === "P0001" && error.message === "lifetime payment is not eligible for fulfillment") {
        const state = await admin.from("lifetime_payment_states").select("status").eq("payment_intent_id", paymentIntentId).maybeSingle();
        if (!state.error && state.data && ["refunded", "lost"].includes(state.data.status)) return NextResponse.json({ received: true });
      }
      return NextResponse.json({ error: "Lifetime purchase fulfillment failed" }, { status: 500 });
    }
    if (session.metadata.conversion_intent_id) {
      try {
        await finishLifetimeConversion(admin, stripe, { intentId: session.metadata.conversion_intent_id, userId, customerId, sessionId: session.id, paymentIntentId });
      } catch {
        return NextResponse.json({ error: "Lifetime conversion cancellation is pending verification" }, { status: 503 });
      }
    }
    // Counted only once every step succeeded, so a delivery Stripe must retry is not counted
    // twice. Best effort; deduplicated by Checkout Session ID.
    await captureConversionOutcome({
      outcome: "lifetime_paid",
      eventKey: `stripe:checkout:${session.id}`,
      userId,
      occurredAt: new Date((session.created || event.created) * 1000).toISOString(),
      product: LIFETIME_OFFER.productId,
      interval: null,
    });
    return NextResponse.json({ received: true });
  }
  if (event.type === "charge.refunded" || event.type === "charge.dispute.created" || event.type === "charge.dispute.updated" || event.type === "charge.dispute.closed") {
    const charge = event.data.object as Stripe.Charge | Stripe.Dispute;
    const isDispute = event.type.startsWith("charge.dispute.");
    const rawPaymentIntent = isDispute ? (charge as Stripe.Dispute).payment_intent : (charge as Stripe.Charge).payment_intent;
    const pi = typeof rawPaymentIntent === "string" ? rawPaymentIntent
      : rawPaymentIntent && typeof rawPaymentIntent === "object" ? rawPaymentIntent.id : null;
    if (pi) {
      // Pepper credit packs: any refund, or a new dispute, removes the pack's unused credits.
      const packRevocation = event.type === "charge.refunded" ? ((charge as Stripe.Charge).amount_refunded > 0 ? "refunded" : null)
        : event.type === "charge.dispute.created" ? "disputed" : null;
      if (packRevocation && !(await revokeHelperPackPayment(stripe, admin, pi, packRevocation))) {
        return NextResponse.json({ error: "Credit pack revocation failed" }, { status: 500 });
      }
      const fullRefund = !isDispute && (charge as Stripe.Charge).amount_refunded >= (charge as Stripe.Charge).amount;
      // Exam passes: a full refund or a new dispute ends the pass. A partial (goodwill) refund keeps it.
      const passRevocation = fullRefund ? "refunded" : event.type === "charge.dispute.created" ? "disputed" : null;
      if (passRevocation && !(await revokeExamPassPayment(stripe, admin, pi, passRevocation))) {
        return NextResponse.json({ error: "Exam pass revocation failed" }, { status: 500 });
      }
      const dispute = isDispute ? charge as Stripe.Dispute : null;
      const disputeId = dispute?.id;
      if (dispute && disputeId) {
        try {
          const currentDispute = await stripe.disputes.retrieve(disputeId, {}, { timeout: 10_000 });
          const currentPi = typeof currentDispute.payment_intent === "string" ? currentDispute.payment_intent : currentDispute.payment_intent?.id;
          if (currentPi !== pi) return NextResponse.json({ error: "Lifetime dispute payment could not be verified" }, { status: 400 });
          const status = currentDispute.status === "won" || currentDispute.status === "warning_closed" ? "won"
            : currentDispute.status === "lost" ? "lost"
              : currentDispute.status === "needs_response" || currentDispute.status === "warning_needs_response" || currentDispute.status === "under_review" || currentDispute.status === "warning_under_review" ? "open" : null;
          if (!status) return NextResponse.json({ error: "Lifetime dispute status could not be verified" }, { status: 500 });
          const { error } = await admin.rpc("sync_lifetime_dispute", { p_payment_intent_id: pi, p_dispute_id: disputeId, p_status: status });
          if (error) return NextResponse.json({ error: "Lifetime dispute state sync failed" }, { status: 500 });
        } catch {
          return NextResponse.json({ error: "Lifetime dispute state could not be verified" }, { status: 500 });
        }
      }
      if (fullRefund) {
        const { error } = await admin.rpc("revoke_lifetime_purchase", { p_payment_intent_id: pi, p_status: "refunded" });
        if (error) return NextResponse.json({ error: "Lifetime access revocation failed" }, { status: 500 });
      }
    }
    // Existing referral refund/dispute bookkeeping still runs below for its own records.
  }

  let invoicePaidReference: string | null = null;
  let invoicePaidId: string | null = null;
  if (event.type === "invoice.paid") {
    const invoice = event.data.object as Stripe.Invoice;
    try {
      await processReferralInvoicePaid(stripe, createAdminClient(), invoice);
    } catch {
      return NextResponse.json({ error: "Referral invoice processing failed" }, { status: 500 });
    }
    // Payment outcomes are independent of entitlement reconciliation. Only capture a
    // positive, signature-verified paid invoice after read-only ownership/catalog checks.
    const subscriptionId = invoice.parent?.type === "subscription_details" ? invoice.parent.subscription_details?.subscription : null;
    if (invoice.status === "paid" && Number.isSafeInteger(invoice.amount_paid) && invoice.amount_paid > 0 &&
      (invoice.billing_reason === "subscription_create" || invoice.billing_reason === "subscription_cycle") && typeof subscriptionId === "string") {
      try {
        const current = await stripe.subscriptions.retrieve(subscriptionId, {}, { timeout: 10_000 });
        const latestInvoiceId = typeof current.latest_invoice === "string" ? current.latest_invoice : current.latest_invoice?.id;
        const metadataUserId = current.metadata?.user_id;
        const customerId = typeof current.customer === "string" ? current.customer : current.customer?.id;
        const invoiceCustomerId = typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
        const validUserId = typeof metadataUserId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(metadataUserId);
        const metadataProductId = current.metadata?.product_id;
        const items = current.items.data;
        const item = items.length === 1 ? items[0] : null;
        const priceId = item?.price?.id;
        const interval = item?.price?.recurring?.interval === "month" ? "monthly"
          : item?.price?.recurring?.interval === "year" ? "annual" : null;
        if (latestInvoiceId === invoice.id && typeof metadataProductId === "string" && typeof priceId === "string" && interval && validUserId && customerId === invoiceCustomerId) {
          const { data: rows, error } = await createAdminClient().rpc("get_checkout_price_catalog", { p_price_id: priceId });
          const matches = !error && Array.isArray(rows) ? rows.filter((row) => row.price_id === priceId && row.product_id === metadataProductId && row.billing_interval === interval && (row.active === true || row.grandfathered === true)) : [];
          const paidAt = invoice.status_transitions?.paid_at ?? invoice.created;
          const { data: mappedCustomer, error: mappingError } = await createAdminClient().rpc("get_stripe_customer_id", { p_user_id: metadataUserId });
          if (matches.length === 1 && !mappingError && mappedCustomer === customerId && Number.isSafeInteger(paidAt) && paidAt > 0) await captureConversionOutcome({
            outcome: invoice.billing_reason === "subscription_create" ? "payment_initial_paid" : "payment_renewal_paid",
            eventKey: `stripe:invoice:${invoice.id}`,
            userId: metadataUserId,
            occurredAt: new Date(paidAt * 1000).toISOString(),
            product: metadataProductId,
            interval,
            selectedBankIds: current.metadata?.selected_bank_ids,
            discounted: (invoice.total_discount_amounts ?? []).some((discount) => discount.amount > 0),
            // Plan changes copy subscription metadata forward, so only the first invoice is attributed.
            ...(invoice.billing_reason === "subscription_create" && current.metadata?.annual_sale ? { campaign: current.metadata.annual_sale } : {}),
          });
        }
      } catch {
        // Lookup/analytics failure must never affect invoice or entitlement processing.
      }
    }
    // A renewal paid with a different saved card (the failed-payment notice's "Use another card") becomes the
    // card for future renewals. Best effort: it never blocks invoice or entitlement processing.
    try {
      const adopted = await adoptRenewalPaymentMethod(stripe, invoice);
      if (adopted === "adopted") serverLog("info", "stripe_renewal_card_adopted", { livemode: event.livemode });
    } catch {
      serverLog("warn", "stripe_renewal_card_adoption_failed", { livemode: event.livemode });
    }
    // Most paid invoices have nothing to do with entitlements. Two kinds reconcile them: the app editor's exact
    // scheduled renewal, and a renewal (or early-resume charge) for a period a pause touches, whose access
    // waits for this payment.
    // A paid flexible-mode resume invoice finishes its resume here too, in case the student's request was lost
    // after the charge. It's settled against the subscription's pending record, then synced under the lease.
    if (invoice.status === "paid" && invoice.metadata?.purpose === RESUME_INVOICE_PURPOSE && typeof invoice.metadata.subscription_id === "string") {
      try {
        const resumed = await stripe.subscriptions.retrieve(invoice.metadata.subscription_id, {}, { timeout: 60_000 });
        const resumedCustomer = typeof resumed.customer === "string" ? resumed.customer : resumed.customer?.id;
        const invoiceCustomer = typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
        if (resumedCustomer !== invoiceCustomer || resumed.metadata?.user_id !== invoice.metadata.user_id) return NextResponse.json({ received: true });
        if (resumed.metadata?.[RESUME_PENDING_KEY] === invoice.id && resumed.pause_collection) await completeResumeTransition(stripe, resumed.id, invoice.id, Date.now());
        invoicePaidReference = resumed.id;
      } catch (error) {
        if (error instanceof ResumeRefunded) return NextResponse.json({ received: true });
        return NextResponse.json({ error: "Could not finish the resume" }, { status: 500 });
      }
    }
    // An off-cycle (`subscription_update`) payment matters only as an early-resume charge: the invoice's own
    // metadata snapshot shows the app's pause window, so unrelated paid invoices skip any extra Stripe read.
    const earlyResumeCharge = invoice.billing_reason === "subscription_update" && invoiceFromPausedSubscription(invoice);
    if (!invoicePaidReference) {
      if (invoice.status !== "paid" || (invoice.billing_reason !== "subscription_cycle" && !earlyResumeCharge) || typeof subscriptionId !== "string") {
        return NextResponse.json({ received: true });
      }
      try {
        const current = await stripe.subscriptions.retrieve(subscriptionId, {}, { timeout: 60_000 });
        const latestInvoiceId = typeof current.latest_invoice === "string" ? current.latest_invoice : current.latest_invoice?.id;
        const scheduleId = typeof current.schedule === "string" ? current.schedule : current.schedule?.id;
        if (!scheduleId) {
          // App-owned pause: re-sync, and let the sync verify the current period's payment under its lease.
          // This paid event needn't be the latest invoice (a newer unrelated invoice must not block recovery).
          if (!subscriptionPauseRelevant(current)) return NextResponse.json({ received: true });
          invoicePaidReference = subscriptionId;
        } else {
          if (latestInvoiceId !== invoice.id) return NextResponse.json({ received: true });
          if (invoice.billing_reason !== "subscription_cycle") return NextResponse.json({ received: true });
          const schedule = await stripe.subscriptionSchedules.retrieve(scheduleId, {}, { timeout: 60_000 });
          if (schedule.metadata?.owner !== "pastpaperprep") return NextResponse.json({ received: true });
          invoicePaidReference = subscriptionId;
          invoicePaidId = invoice.id;
        }
      } catch {
        return NextResponse.json({ error: "Could not verify scheduled invoice" }, { status: 500 });
      }
    }
  }

  if (event.type === "charge.refunded") {
    try {
      await processReferralChargeRefunded(stripe, createAdminClient(), event.data.object as Stripe.Charge);
      return NextResponse.json({ received: true });
    } catch {
      return NextResponse.json({ error: "Referral refund processing failed" }, { status: 500 });
    }
  }

  if (event.type === "refund.created" || event.type === "refund.updated") {
    const refund = event.data.object as Stripe.Refund;
    const chargeId = typeof refund.charge === "string" ? refund.charge : refund.charge?.id;
    if (chargeId) {
      try {
        await processReferralChargeRefunded(stripe, createAdminClient(), { id: chargeId } as Stripe.Charge);
      } catch {
        return NextResponse.json({ error: "Referral refund processing failed" }, { status: 500 });
      }
    }
    return NextResponse.json({ received: true });
  }

  if (event.type === "charge.dispute.created" || event.type === "charge.dispute.updated" || event.type === "charge.dispute.closed") {
    try {
      await processReferralDisputeChanged(stripe, createAdminClient(), event.data.object as Stripe.Dispute);
      return NextResponse.json({ received: true });
    } catch {
      return NextResponse.json({ error: "Referral dispute processing failed" }, { status: 500 });
    }
  }

  let reference;
  try {
    reference = invoicePaidReference ? { subscriptionId: invoicePaidReference } : getSubscriptionEventReference(event);
  } catch {
    return NextResponse.json({ error: "Invalid subscription event" }, { status: 400 });
  }
  if (!reference) return NextResponse.json({ received: true });

  const leaseToken = crypto.randomUUID();
  let acquired: boolean;
  try {
    const { data, error } = await admin.rpc("acquire_stripe_subscription_sync_lease", {
      p_subscription_id: reference.subscriptionId,
      p_lease_token: leaseToken,
    });
    if (error) return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
    acquired = data === true;
  } catch {
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
  if (!acquired) return NextResponse.json({ error: "Subscription sync is busy" }, { status: 503 });

  const response = await (async (): Promise<NextResponse> => {
    try {
      let currentSubscription;
      try {
        currentSubscription = await stripe.subscriptions.retrieve(reference.subscriptionId, {}, { timeout: 60_000 });
      } catch {
        return NextResponse.json({ error: "Could not refresh subscription" }, { status: 500 });
      }

      if (invoicePaidId) {
        const latestInvoiceId = typeof currentSubscription.latest_invoice === "string" ? currentSubscription.latest_invoice : currentSubscription.latest_invoice?.id;
        if (latestInvoiceId !== invoicePaidId) return NextResponse.json({ received: true });
      }
      let paidSecondPhaseScheduleId: string | null = null;
      let unpaidScheduledTarget = false;
      try {
        const phase = await verifyScheduledRenewalPayment(stripe, currentSubscription as Stripe.Subscription);
        unpaidScheduledTarget = phase === "unpaid-phase-two";
        if (phase === "paid-phase-two")paidSecondPhaseScheduleId = typeof currentSubscription.schedule === "string" ? currentSubscription.schedule : currentSubscription.schedule?.id ?? null;
      } catch {
        // A scheduled phase can change bank metadata before its invoice is paid.
        // Never invalidate or grant from an unverified renewal; retry after payment.
        return NextResponse.json({ error: "Scheduled renewal payment is pending or unverifiable" }, { status: 503 });
      }

      // A pause keeps Stripe's status `active` while voiding invoices: for a period it touches, access needs
      // a verified paid invoice for that exact period.
      // Proof is only needed to grant access: a canceled/deleted/unpaid subscription is revoked without it, so a
      // slow invoice lookup can never delay a terminal revocation.
      let pausePeriodPaid = false;
      const wouldGrant = event.type !== "customer.subscription.deleted" && (currentSubscription.status === "active" || currentSubscription.status === "trialing");
      if (wouldGrant && subscriptionPauseRelevant(currentSubscription as Stripe.Subscription)) {
        try {
          pausePeriodPaid = await verifyCurrentPeriodPaid(stripe, currentSubscription as Stripe.Subscription);
        } catch {
          return NextResponse.json({ error: "Could not verify paused period payment" }, { status: 500 });
        }
      }
      let sync;
      try {
        const subscription = currentSubscription as Stripe.Subscription;
        const metadataProductId = subscription.metadata?.product_id;
        const items = subscription.items.data;
        const item = items.length === 1 ? items[0] : null;
        const priceId = item?.price?.id;
        const interval = item?.price?.recurring?.interval === "month" ? "monthly"
          : item?.price?.recurring?.interval === "year" ? "annual" : null;
        if (typeof metadataProductId !== "string" || typeof priceId !== "string" || !interval) {
          throw new Error("Stripe price identity is ambiguous");
        }
        const { data: catalogRows, error: catalogError } = await admin.rpc("get_checkout_price_catalog", { p_price_id: priceId });
        if (catalogError) return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
        const matchingCatalogRows = Array.isArray(catalogRows)
          ? catalogRows.filter((row) => row.price_id === priceId && row.product_id === metadataProductId && row.billing_interval === interval && (row.active === true || row.grandfathered === true))
          : [];
        if (matchingCatalogRows.length !== 1) {
          throw new Error("Stripe price does not match the catalog");
        }
        sync = buildSubscriptionSync(
          { ...event, type: invoicePaidReference ? "customer.subscription.updated" : event.type, data: { object: currentSubscription } },
          (productId, catalogPriceId, catalogInterval) => productId === metadataProductId && catalogPriceId === priceId && catalogInterval === interval,
          // Phase-two metadata is the unpaid target selection; never grace-grant it.
          { allowPastDueGrace: !unpaidScheduledTarget, pausePeriodPaid },
        );
      } catch {
        const { error } = await admin.rpc("invalidate_stripe_subscription_event", {
          p_event_id: event.id,
          p_event_created: event.created,
          p_subscription_id: reference.subscriptionId,
          p_lease_token: leaseToken,
        });
        return error
          ? NextResponse.json({ error: "Webhook processing failed" }, { status: 500 })
          : NextResponse.json({ received: true });
      }
      if (!sync) return NextResponse.json({ received: true });

      const { data: syncResult, error } = await admin.rpc("apply_stripe_subscription_event", {
        p_event_id: sync.eventId,
        p_event_created: sync.eventCreated,
        p_subscription_id: sync.subscriptionId,
        p_customer_id: sync.customerId,
        p_user_id: sync.userId,
        p_product_id: sync.productId,
        p_status: sync.status,
        p_starts_at: sync.startsAt,
        p_expires_at: sync.expiresAt,
        p_quantity: sync.quantity,
        p_price_id: sync.priceId,
        p_interval: sync.interval,
        p_lease_token: leaseToken,
        ...(sync.selectedBankIds ? { p_selected_bank_ids: sync.selectedBankIds } : {}),
      });
      if (error) return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
      if (paidSecondPhaseScheduleId) {
        if (syncResult !== "applied" && syncResult !== "duplicate") return NextResponse.json({ error: "Scheduled renewal sync is unresolved" }, { status: 503 });
        const before = currentSubscription as Stripe.Subscription;
        const beforeItem = before.items.data[0];
        try {
          await stripe.subscriptionSchedules.release(paidSecondPhaseScheduleId, {}, {
            idempotencyKey: `pastpaperprep-paid-schedule-release-${paidSecondPhaseScheduleId}`, timeout: 30_000,
          });
          const [released, after] = await Promise.all([
            stripe.subscriptionSchedules.retrieve(paidSecondPhaseScheduleId, {}, { timeout: 30_000 }),
            stripe.subscriptions.retrieve(before.id, {}, { timeout: 30_000 }),
          ]);
          const afterItem = after.items.data.length === 1 ? after.items.data[0] : null;
          const beforePrice = typeof beforeItem.price === "string" ? beforeItem.price : beforeItem.price.id;
          const afterPrice = afterItem ? typeof afterItem.price === "string" ? afterItem.price : afterItem.price.id : null;
          if (released.id !== paidSecondPhaseScheduleId || released.status !== "released" || released.subscription !== null || released.current_phase !== null ||
            after.id !== before.id || after.schedule !== null || after.status !== "active" || after.customer !== before.customer ||
            !afterItem || afterItem.id !== beforeItem.id || afterPrice !== beforePrice || afterItem.quantity !== beforeItem.quantity ||
            afterItem.current_period_start !== beforeItem.current_period_start || afterItem.current_period_end !== beforeItem.current_period_end ||
            JSON.stringify(Object.entries(after.metadata).sort()) !== JSON.stringify(Object.entries(before.metadata).sort())) throw new Error("Paid schedule release readback mismatch");
        } catch {
          return NextResponse.json({ error: "Paid schedule release is pending verification" }, { status: 503 });
        }
      }
      return NextResponse.json({ received: true });
    } catch {
      return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
    }
  })();
  try {
    const { data, error } = await admin.rpc("release_stripe_subscription_sync_lease", {
      p_subscription_id: reference.subscriptionId,
      p_lease_token: leaseToken,
    });
    if (error || data !== true) return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  } catch {
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
  return response;
}

export const POST = withFailureReporting("/api/stripe/webhook", handlePOST);
