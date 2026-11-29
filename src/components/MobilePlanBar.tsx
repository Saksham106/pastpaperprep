"use client";

import { useEffect, useState } from "react";
import { formatSaleCents } from "@/lib/annual-sale";
import { perMonthCents } from "@/lib/annual-vs-monthly";
import type { BillingInterval } from "@/lib/pricing-model";
import { trackProductEvent } from "@/lib/product-analytics";
import { PriceFigure } from "@/components/PriceFigure";

export type MobilePlanBarPlan = { mode: "single" | "builder"; bankCount: number; bankName?: string };

const CARD_CTA = ".plan-checkout .billing-actions .button.primary:not(.plan-pick-prompt), .plan-checkout a.button.primary";

/**
 * Phones only (CSS): once a card has a buyable selection, a bar at the bottom shows what was picked and the
 * per-month price, and its button presses that card's own checkout button. Hidden while that button is on screen.
 */
export function MobilePlanBar({ plan, interval, saleLive }: { plan: MobilePlanBarPlan | null; interval: BillingInterval; saleLive: boolean }) {
  const [cardCtaVisible, setCardCtaVisible] = useState(false);
  const mode = plan?.mode;

  useEffect(() => {
    if (!mode || typeof IntersectionObserver === "undefined") return;
    const checkout = document.querySelector(`article[data-plan-mode="${mode}"] .plan-checkout`);
    if (!checkout) return;
    const observer = new IntersectionObserver((entries) => setCardCtaVisible(entries.some((entry) => entry.isIntersecting)), { threshold: 0.2 });
    observer.observe(checkout);
    return () => observer.disconnect();
  }, [mode]);

  if (!plan) return null;
  const allAccess = plan.mode === "builder" && plan.bankCount >= 6;
  const label = plan.mode === "single" ? plan.bankName ?? "One bank" : allAccess ? "All Access" : `${plan.bankCount} banks`;
  const price = formatSaleCents(perMonthCents(interval, plan.bankCount, interval === "annual" && saleLive));

  function continueToCheckout() {
    const card = document.querySelector<HTMLElement>(`article[data-plan-mode="${plan!.mode}"]`);
    const cta = card?.querySelector<HTMLElement>(CARD_CTA);
    trackProductEvent("mobile_plan_bar_click", { plan: plan!.mode, bankCount: plan!.bankCount, interval });
    if (cta) cta.click();
    else card?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  return (
    <div className="mobile-plan-bar" hidden={cardCtaVisible} aria-label="Your plan">
      <p><span>{label}</span><strong><PriceFigure value={price} /><small>/mo</small></strong></p>
      <button type="button" className="button primary" onClick={continueToCheckout}>Continue</button>
    </div>
  );
}
