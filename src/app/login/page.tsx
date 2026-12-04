import Link from "next/link";
import type { Metadata } from "next";
import { AuthEntry } from "@/components/AuthEntry";
import { safeNextPath } from "@/lib/auth";
import { getBillingBanks } from "@/lib/banks";
import { checkoutPlanSummary, selectionFromIntent } from "@/lib/checkout-resume";
import { parsePricingIntent } from "@/lib/pricing-intent";
import { formatPrice, priceForBankCount } from "@/lib/pricing-model";
import { PRIVATE_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = { title: "Sign in", robots: PRIVATE_ROBOTS };

/** The plan a student was checking out when sign-in interrupted them, from the checkout button's return link. */
function checkoutContext(next: string) {
  try {
    const url = new URL(next, "https://pastpaperprep.invalid");
    if (url.pathname !== "/pricing" || url.searchParams.get("continue") !== "1") return undefined;
    const banks = getBillingBanks();
    const selection = selectionFromIntent(parsePricingIntent(url.searchParams, banks));
    const summary = selection ? checkoutPlanSummary(selection, banks) : null;
    if (!selection || !summary) return undefined;
    if (selection.interval !== "annual") return summary;
    // Annual plans lead with the amount actually charged; the per-month figure stays as the secondary line.
    const count = selection.productId === "bundle_all" ? 6 : selection.productId === "bundle_custom" ? Math.min(selection.selectedBankIds?.length ?? 0, 6) : 1;
    return { ...summary, yearlyPrice: `${formatPrice(priceForBankCount("annual", count))}/year` };
  } catch {
    return undefined;
  }
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; mode?: string }>;
}) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const oauthError = params.error === "google" || params.error === "microsoft" ? params.error : null;
  const checkout = checkoutContext(next);

  return (
    <div className="public-surface">
      <section className="auth-page shell">
        <div className="auth-card auth-calm">
          <AuthEntry next={next} checkout={checkout} hasLinkError={Boolean(params.error) && !oauthError} oauthError={oauthError} initialMode={params.mode === "sign-up" ? "sign-up" : "sign-in"} />
          <p className="auth-fine-print">By continuing, you agree to our <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>.</p>
        </div>
      </section>
    </div>
  );
}
