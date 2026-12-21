"use client";

import { useEffect, useState } from "react";
import { annualSaleCents, formatSaleCents } from "@/lib/annual-sale";
import { firstYearAnnualCents, perMonthCents } from "@/lib/annual-vs-monthly";
import { examPassPerMonthCents, examPassTotalCents, formatPassCents } from "@/lib/exam-pass";
import { formatPrice, priceForBankCount, type BillingInterval } from "@/lib/pricing-model";
import { trackProductEvent } from "@/lib/product-analytics";
import { PriceFigure } from "@/components/PriceFigure";

export type MobilePlanBarPlan = { mode: "single" | "builder"; bankCount: number; bankName?: string };

/** The card's own checkout action, marked by `data-plan-cta` (its styling differs by interval and sign-in state). */
function cardAction(mode: MobilePlanBarPlan["mode"]): HTMLElement | null {
  return document.querySelector<HTMLElement>(`article[data-plan-mode="${mode}"] [data-plan-cta] :is(button, a)`);
}

/** What the buyer is charged, as on the card: the first-year charge and renewal on annual. */
export function mobilePlanBarTerms(interval: BillingInterval, bankCount: number, saleLive: boolean): string {
  if (interval === "monthly") return "Billed monthly";
  const yearly = priceForBankCount("annual", bankCount);
  return saleLive
    ? `${formatSaleCents(firstYearAnnualCents(bankCount, true))} today, then ${formatSaleCents(yearly)}/yr`
    : `${formatSaleCents(yearly)} billed yearly`;
}

/** An ambassador's friend: the card's discounted first payment, per month, and what it renews at. */
function friendBarQuote(interval: BillingInterval, bankCount: number, percentOff: number) {
  const full = priceForBankCount(interval, bankCount);
  const first = annualSaleCents(full, percentOff);
  return interval === "monthly"
    ? { price: formatSaleCents(first), terms: `First month, then ${formatSaleCents(full)}/mo` }
    : { price: formatSaleCents(Math.round(first / 12)), terms: `${formatSaleCents(first)} today, then ${formatSaleCents(full)}/yr` };
}

/**
 * Phones only (CSS): once a card has a buyable selection, a bar at the bottom shows what was picked, the per-month
 * price and the real charge, and its button presses that card's own checkout action. Hidden while that action is on screen.
 * On the exam pass tab (`interval="pass"`) the price is the pass's monthly rate and the charge is the one payment.
 */
export function MobilePlanBar({ plan, interval, saleLive, passMonths, friendPercent }: { plan: MobilePlanBarPlan | null; interval: BillingInterval | "pass"; saleLive: boolean; passMonths?: number; /** Friend discount on this interval's first payment, as the card shows it. */ friendPercent?: number }) {
  const [cardActionVisible, setCardActionVisible] = useState(false);
  const mode = plan?.mode;
  const bankCount = plan?.bankCount;

  // Watch the action itself (not the whole picker), re-bound whenever the card re-renders a different action.
  useEffect(() => {
    if (!mode || typeof IntersectionObserver === "undefined") return;
    let observer: IntersectionObserver | null = null;
    const frame = requestAnimationFrame(() => {
      const action = cardAction(mode);
      if (!action) { setCardActionVisible(false); return; }
      observer = new IntersectionObserver((entries) => setCardActionVisible(entries.some((entry) => entry.isIntersecting)), { threshold: 0.5 });
      observer.observe(action);
    });
    return () => { cancelAnimationFrame(frame); observer?.disconnect(); };
  }, [mode, bankCount, interval]);

  if (!plan) return null;
  const allAccess = plan.mode === "builder" && plan.bankCount >= 6;
  const label = plan.mode === "single" ? plan.bankName ?? "One bank" : allAccess ? "All Access" : `${plan.bankCount} banks`;
  const annualSale = interval === "annual" && saleLive;
  const months = passMonths ?? 1;
  const passBanks = allAccess ? "all" : plan.bankCount;
  const friend = interval !== "pass" && !annualSale && friendPercent ? friendBarQuote(interval, plan.bankCount, friendPercent) : null;
  const price = interval === "pass" ? formatPassCents(examPassPerMonthCents(passBanks, months)) : friend?.price ?? formatSaleCents(perMonthCents(interval, plan.bankCount, annualSale));
  const terms = interval === "pass"
    ? `${formatPrice(examPassTotalCents(passBanks, months))} once for ${months} ${months === 1 ? "month" : "months"}`
    : friend?.terms ?? mobilePlanBarTerms(interval, plan.bankCount, annualSale);

  function continueToCheckout() {
    const action = cardAction(plan!.mode);
    trackProductEvent("mobile_plan_bar_click", { plan: plan!.mode, bankCount: plan!.bankCount, interval });
    if (action) action.click();
    else document.querySelector<HTMLElement>(`article[data-plan-mode="${plan!.mode}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  return (
    <div className="mobile-plan-bar" hidden={cardActionVisible} aria-label="Your plan">
      <p>
        <span>{label}</span>
        <strong><PriceFigure value={price} /><small>/mo</small></strong>
        <span className="mobile-plan-bar-terms">{terms}</span>
      </p>
      <button type="button" className="button primary" onClick={continueToCheckout}>Continue</button>
    </div>
  );
}
