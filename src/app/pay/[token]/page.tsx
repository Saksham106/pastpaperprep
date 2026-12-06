import type { Metadata } from "next";
import { ParentNotice, ParentPayOffer } from "@/components/parents/ParentPayViews";
import { describeParentPlan, hashParentToken, PARENT_TOKEN, parentPayLinkEnabled, parentPlanBankSlugs } from "@/lib/parent-pay";
import { snapshotOf } from "@/lib/parent-pay-checkout";
import { findLinkByHash, settleLinkFromStripe, type SettledStatus } from "@/lib/parent-pay-server";
import { createStripeClient } from "@/lib/stripe";
import { getStripeConfig, isStripeBillingEnabled } from "@/lib/stripe-config";
import { createAdminClient } from "@/lib/supabase/admin";
import { parentTestimonials } from "@/lib/testimonials";

export const dynamic = "force-dynamic";

// A private link: never indexed, and the token never leaves in a Referer header.
export const metadata: Metadata = {
  title: "Pay for PastPaperPrep",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const NOT_FOUND = { title: "Link not found", line: "Check the link, or ask for a new one." } as const;
const CLOSED = { title: "This link has closed", line: "Ask for a new one if you still want to pay." } as const;
const CONFIRMING = { title: "Confirming your payment", line: "This usually takes under a minute. Refresh the page to check." } as const;

export default async function ParentPayPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ paid?: string }> }) {
  const [{ token }, { paid }] = await Promise.all([params, searchParams]);
  if (!parentPayLinkEnabled() || !PARENT_TOKEN.test(token)) return <ParentNotice {...NOT_FOUND} />;

  const admin = createAdminClient();
  const link = await findLinkByHash(admin, hashParentToken(token));
  if (!link) return <ParentNotice {...NOT_FOUND} />;
  let status: SettledStatus = link.status;
  if (status !== "paid" && (status === "open" || link.checkout_session_id) && isStripeBillingEnabled()) {
    try { status = await settleLinkFromStripe(admin, createStripeClient(getStripeConfig().secretKey), link); } catch { /* treat as open */ }
  }
  const who = link.display_name ?? "Your child";

  if (status === "paid") {
    return <ParentNotice done title="Thank you" line={`${link.display_name ? `${link.display_name} can` : "They can"} start practising now. A receipt is on its way to their account email.`} />;
  }
  if (status === "settling") return <ParentNotice {...CONFIRMING} />;
  if (status !== "open") return <ParentNotice {...CLOSED} />;
  if (paid === "1") {
    // Back from Stripe before the payment is confirmed (e.g. a slower payment method).
    return <ParentNotice {...CONFIRMING} />;
  }

  const snapshot = snapshotOf(link);
  if (!snapshot) return <ParentNotice {...CLOSED} />;
  const plan = describeParentPlan(snapshot);
  const possessive = link.display_name ? `${link.display_name}'s` : "their";
  return <ParentPayOffer who={who} plan={plan} token={token} possessive={possessive} quotes={parentTestimonials(parentPlanBankSlugs(snapshot))} />;
}
