import type { createStripeClient } from "@/lib/stripe";
import { examPassSession } from "@/lib/exam-pass";

type StripeClient = ReturnType<typeof createStripeClient>;

// Webhook fulfilment can lag behind a buyer who has already paid, so access rows alone cannot fence a second
// purchase. A completed one-time access Checkout (Lifetime or an exam pass) blocks new checkouts while its payment is
// still in flight, or while it is paid and still covers the account: Lifetime for good, a pass until its session's
// end date. Refunded or failed payments don't block. Unknown payment state fails closed.
/**
 * Why an earlier one-time access payment (Lifetime or an exam pass) blocks a new checkout: "pending" while it is still
 * settling or its access is current, "disputed" when its charge was disputed (support sorts those out), else null.
 */
export async function oneTimeAccessPaymentBlock(stripe: StripeClient, customerId: string, now = new Date()): Promise<"pending" | "disputed" | null> {
  let startingAfter: string | undefined;
  do {
    const page = await stripe.checkout.sessions.list({
      customer: customerId,
      status: "complete",
      limit: 100,
      expand: ["data.payment_intent.latest_charge"],
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });
    for (const session of page.data) {
      const type = session.metadata?.purchase_type;
      if (session.mode !== "payment" || (type !== "lifetime" && type !== "exam_pass")) continue;
      const intent = session.payment_intent;
      if (!intent || typeof intent === "string") return "pending";
      if (intent.status === "canceled" || intent.status === "requires_payment_method") continue;
      const charge = intent.latest_charge;
      if (intent.status === "succeeded" && charge && typeof charge !== "string" && charge.refunded) continue;
      if (intent.status === "succeeded" && charge && typeof charge !== "string" && charge.disputed) return "disputed";
      if (type === "exam_pass" && intent.status === "succeeded") {
        const passSession = examPassSession(session.metadata?.pass_session);
        if (passSession && Date.parse(passSession.accessUntil) <= now.getTime()) continue;
      }
      return "pending";
    }
    if (!page.has_more) return null;
    startingAfter = page.data.at(-1)?.id;
    if (!startingAfter) throw new Error("Stripe Checkout Session pagination did not advance");
  } while (true);
}

// Expiring is how a new checkout supersedes an abandoned one. A session that
// did not end up expired (e.g. it completed meanwhile) must stop the new one.
export async function expireOpenCheckoutSession(stripe: StripeClient, sessionId: string): Promise<void> {
  const expired = await stripe.checkout.sessions.expire(sessionId);
  if (expired?.status !== "expired") throw new Error("Checkout Session could not be expired");
}

/**
 * For changing a pass the account already holds: "pending" while any one-time payment (Lifetime, a pass or a pass
 * upgrade) is still processing, "disputed" when a paid one is disputed and not refunded. Unlike
 * oneTimeAccessPaymentBlock, a paid current pass is not a block here. `paidUpgrades` lists the succeeded, unrefunded
 * upgrade payments: the caller must find each in its ledger first, or the webhook hasn't caught up yet.
 */
export async function oneTimePaymentUnsettled(stripe: StripeClient, customerId: string): Promise<{ block: "pending" | "disputed" | null; paidUpgrades: string[] }> {
  const paidUpgrades: string[] = [];
  let startingAfter: string | undefined;
  do {
    const page = await stripe.checkout.sessions.list({
      customer: customerId,
      status: "complete",
      limit: 100,
      expand: ["data.payment_intent.latest_charge"],
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });
    for (const session of page.data) {
      const type = session.metadata?.purchase_type;
      if (session.mode !== "payment" || (type !== "lifetime" && type !== "exam_pass" && type !== "exam_pass_upgrade")) continue;
      const intent = session.payment_intent;
      if (!intent || typeof intent === "string") return { block: "pending", paidUpgrades };
      if (intent.status === "canceled" || intent.status === "requires_payment_method") continue;
      if (intent.status !== "succeeded") return { block: "pending", paidUpgrades };
      const charge = intent.latest_charge;
      if (charge && typeof charge !== "string" && charge.refunded) continue;
      if (charge && typeof charge !== "string" && charge.disputed) return { block: "disputed", paidUpgrades };
      if (type === "exam_pass_upgrade") paidUpgrades.push(intent.id);
    }
    if (!page.has_more) return { block: null, paidUpgrades };
    startingAfter = page.data.at(-1)?.id;
    if (!startingAfter) throw new Error("Stripe Checkout Session pagination did not advance");
  } while (true);
}
