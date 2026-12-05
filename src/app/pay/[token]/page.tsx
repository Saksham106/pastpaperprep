import type { Metadata } from "next";
import { ParentPayButton } from "@/components/parents/ParentPayButton";
import styles from "@/components/parents/parents.module.css";
import { describeParentPlan, hashParentToken, PARENT_TOKEN, parentPayLinkEnabled } from "@/lib/parent-pay";
import { snapshotOf } from "@/lib/parent-pay-checkout";
import { findLinkByHash, settleLinkFromStripe, type SettledStatus } from "@/lib/parent-pay-server";
import { createStripeClient } from "@/lib/stripe";
import { getStripeConfig, isStripeBillingEnabled } from "@/lib/stripe-config";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// A private link: never indexed, and the token never leaves in a Referer header.
export const metadata: Metadata = {
  title: "Pay for PastPaperPrep",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function Closed({ title, line }: { title: string; line: string }) {
  return <div className={styles.page}><section className={styles.box}><h1>{title}</h1><p className={styles.lede}>{line}</p></section></div>;
}

export default async function ParentPayPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ paid?: string }> }) {
  const [{ token }, { paid }] = await Promise.all([params, searchParams]);
  if (!parentPayLinkEnabled() || !PARENT_TOKEN.test(token)) return <Closed title="Link not found" line="Check the link, or ask for a new one." />;

  const admin = createAdminClient();
  const link = await findLinkByHash(admin, hashParentToken(token));
  if (!link) return <Closed title="Link not found" line="Check the link, or ask for a new one." />;
  let status: SettledStatus = link.status;
  if (status !== "paid" && (status === "open" || link.checkout_session_id) && isStripeBillingEnabled()) {
    try { status = await settleLinkFromStripe(admin, createStripeClient(getStripeConfig().secretKey), link); } catch { /* treat as open */ }
  }
  const who = link.display_name ?? "Your child";

  if (status === "paid") {
    return <div className={styles.page}><section className={`${styles.box} ${styles.done}`}>
      <div className={styles.tick} aria-hidden="true">✓</div>
      <h1>Thank you</h1>
      <p className={styles.lede}>{link.display_name ? `${link.display_name}'s plan` : "The plan"} is active now. A receipt is on its way to their account email.</p>
    </section></div>;
  }
  if (status === "settling") return <Closed title="Finishing up" line="Your payment is being confirmed. Refresh this page in a minute." />;
  if (status !== "open") return <Closed title="This link has closed" line="Ask for a new one if you still want to pay." />;
  if (paid === "1") {
    // Back from Stripe before the payment is confirmed (e.g. a slower payment method).
    return <Closed title="Finishing up" line="Your payment is being confirmed. Refresh this page in a minute." />;
  }

  const snapshot = snapshotOf(link);
  if (!snapshot) return <Closed title="This link has closed" line="Ask for a new one if you still want to pay." />;
  const plan = describeParentPlan(snapshot);
  return (
    <div className={styles.page}>
      <section className={styles.box}>
        <h1>{who} asked you to pay for {plan.title}</h1>
        <p className={styles.lede}>{plan.detail}</p>
        <div className={styles.sum}><span>{plan.intervalLabel}</span><strong>{plan.priceLabel}</strong></div>
        <ParentPayButton token={token} />
        <p className={styles.fine}>Paid through Stripe. Renews {snapshot.interval === "monthly" ? "monthly" : "yearly"} with this card until cancelled. Checkout shows {link.display_name ? `${link.display_name}'s` : "their"} account email, where receipts go. {link.display_name ?? "They"} can cancel from their account, or reply to the receipt and we will.</p>
      </section>
    </div>
  );
}
