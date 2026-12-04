"use client";

import Image from "next/image";

import Link from "next/link";
import { BookOpen, CrownSimple, ShieldCheck, SlidersHorizontal } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CustomBundleCheckout, LifetimeCheckout, PlanCheckout } from "@/components/BillingActions";
import { ParentPayLink } from "@/components/parents/ParentPayLink";
import { AccountBillingDetails, CurrentSubscriptionSummary } from "@/components/AccountBillingDetails";
import { AccountSubscriptionEditor } from "@/components/AccountSubscriptionEditor";
import { CourseIcon, courseToneForBank } from "@/components/CourseIcon";
import type { ProductId } from "@/lib/access";
import { BANK_PRODUCTS, bankEntryHref, hasFreeTier } from "@/lib/access";
import { freeTierScope } from "@/lib/free-tier-scope";
import { type Bank, type BankSlug } from "@/lib/banks";
import { getGraduatedBundlePrice } from "@/lib/custom-bundles";
import { getCatalogBank, getCatalogBanksForDisplay, getCatalogRuntimeBanks } from "@/lib/catalog";
import { PRICING_MODEL } from "@/lib/pricing-model";
import { trackProductEvent } from "@/lib/product-analytics";
import type { UpgradePlacement } from "@/lib/upgrade-copy";
import { clearCheckoutParam } from "@/components/CheckoutReturnTracker";
import { annualSavingPercent, formatPrice, maximumAnnualSavingPercent, priceForBankCount } from "@/lib/pricing-model";
import { QualificationTabs } from "@/components/QualificationTabs";
import { PricingBankFocus, secondSubjectOptions } from "@/components/PricingBankFocus";
import { TestimonialGrid } from "@/components/Testimonial";
import { PRICING_TESTIMONIALS } from "@/lib/testimonials";
import { ANNUAL_SALE, ANNUAL_SALE_MAX_PERCENT, annualSaleLiveInBrowser, annualSaleTierForBankCount, formatSaleCents } from "@/lib/annual-sale";
import { AnnualSaleHeadline, AnnualSalePrice } from "@/components/AnnualSalePrice";
import { MobilePlanBar } from "@/components/MobilePlanBar";
import { cardAnnualPerMonth } from "@/lib/annual-vs-monthly";
import { PriceFigure } from "@/components/PriceFigure";
import { useAnnualSaleLive } from "@/components/useAnnualSaleLive";

function bankSlugForProduct(productId: string): BankSlug | undefined {
  return getCatalogBanksForDisplay().find((bank) => bank.productId === productId)?.slug;
}

const PLANS = [
  {
    name: "One Bank", label: PRICING_MODEL.oneBank.label, monthly: formatPrice(PRICING_MODEL.oneBank.monthlyCents), annualMonthly: formatPrice(PRICING_MODEL.oneBank.annualCents / 12), annual: formatPrice(PRICING_MODEL.oneBank.annualCents), annualSaving: `${annualSavingPercent(PRICING_MODEL.oneBank.monthlyCents, PRICING_MODEL.oneBank.annualCents)}%`,
    description: "Focus on one syllabus.", mode: "single" as const, tone: "starter", popular: false, icon: BookOpen, cta: "Choose One Bank",
  },
  {
    name: "Build Your Plan", label: `${PRICING_MODEL.builder.minBanks} to ${PRICING_MODEL.builder.maxBanks} banks`, monthly: formatPrice(PRICING_MODEL.builder.baseMonthlyCents), annualMonthly: formatPrice(PRICING_MODEL.builder.baseAnnualCents / 12), annual: `${formatPrice(PRICING_MODEL.builder.baseAnnualCents)}+`, annualSaving: `${annualSavingPercent(PRICING_MODEL.builder.baseMonthlyCents, PRICING_MODEL.builder.baseAnnualCents)}%`,
    description: "Mix the banks you actually take.", mode: "builder" as const, tone: "builder", popular: true, icon: SlidersHorizontal, cta: "Build Your Plan",
  },
  {
    name: "All Access", label: PRICING_MODEL.allAccess.label, monthly: formatPrice(PRICING_MODEL.allAccess.monthlyCents), annualMonthly: formatPrice(PRICING_MODEL.allAccess.annualCents / 12), annual: formatPrice(PRICING_MODEL.allAccess.annualCents), annualSaving: `${annualSavingPercent(PRICING_MODEL.allAccess.monthlyCents, PRICING_MODEL.allAccess.annualCents)}%`,
    description: "Everything, including future banks.", mode: "all" as const, tone: "premium", popular: false, icon: CrownSimple, cta: "Unlock all banks",
  },
] as const;

type BillingInterval = "monthly" | "annual";

function PlanEngraving({ stage }: { stage: "single" | "builder" | "all" }) {
  const artwork = {
    single: "/artwork/pricing-one-bank-engraving.svg",
    builder: "/artwork/pricing-builder-corridor.svg",
    all: "/artwork/pricing-all-access-city.svg",
  }[stage];
  return <Image className={`pricing-plan-engraving pricing-plan-engraving-${stage}`} src={artwork} width={340} height={230} unoptimized alt="" aria-hidden="true" loading="eager" decoding="async" />;
}

function getBuilderMonthlyEquivalentCents(interval: BillingInterval, quantity: number): number | null {
  if (quantity < 2) return null;
  if (quantity >= PRICING_MODEL.allAccess.minBanks) return interval === "annual" ? PRICING_MODEL.allAccess.annualCents / 12 : PRICING_MODEL.allAccess.monthlyCents;
  return getGraduatedBundlePrice(interval, quantity) / (interval === "annual" ? 12 : 1);
}

function getBuilderAnnualTotalCents(quantity: number): number | null {
  if (quantity < 2) return null;
  return quantity >= PRICING_MODEL.allAccess.minBanks ? PRICING_MODEL.allAccess.annualCents : getGraduatedBundlePrice("annual", quantity);
}

function getBuilderAnnualSaving(quantity: number): string {
  const effectiveQuantity = Math.max(PRICING_MODEL.builder.minBanks, quantity);
  return `${annualSavingPercent(priceForBankCount("monthly", effectiveQuantity), priceForBankCount("annual", effectiveQuantity))}%`;
}

function formatCents(cents: number | null): string {
  return cents === null ? formatPrice(0) : formatPrice(cents);
}

function BankTable({ banks }: { banks: readonly Bank[] }) {
  return <div className="pricing-bank-table-wrap"><table className="pricing-bank-table" aria-label="Question bank coverage"><thead><tr><th scope="col">Question bank</th><th scope="col">Questions</th><th scope="col">Papers</th><th scope="col">Coverage</th><th scope="col"><span className="sr-only">Preview</span></th></tr></thead><tbody>{banks.map((bank) => { const tone = courseToneForBank(bank); const free = hasFreeTier(bank.slug); return <tr className={`course-tone-${tone}`} data-pricing-bank={bank.slug} data-has-free-tier={free ? "true" : undefined} key={bank.slug}><th scope="row"><div className="pricing-bank-name"><CourseIcon tone={tone} /><div><span>{bank.qualification}</span><strong>{bank.shortName}</strong></div></div></th><td data-label="Questions">{bank.questionCount.toLocaleString("en-US")}</td><td data-label="Papers">{bank.paperCount}</td><td data-label="Coverage">{bank.years}</td><td className="pricing-bank-preview">{free ? <Link href={bankEntryHref(bank.slug)} aria-label={`Preview ${bank.shortName}`}>Preview</Link> : <span className="pricing-bank-no-preview" aria-hidden="true">-</span>}</td></tr>; })}</tbody></table></div>;
}

export function PricingContent({ authenticated, hasPaidAccess, currentPlanNames = [], currentPlanProductIds = [], complimentaryAccess = false, manualAccess = false, previewOnly = false, previewStacked = false, addOnIntent = false, ownedBankIds = [], initialInterval = "monthly", initialLifetimeSelected = false, initialProductId, initialBankIds, availableBanks = getCatalogRuntimeBanks(), source, checkoutStatus, updated, staticFallback = false, parentPay = false }: { authenticated: boolean; hasPaidAccess: boolean; currentPlanNames?: string[]; currentPlanProductIds?: readonly ProductId[]; complimentaryAccess?: boolean; manualAccess?: boolean; previewOnly?: boolean; previewStacked?: boolean; addOnIntent?: boolean; ownedBankIds?: readonly BankSlug[]; initialInterval?: BillingInterval; initialLifetimeSelected?: boolean; initialProductId?: ProductId; initialBankIds?: readonly BankSlug[]; availableBanks?: readonly Bank[]; source?: UpgradePlacement; checkoutStatus?: "cancelled"; updated?: { date: string; label: string }; /** The CDN's signed-out HTML, replaced in the browser before it is interactive. */ staticFallback?: boolean; /** Show "Ask a parent to pay" under each card (first purchases only). */ parentPay?: boolean }) {
  const [interval, setInterval] = useState<BillingInterval>(initialInterval);
  const [lifetimeSelected, setLifetimeSelected] = useState(initialLifetimeSelected ?? false);
  const annualSaleLive = useAnnualSaleLive();
  const annualSaleShown = annualSaleLive && interval === "annual" && !lifetimeSelected;
  // Client navigation (e.g. the "add another subject" chips) changes these props without
  // remounting. When the URL intent changes, re-adopt its billing choice; manual edits
  // stand across unrelated rerenders.
  const urlIntent = [initialInterval, initialLifetimeSelected ? "lifetime" : "", initialProductId ?? "", (initialBankIds ?? []).join(",")].join("|");
  const [appliedUrlIntent, setAppliedUrlIntent] = useState(urlIntent);
  // One Bank's "add a second bank" hand-off; any new URL selection replaces it.
  const [builderSeed, setBuilderSeed] = useState<{ bankIds: BankSlug[]; version: number } | null>(null);
  if (appliedUrlIntent !== urlIntent) {
    setAppliedUrlIntent(urlIntent);
    setInterval(initialInterval);
    setLifetimeSelected(initialLifetimeSelected ?? false);
    setBuilderSeed(null);
  }
  const pricingPageRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const page = pricingPageRef.current;
    const scene = page?.querySelector<HTMLElement>(".lifetime-scenic");
    if (!page || !scene || !lifetimeSelected) {
      page?.style.removeProperty("--lifetime-scene-height");
      return;
    }
    const measure = () => {
      const pageTop = page.getBoundingClientRect().top;
      const sceneBottom = scene.getBoundingClientRect().bottom;
      page.style.setProperty("--lifetime-scene-height", `${Math.max(0, sceneBottom - pageTop)}px`);
    };
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(page);
    observer?.observe(scene);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      page.style.removeProperty("--lifetime-scene-height");
    };
  }, [lifetimeSelected]);
  useEffect(() => {
    const artwork = new window.Image();
    artwork.src = "/artwork/lifetime-philosopher-cathedral.webp";
  }, []);
  const initialBankId = initialProductId ? bankSlugForProduct(initialProductId) : undefined;
  const initialCustomBankIds = initialBankIds ?? (initialBankId ? [initialBankId] : undefined);
  const funnelReportedRef = useRef(false);
  useEffect(() => {
    // The CDN fallback is never the page a visitor uses; the browser's own render reports the view.
    if (funnelReportedRef.current || staticFallback) return;
    funnelReportedRef.current = true;
    trackProductEvent("pricing_view", {
      ...(initialProductId ? { product: initialProductId } : {}),
      ...(source ? { from: source } : {}),
      interval: initialInterval,
      signedIn: authenticated,
      hasPaidAccess,
      bankCount: hasPaidAccess ? 0 : initialCustomBankIds?.length ?? 0,
      // Read directly: on this first effect the hook still holds its server value.
      annualSale: annualSaleLiveInBrowser(),
    });
    if (checkoutStatus === "cancelled") { trackProductEvent("checkout_cancelled", {}); clearCheckoutParam(); }
    // Report the page as it was first opened; later selections are separate events.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Subscribers keep the banks they asked for, minus banks they already own, but only when an
  // add-on can actually be sold to them and the request fits the 2–5 bank builder.
  const sellsAddOns = hasPaidAccess && addOnIntent && !manualAccess && !complimentaryAccess
    && !currentPlanProductIds.some((id) => id === "bundle_all" || id === "lifetime_all_access");
  const requestedAddOns = (initialCustomBankIds ?? []).filter((id) => !ownedBankIds.includes(id) && availableBanks.some((bank) => bank.slug === id));
  const preselectedBankIds = hasPaidAccess
    ? sellsAddOns && requestedAddOns.length <= PRICING_MODEL.builder.maxBanks ? requestedAddOns : []
    : initialCustomBankIds;
  const [builderBankIds, setBuilderBankIds] = useState<BankSlug[]>(() => [...(preselectedBankIds ?? [])]);
  // The phone checkout bar follows whichever card the visitor picked in last.
  const [lastPickedCard, setLastPickedCard] = useState<"single" | "builder" | null>(null);
  const [singleBankIds, setSingleBankIds] = useState<BankSlug[]>([]);
  const handleBuilderSelectionChange = useCallback((selectedBankIds: readonly BankSlug[]) => {
    setBuilderBankIds([...selectedBankIds]);
    if (selectedBankIds.length) setLastPickedCard("builder");
  }, []);
  const handleSingleSelectionChange = useCallback((selectedBankIds: readonly BankSlug[]) => {
    setSingleBankIds([...selectedBankIds]);
    if (selectedBankIds.length) setLastPickedCard("single");
  }, []);
  // One Bank's "add a second bank" nudge: the builder takes that bank (keeping any it already has) and opens its list.
  const moveToBuilder = useCallback((bankId: BankSlug) => {
    setBuilderSeed((current) => ({ bankIds: builderBankIds.includes(bankId) ? [...builderBankIds] : [...builderBankIds, bankId], version: (current?.version ?? 0) + 1 }));
  }, [builderBankIds]);
  const chooseInterval = (nextInterval: BillingInterval | "lifetime") => {
    setLifetimeSelected(nextInterval === "lifetime");
    if (nextInterval !== "lifetime") setInterval(nextInterval);
    trackProductEvent("billing_interval_change", { interval: nextInterval });
  };
  // Visitors who came from a bank's upgrade prompt see that bank first.
  const focusBank = !hasPaidAccess && initialProductId?.startsWith("bank_") ? availableBanks.find((bank) => bank.slug === bankSlugForProduct(initialProductId)) : undefined;
  const totalQuestions = availableBanks.reduce((total, bank) => total + bank.questionCount, 0);
  const totalPapers = availableBanks.reduce((total, bank) => total + bank.paperCount, 0);
  const addOnBanks = availableBanks.filter((bank) => !ownedBankIds.includes(bank.slug) && Boolean(getCatalogBank(bank.slug)?.productId));
  const individualBankSubscriptions = currentPlanProductIds.filter((id) => id.startsWith("bank_")).length;
  const ownsAllAccess = currentPlanProductIds.includes("bundle_all") || currentPlanProductIds.includes("lifetime_all_access");
  const ownsLifetimeAccess = currentPlanProductIds.includes("lifetime_all_access");
  const currentPlanMode = ownsAllAccess ? "all"
    : currentPlanProductIds.some((id) => id === "bundle_custom" || (id.startsWith("bundle_") && id !== "bundle_all")) ? "builder"
      : currentPlanProductIds.some((id) => id.startsWith("bank_")) ? "single" : null;

  const renderPlan = (plan: (typeof PLANS)[number]) => {
    const PlanIcon = plan.icon;
    const isBuilder = plan.mode === "builder";
    const builderQuantity = builderBankIds.length;
    const builderHeadlineCents = isBuilder ? getBuilderMonthlyEquivalentCents(interval, builderQuantity) : null;
    const headlinePrice = isBuilder
      ? builderHeadlineCents === null
        ? interval === "annual" ? plan.annualMonthly : plan.monthly
        : formatCents(builderHeadlineCents)
      : interval === "annual" ? plan.annualMonthly : plan.monthly;
    const builderAnnualTotalCents = isBuilder ? getBuilderAnnualTotalCents(builderQuantity) : null;
    const newSubscriptionNote = isBuilder && hasPaidAccess && builderQuantity >= 2 && builderQuantity <= 5
      ? interval === "annual" ? `New plan: billed ${formatCents(builderAnnualTotalCents)} once a year.` : `New plan: billed ${headlinePrice} monthly.`
      : null;
    const checkoutCta = isBuilder
      ? `Continue with ${builderQuantity} ${builderQuantity === 1 ? "bank" : "banks"}`
      : plan.cta;
    const billingNote = isBuilder && builderQuantity < 2
      ? interval === "annual" ? "Billed once a year" : "Billed monthly"
      : interval === "annual"
        ? isBuilder
          ? `Billed ${formatCents(builderAnnualTotalCents)} once a year. Save ${getBuilderAnnualSaving(builderQuantity)}`
          : `Billed ${plan.annual} once a year. Save ${plan.annualSaving}`
        : "Billed monthly";

    const saleShown = annualSaleShown && !hasPaidAccess;
    // Before 2 banks are picked, the builder shows its starting (2-bank) price like the other cards.
    const builderSaleFrom = isBuilder && builderAnnualTotalCents === null;
    const saleAnnualCents = saleShown ? isBuilder ? builderAnnualTotalCents ?? PRICING_MODEL.builder.baseAnnualCents : plan.mode === "all" ? PRICING_MODEL.allAccess.annualCents : PRICING_MODEL.oneBank.annualCents : null;
    const builderSalePercentRange = `${ANNUAL_SALE.tiers.builderSmall.percentOff}–${ANNUAL_SALE.tiers.builderLarge.percentOff}`;
    const salePercent = ANNUAL_SALE.tiers[isBuilder ? annualSaleTierForBankCount(Math.max(2, builderQuantity)) : plan.mode === "all" ? "all" : "single"].percentOff;

    const current = hasPaidAccess && currentPlanMode === plan.mode;
    const currentAllAccess = ownsAllAccess || !addOnBanks.length;
    const canAdd = hasPaidAccess && !currentAllAccess && !manualAccess;
    const cardBanks = canAdd ? addOnBanks : availableBanks;
    return (
      <article id={hasPaidAccess ? undefined : plan.mode === "all" ? "plan-all" : plan.mode === "builder" ? "plan-builder" : undefined} className={`pricing-option${plan.popular ? " pricing-option-popular" : ""}${current ? " pricing-option-current" : ""}`} data-plan-mode={plan.mode} data-plan-tone={plan.tone} data-current-plan={current ? "true" : undefined} data-mobile-order={plan.popular ? "first" : undefined} key={plan.name}>
        <div className="pricing-option-heading">
          <div className="plan-title-block">
            <span className="plan-icon" aria-hidden="true"><PlanIcon weight="duotone" /></span>
            <div>{isBuilder ? <p className="plan-label">{plan.label}</p> : null}<h2>{plan.name}</h2></div>
          </div>
          {current ? <span className="pricing-badge pricing-badge-current">{plan.mode === "single" && individualBankSubscriptions > 1 ? "Your subscriptions" : "Your access"}</span> : plan.popular ? <span className="pricing-badge">Most popular</span> : null}
        </div>
        {saleAnnualCents !== null
          ? <AnnualSaleHeadline annualCents={saleAnnualCents} percentOff={salePercent} live={isBuilder} tagPercent={builderSaleFrom ? builderSalePercentRange : undefined} />
          : <div className="plan-price"><strong aria-live={isBuilder ? "polite" : undefined}><PriceFigure value={headlinePrice} /></strong><span>/ month</span></div>}
        {!hasPaidAccess && interval === "annual" ? saleShown
          ? <AnnualSalePrice annualCents={saleAnnualCents} percentOff={salePercent} from={builderSaleFrom} />
          : <p className="plan-billing-note">{billingNote}</p> : null}
        {!hasPaidAccess && interval === "monthly" && !lifetimeSelected ? (() => {
          // What this buyer would pay per month on annual: their own bank count once it's buyable.
          const annual = cardAnnualPerMonth(plan.mode, annualSaleLive, isBuilder ? builderQuantity : undefined);
          return <button type="button" className="plan-annual-switch" onClick={() => { trackProductEvent("annual_switch_line_click", { plan: plan.mode, perMonthCents: annual.cents, annualSale: annualSaleLive }); chooseInterval("annual"); }}>
            Or {annual.from ? "from " : ""}<strong>{formatSaleCents(annual.cents)}/mo</strong> with annual{annualSaleLive ? <span className="plan-annual-switch-sale"> · {ANNUAL_SALE.name}</span> : null}
          </button>;
        })() : null}
        {hasPaidAccess && !canAdd && plan.mode === "all" ? null : plan.mode === "all" ? (
          <PlanCheckout
            options={[{ productId: "bundle_all", label: "All Access" }]}
            interval={interval}
            authenticated={authenticated}
            hasPaidAccess={hasPaidAccess}
            allowPaidPurchase={canAdd}
            previewOnly={previewOnly}
            ctaLabel={hasPaidAccess ? "Add All Access subscription" : checkoutCta}
          />
        ) : (
          <CustomBundleCheckout
            // The checkout owns its selection state; remount it when the URL-derived selection changes.
            key={`${(preselectedBankIds ?? []).join(",")}${isBuilder && builderSeed ? `|seed-${builderSeed.version}` : ""}`}
            mode={plan.mode}
            interval={interval}
            authenticated={authenticated}
            hasPaidAccess={hasPaidAccess}
            allowPaidPurchase={canAdd}
            previewOnly={previewOnly}
            initialBankIds={isBuilder && builderSeed ? builderSeed.bankIds : preselectedBankIds}
            autoOpenPicker={isBuilder && Boolean(builderSeed)}
            onMoveToBuilder={!isBuilder && !hasPaidAccess ? moveToBuilder : undefined}
            availableBanks={cardBanks}
            onSelectionChange={isBuilder ? handleBuilderSelectionChange : handleSingleSelectionChange}
            // Someone building a 2+ bank plan is not nudged from One Bank as well.
            upgradeNudge={isBuilder || builderBankIds.length < 2}
            ctaLabel={hasPaidAccess && isBuilder ? `Add ${builderQuantity} banks` : checkoutCta}
          />
        )}
        {parentPay && authenticated && !hasPaidAccess && !previewOnly ? <ParentPayLink
          selection={plan.mode === "all"
            ? { productId: "bundle_all", interval }
            : isBuilder
              ? builderQuantity >= 2 ? { productId: "bundle_custom", interval, selectedBankIds: builderBankIds } : null
              : singleBankIds.length === 1 && BANK_PRODUCTS[singleBankIds[0]] ? { productId: BANK_PRODUCTS[singleBankIds[0]]!, interval } : null}
          planLabel={`${plan.mode === "all" ? "All Access" : isBuilder ? `${builderQuantity} banks` : availableBanks.find((bank) => bank.slug === singleBankIds[0])?.shortName ?? plan.name} · ${headlinePrice} a month${interval === "annual" ? ", billed yearly" : ""}`}
        /> : null}
        <PlanEngraving stage={plan.mode} />
      </article>
    );
  };

  const billingToggle = <div className="billing-toggle" role="group" aria-label="Billing period">
    <button type="button" aria-pressed={!lifetimeSelected && interval === "monthly"} onClick={() => chooseInterval("monthly")}>Monthly</button>
    <button className="billing-toggle-annual" type="button" aria-pressed={!lifetimeSelected && interval === "annual"} onClick={() => chooseInterval("annual")}>Annual <span className="billing-savings">{annualSaleLive ? `Up to ${ANNUAL_SALE_MAX_PERCENT}% off` : `Save up to ${maximumAnnualSavingPercent()}%`}</span></button>
    <button className="billing-toggle-lifetime" type="button" aria-pressed={lifetimeSelected} onClick={() => chooseInterval("lifetime")}>Lifetime</button>
  </div>;

  const lifetimeOffer = <section className="lifetime-scenic" data-lifetime="true" aria-label="Lifetime access offer">
    <div className="lifetime-scenic-content">
      <h2>Lifetime full access</h2>
      <div className="lifetime-price"><strong>$299</strong><span> once</span></div>
      <p className="lifetime-scope">All current + future question banks</p>
      <LifetimeCheckout authenticated={authenticated} previewOnly={previewOnly} accessCovered={complimentaryAccess || ownsLifetimeAccess} complimentary={complimentaryAccess && !ownsLifetimeAccess} />
      <ul className="lifetime-benefits" aria-label="Lifetime plan features">
        <li><BookOpen aria-hidden="true" />All subjects</li><li><CrownSimple aria-hidden="true" />Lifetime updates</li><li><SlidersHorizontal aria-hidden="true" />One payment</li><li><ShieldCheck aria-hidden="true" />Secure checkout</li>
      </ul>
    </div>
  </section>;
  const previewSubscription = previewOnly && hasPaidAccess && !complimentaryAccess ? (() => {
    const selectedBanks = availableBanks.filter((bank) => ownedBankIds.includes(bank.slug)).map(({ slug, shortName }) => ({ slug, name: shortName }));
    const bankSelection = ownsAllAccess ? { kind: "all" as const } : { kind: "selected" as const, banks: selectedBanks };
    const currentInterval = initialInterval === "annual" ? "year" : "month";
    const quantity = ownsAllAccess ? availableBanks.length : Math.max(1, selectedBanks.length);
    const monthly = ownsAllAccess ? PRICING_MODEL.allAccess.monthlyCents : priceForBankCount("monthly", quantity);
    const annual = ownsAllAccess ? PRICING_MODEL.allAccess.annualCents : priceForBankCount("annual", quantity);
    return { status: "active", cancelAtPeriodEnd: false, bankSelection, item: { id: "preview-price", quantity: 1, recurringSubtotalCents: initialInterval === "annual" ? annual : monthly, currentPeriodEnd: "2027-06-30T00:00:00.000Z", price: { currency: "usd", interval: currentInterval, intervalCount: 1 } } };
  })() : null;

  return (
    <div className="public-surface">
      <section ref={pricingPageRef} className={`simple-page pricing-page shell${lifetimeSelected ? " pricing-page-lifetime" : ""}`} data-pricing-fallback={staticFallback ? "true" : undefined}>
        <header className="pricing-recurring-intro" aria-label="Pricing plans">
          <h1>Invest in your future.</h1>
          <p>Start free. A plan unlocks the latest papers and every mark scheme.</p>
        </header>
        <div className="pricing-toggle-sticky">
          {billingToggle}
        </div>
        {lifetimeSelected ? <div className="pricing-toggle-anchor pricing-toggle-anchor-lifetime" data-selected-mode="lifetime">{lifetimeOffer}</div> : null}

        {authenticated && !hasPaidAccess ? <section className="pricing-current-plan" aria-labelledby="current-plan-heading"><div><span className="eyebrow">Account</span><h2 id="current-plan-heading">Your current access</h2></div><div className="pricing-current-plan-details"><strong>Free</strong><span>Choose a plan below to unlock every available question.</span></div></section> : null}
        {hasPaidAccess && !complimentaryAccess && (ownsLifetimeAccess || lifetimeSelected) ? <section className="pricing-current-plan" aria-labelledby="current-plan-heading">
          <div><span className="eyebrow">Account</span><h2 id="current-plan-heading">Your current access</h2></div>
          <div className="pricing-current-plan-details"><strong>{ownsLifetimeAccess ? "Lifetime access" : currentPlanNames.join(", ") || "Paid access"}</strong><span>{ownsLifetimeAccess ? "Lifetime access is active. Any separately billed subscription remains listed under Billing." : previewOnly ? "Example only — price and renewal date are illustrative; no billing account is connected." : "Your account entitlement is verified above. Charges and change options appear below only after billing state is verified; public standard prices may differ from your stored rate."}</span></div>
          {previewOnly ? <span className="pricing-current-plan-note">Manage billing is disabled in this local example.</span> : <Link className="button secondary" href="/account/billing">Manage billing</Link>}
        </section> : null}
        {hasPaidAccess && !complimentaryAccess && !manualAccess && !ownsLifetimeAccess && !lifetimeSelected ? <section id="change-plan" className="pricing-account-plan-editor" aria-label="Change your current subscription">
          {previewStacked && previewSubscription ? <><div className="pricing-preview-notice" role="status">Example only — these separate subscription prices and dates are illustrative. No billing account or change handlers are connected.</div><p className="account-billing-warning">These are separate subscriptions with separate charges and renewal dates. They are not a combined plan.</p>{previewSubscription.bankSelection.kind === "selected" ? previewSubscription.bankSelection.banks.map((bank, index) => <CurrentSubscriptionSummary key={bank.slug} subscription={{ status: "active", cancelAtPeriodEnd: false, bankSelection: { kind: "selected", banks: [bank] } }} item={{ ...previewSubscription.item, id: `preview-price-${index}`, recurringSubtotalCents: priceForBankCount("monthly", 1), currentPeriodEnd: index ? "2027-07-31T00:00:00.000Z" : "2027-06-30T00:00:00.000Z" }} />) : null}</> : previewSubscription ? <><div className="pricing-preview-notice" role="status">Example only — price and renewal date are illustrative. No billing account or change handlers are connected.</div><CurrentSubscriptionSummary subscription={previewSubscription} item={previewSubscription.item} billingManagement="preview" /><AccountSubscriptionEditor subscription={{ id: "preview-subscription", cancelAtPeriodEnd: false, bankSelection: previewSubscription.bankSelection, item: previewSubscription.item }} bankOptions={availableBanks.map(({ slug, shortName }) => ({ slug, name: shortName }))} onUpdated={() => undefined} demo billingInterval={interval} onBillingIntervalChange={setInterval} /></> : <AccountBillingDetails mode="subscription" showBillingManagement billingInterval={interval} onBillingIntervalChange={setInterval} />}
        </section> : null}
        {hasPaidAccess && !complimentaryAccess && addOnIntent && addOnBanks.length > 0 && !lifetimeSelected ? <details className="pricing-additional-offers" open>
          <summary>Requested additional subscription</summary>
          <p>This is separate from your current plan and creates a separate charge and renewal. It does not replace your subscription or apply credit. For an ordinary plan change, use the reviewed editor above.</p>
          <div className="pricing-decision-grid" aria-label="Requested additional subscription" data-paid="true">{PLANS.map(renderPlan)}</div>
        </details> : null}
        {focusBank && initialProductId && !lifetimeSelected ? <PricingBankFocus
          bank={focusBank}
          productId={initialProductId}
          interval={interval}
          authenticated={authenticated}
          previewOnly={previewOnly}
          otherBanks={secondSubjectOptions(focusBank, availableBanks)}
          source={source}
          allBankCount={availableBanks.length}
        /> : null}
        {focusBank && !lifetimeSelected ? <h2 className="pricing-compare-heading">Or compare every plan</h2> : null}
        {(!hasPaidAccess || (hasPaidAccess && (complimentaryAccess || manualAccess || ownsLifetimeAccess))) && !lifetimeSelected ? <div className="pricing-decision-grid" aria-label="PastPaperPrep plans">{PLANS.map(renderPlan)}</div> : null}
        {!hasPaidAccess && !lifetimeSelected ? <p className="pricing-assurance">Prices in US dollars · Secure checkout · Cancel any time</p> : null}
        {!hasPaidAccess && !lifetimeSelected ? <TestimonialGrid testimonials={PRICING_TESTIMONIALS} label="What students, parents, and tutors say" /> : null}
        {manualAccess && !complimentaryAccess ? <section className="pricing-current-plan" aria-labelledby="current-plan-heading"><div><span className="eyebrow">Account</span><h2 id="current-plan-heading">Your current access</h2></div><div className="pricing-current-plan-details"><strong>Manual access</strong><span>Included banks are covered by an access grant, not a billed plan. Billing details for any separate subscription remain in your account.</span></div><Link className="button secondary" href="/account/subscription">View your access</Link></section> : null}
        {complimentaryAccess ? <section className="pricing-current-plan" aria-labelledby="current-plan-heading"><div><span className="eyebrow">Account</span><h2 id="current-plan-heading">Your current access</h2></div><div className="pricing-current-plan-details"><strong>Complimentary access</strong><span>This is a grant, not a billed subscription. No renewal or plan-change controls are available.</span></div><Link className="button secondary" href="/account/subscription">View your access</Link></section> : null}

        {previewOnly ? <p className="pricing-preview-notice" role="status">Local preview: no account or checkout is connected. Choose a view using the links above the pricing page.</p> : null}

        <div className="pricing-product-proof" aria-label="Current PastPaperPrep coverage">
          <span><strong>{totalQuestions.toLocaleString("en-US")}</strong> questions</span>
          <span><strong>{totalPapers.toLocaleString("en-US")}</strong> papers</span>
          <span><strong>{availableBanks.length}</strong> available banks</span>
          {updated ? <span>as of <time dateTime={updated.date}>{updated.label}</time></span> : null}
        </div>

        {!hasPaidAccess ? <div className="pricing-free-strip">
          <div><strong>Not ready to pay?</strong><span>Practise the free exam years in {freeTierScope(availableBanks)}.</span></div>
          <Link className="button secondary" href={bankEntryHref("igcse")}>Browse free questions</Link>
        </div> : null}

        {!hasPaidAccess ? <section className="pricing-referral-note" aria-labelledby="pricing-referral-heading">
          <div>
            <p className="eyebrow">Share &amp; save</p>
            <h2 id="pricing-referral-heading">Refer friends. Get plan credit.</h2>
            <p>Eligible referrals can earn a month of credit toward a paid plan after review.</p>
          </div>
          <Link prefetch={false} className="button secondary" href={authenticated ? "/account/referrals" : "/login?next=/account/referrals"}>See referral rewards <span aria-hidden="true">↗</span></Link>
        </section> : null}

        {!hasPaidAccess ? <section className="pricing-faq" aria-labelledby="pricing-faq-heading">
          <h2 id="pricing-faq-heading">Common questions</h2>
          <dl>
            <div><dt>{"What's free?"}</dt><dd>Free exam years in {freeTierScope(availableBanks)}, with answers. No card needed.</dd></div>
            <div><dt>Can I cancel?</dt><dd>Yes, any time from your account. Access continues through the paid billing period.</dd></div>
            <div><dt>Monthly or annual?</dt><dd>Annual saves up to {maximumAnnualSavingPercent()}%. You can switch later.</dd></div>
            <div><dt>Do I get the newest papers?</dt><dd>{"Yes. Every plan includes the latest sessions as they're added."}</dd></div>
          </dl>
        </section> : null}

        <section className="pricing-bank-catalog" aria-labelledby="pricing-bank-catalog-heading">
          <div className="pricing-bank-catalog-heading">
            <div>
              <p className="eyebrow">What you get</p>
              <h2 id="pricing-bank-catalog-heading">Compare every question bank</h2>
            </div>
            <p>{hasPaidAccess ? "See what is available across the catalogue." : "See the real coverage behind each choice before you pay."}</p>
          </div>
          {/* Tagged with their board so the remembered board (home, notes, bank visits) opens first. */}
          <QualificationTabs className="pricing-qualification-tabs" items={[
            { id: "pricing-cambridge", label: "Cambridge IGCSE", qualification: "igcse" as const, panel: <BankTable banks={availableBanks.filter((bank) => bank.qualification === "Cambridge IGCSE")} /> },
            { id: "pricing-ib", label: "IB Diploma", qualification: "ib" as const, panel: <BankTable banks={availableBanks.filter((bank) => bank.qualification === "International Baccalaureate")} /> },
            { id: "pricing-a-level", label: "Cambridge A Level", qualification: "a-level" as const, panel: <BankTable banks={availableBanks.filter((bank) => bank.qualification === "Cambridge A Level")} /> },
            { id: "pricing-cbse", label: "CBSE", qualification: "cbse" as const, panel: <BankTable banks={availableBanks.filter((bank) => bank.qualification === "CBSE")} /> },
          ].filter((item) => item.panel.props.banks.length > 0)} />
        </section>

        {!hasPaidAccess ? <p className="checkout-note">Secure checkout. Cancel any time. Existing subscribers remain grandfathered at their current price and access. <Link href="/refund-policy">Read the refund policy.</Link></p> : null}
        {!hasPaidAccess && !lifetimeSelected && !previewOnly && !staticFallback ? <MobilePlanBar
          plan={lastPickedCard === "builder" && builderBankIds.length >= 2
            ? { mode: "builder", bankCount: builderBankIds.length }
            : lastPickedCard === "single" && singleBankIds.length === 1
              ? { mode: "single", bankCount: 1, bankName: availableBanks.find((bank) => bank.slug === singleBankIds[0])?.shortName }
              : null}
          interval={interval}
          saleLive={annualSaleShown}
        /> : null}
      </section>
    </div>
  );
}
