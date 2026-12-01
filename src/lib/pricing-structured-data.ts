import { PRICING_MODEL } from "@/lib/pricing-model";

const SITE_URL = "https://pastpaperprep.com";

/** Monthly and annual offers for one plan, read from the pricing model so the markup never drifts from checkout. */
function planOffers(name: string, monthlyCents: number, annualCents: number) {
  return (["P1M", "P1Y"] as const).map((billingDuration) => {
    const cents = billingDuration === "P1M" ? monthlyCents : annualCents;
    return {
      "@type": "Offer",
      name: `${name} (${billingDuration === "P1M" ? "monthly" : "annual"})`,
      price: (cents / 100).toFixed(2),
      priceCurrency: "USD",
      url: `${SITE_URL}/pricing`,
      priceSpecification: { "@type": "UnitPriceSpecification", price: (cents / 100).toFixed(2), priceCurrency: "USD", billingDuration },
    };
  });
}

// Service, not Product: these are subscriptions, and Product markup would invite merchant-listing checks that don't apply.
export const PRICING_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Service",
  name: "PastPaperPrep question banks",
  serviceType: "Past-paper question banks by topic",
  url: `${SITE_URL}/pricing`,
  provider: { "@id": `${SITE_URL}/#organization`, "@type": "Organization", name: "PastPaperPrep", url: SITE_URL },
  areaServed: "Worldwide",
  audience: { "@type": "EducationalAudience", educationalRole: "student" },
  offers: [
    { "@type": "Offer", name: "Free whole past papers and free question years", price: "0", priceCurrency: "USD", url: `${SITE_URL}/pricing` },
    ...planOffers(PRICING_MODEL.oneBank.label, PRICING_MODEL.oneBank.monthlyCents, PRICING_MODEL.oneBank.annualCents),
    ...planOffers(`${PRICING_MODEL.builder.label}, ${PRICING_MODEL.builder.minBanks} banks`, PRICING_MODEL.builder.baseMonthlyCents, PRICING_MODEL.builder.baseAnnualCents),
    ...planOffers(PRICING_MODEL.allAccess.label, PRICING_MODEL.allAccess.monthlyCents, PRICING_MODEL.allAccess.annualCents),
  ],
};
