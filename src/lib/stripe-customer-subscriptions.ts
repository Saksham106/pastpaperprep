import "server-only";
import type Stripe from "stripe";
import type { SubscriptionLike } from "@/lib/payment-failed-notice";

const MAX_PAGES = 5;

/** Every subscription of one customer, any status, with its latest invoice expanded. Throws past a safe read limit. */
export async function listCustomerSubscriptions(stripe: Stripe, customerId: string): Promise<SubscriptionLike[]> {
  const subscriptions: SubscriptionLike[] = [];
  let startingAfter: string | undefined;
  for (let page = 0; ; page += 1) {
    if (page === MAX_PAGES) throw new Error("Subscription list exceeds safe read limit");
    const result = await stripe.subscriptions.list({
      customer: customerId, status: "all", limit: 100, expand: ["data.latest_invoice"],
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });
    subscriptions.push(...(result.data as unknown as SubscriptionLike[]));
    if (!result.has_more) break;
    startingAfter = result.data.at(-1)?.id;
    if (!startingAfter) throw new Error("Stripe subscription pagination did not advance");
  }
  return subscriptions;
}
