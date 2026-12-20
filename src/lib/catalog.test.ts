import { describe, expect, it } from "vitest";
import { BANK_CATALOG, getCatalogBank, getCatalogBanksForDisplay, isCatalogBankBillable } from "@/lib/catalog";

describe("canonical bank catalog", () => {
  it("contains every known bank once with stable identity and routes", () => {
    // 43 with IB Psychology HL and SL and IB History HL and SL, after 39 with CBSE Class 12 Economics and Accountancy (wave 2).
    expect(BANK_CATALOG).toHaveLength(43);
    expect(new Set(BANK_CATALOG.map((bank) => bank.slug)).size).toBe(43);
    for (const bank of BANK_CATALOG) {
      expect(bank.subject).toBeTruthy();
      expect(bank.title).not.toMatch(/^Cambridge IGCSE |^International Baccalaureate /);
      expect(bank.route).toBe(`/banks/${bank.slug}`);
      // A held bank may keep placeholder counts of 0 until its runtime lands.
      if ("pendingStorage" in bank && bank.pendingStorage) continue;
      expect(bank.questionCount).toBeGreaterThan(0);
      expect(bank.paperCount).toBeGreaterThan(0);
    }
  });

  it("fails closed for preview banks and omits them from enabled display", () => {
    const preview = getCatalogBank("ib-economics-hl");
    expect(preview?.localPreview).toBe(true);
    expect(isCatalogBankBillable(preview!)).toBe(false);
    expect(getCatalogBanksForDisplay({})).not.toContain(preview);
  });
});
