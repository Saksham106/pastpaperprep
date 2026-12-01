import { describe, expect, it } from "vitest";
import { PRICING_JSON_LD } from "@/lib/pricing-structured-data";
import { PRICING_MODEL } from "@/lib/pricing-model";

describe("pricing structured data", () => {
  it("lists the free tier and every plan's monthly and annual price from the pricing model", () => {
    const prices = PRICING_JSON_LD.offers.map(({ price }) => price);
    expect(prices[0]).toBe("0");
    for (const cents of [
      PRICING_MODEL.oneBank.monthlyCents, PRICING_MODEL.oneBank.annualCents,
      PRICING_MODEL.builder.baseMonthlyCents, PRICING_MODEL.builder.baseAnnualCents,
      PRICING_MODEL.allAccess.monthlyCents, PRICING_MODEL.allAccess.annualCents,
    ]) expect(prices).toContain((cents / 100).toFixed(2));
    expect(PRICING_JSON_LD["@type"]).toBe("Service");
    expect(PRICING_JSON_LD.offers.every((offer) => offer.priceCurrency === "USD")).toBe(true);
  });
});
