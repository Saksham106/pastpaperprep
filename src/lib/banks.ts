import {
  BANK_CATALOG,
  catalogBankToRuntimeBank,
  getCatalogBanksForDisplay,
  getCatalogBank,
  getCatalogBillingBanks,
  isCatalogBankEnabled,
  isCatalogBankBillable,
  isCatalogLocalPreviewEnabled,
  type BankSlug,
  type CatalogBank,
} from "@/lib/catalog";

export type EconomicsBankSlug = "ib-economics-hl" | "ib-economics-sl";
// "IGCSE release" is the historical name of the shared gated, private-storage release machinery
// (sealed runtimes, R2 assets, one release gate). It also covers the IB Computer Science, IB Business Management, IB Psychology, IB History and IB ESS banks.
export type IGCSEReleaseBankSlug = "igcse-biology-0610" | "igcse-economics-0455" | "igcse-chemistry-0620" | "igcse-physics-0625" | "igcse-coordinated-sciences-0654" | "igcse-computer-science-0478" | "ib-computer-science-hl" | "ib-computer-science-sl" | "ib-business-management-hl" | "ib-business-management-sl" | "ib-psychology-hl" | "ib-psychology-sl" | "ib-history-hl" | "ib-history-sl" | "ib-ess-hl" | "ib-ess-sl" | "a-level-maths-9709" | "a-level-physics-9702" | "a-level-chemistry-9701" | "a-level-biology-9700" | "a-level-economics-9708" | "a-level-computer-science-9618" | "a-level-further-maths-9231" | "cbse-12-chemistry" | "cbse-10-science" | "cbse-12-physics" | "cbse-12-biology" | "cbse-10-maths" | "cbse-12-maths" | "cbse-12-economics" | "cbse-12-accountancy";
/**
 * CBSE banks are held (pendingStorage) until their content lands. Each joins the private release lane (IGCSE_RELEASE_SLUGS,
 * with runtime pins in igcse-runtime.ts) in the commit that adds its runtime (Class 12 Chemistry first); none uses public storage.
 */
export type CbseBankSlug = Extract<BankSlug, `cbse-${string}`>;
export type { BankSlug };
export type ProductionBankSlug = Exclude<BankSlug, EconomicsBankSlug | IGCSEReleaseBankSlug | CbseBankSlug>;
export type LegacyProductionBankSlug = ProductionBankSlug;
export const ECONOMICS_PRODUCT_IDS = ["bank_ib_economics_hl", "bank_ib_economics_sl", "bundle_ib_economics"] as const;

export type Bank = {
  slug: BankSlug;
  shortName: string;
  title: string;
  description: string;
  qualification: string;
  subject: string;
  questionCount: number;
  paperCount: number;
  years: string;
  accent: "cobalt" | "coral" | "lime";
  sourceBaseUrl: string;
  localPreview?: boolean;
  productionEnabled?: boolean;
  releaseStatus?: string;
  rightsStatus?: string;
  entitlementProductId?: string | null;
};

const runtimeBanks = (entries: readonly CatalogBank[]) => entries.map(catalogBankToRuntimeBank);

/** Compatibility facade. Runtime identity and availability live in catalog.ts. */
export const BANKS: readonly Bank[] = runtimeBanks(BANK_CATALOG.filter((entry) => entry.release === "published"));
export const LOCAL_PREVIEW_BANKS: readonly Bank[] = runtimeBanks(BANK_CATALOG.filter((entry) => entry.delivery === "local-preview"));
export const ECONOMICS_BANK_CATALOG: readonly Bank[] = runtimeBanks(BANK_CATALOG.filter((entry) => entry.slug === "ib-economics-hl" || entry.slug === "ib-economics-sl"));
export const IGCSE_RELEASE_BANK_CATALOG: readonly Bank[] = runtimeBanks(BANK_CATALOG.filter((entry) =>
  entry.qualification === "Cambridge IGCSE" && entry.release === "gated",
));

const IGCSE_RELEASE_SLUGS = new Set<BankSlug>([
  "igcse-biology-0610",
  "igcse-economics-0455",
  "igcse-chemistry-0620",
  "igcse-physics-0625",
  "igcse-coordinated-sciences-0654",
  "igcse-computer-science-0478",
  // Not Cambridge IGCSE: the IB Computer Science banks ride the same gated release machinery.
  "ib-computer-science-hl",
  "ib-computer-science-sl",
  // Not Cambridge IGCSE either: IB Business Management rides the same gated release machinery.
  "ib-business-management-hl",
  "ib-business-management-sl",
  "ib-psychology-hl",
  "ib-psychology-sl",
  "ib-history-hl",
  "ib-history-sl",
  "ib-ess-hl",
  "ib-ess-sl",
  // Not IGCSE either: Cambridge A Level Maths 9709 uses the same gated private-storage lane.
  "a-level-maths-9709",
  "a-level-physics-9702",
  "a-level-chemistry-9701",
  "a-level-biology-9700",
  "a-level-economics-9708",
  "a-level-computer-science-9618",
  "a-level-further-maths-9231",
  // CBSE: the same private-storage lane, each bank joining with its runtime pins. Held (pendingStorage) until switched on.
  "cbse-12-chemistry",
  "cbse-10-science",
  "cbse-12-physics",
  "cbse-12-biology",
  "cbse-10-maths",
  "cbse-12-maths",
  "cbse-12-economics",
  "cbse-12-accountancy",
]);

export function isCbseBank(slug: string): slug is CbseBankSlug {
  return slug.startsWith("cbse-");
}
export function isIGCSEReleaseBank(slug: string): slug is IGCSEReleaseBankSlug {
  return IGCSE_RELEASE_SLUGS.has(slug as BankSlug);
}
export function isIGCSEReleaseEnabled(environment: Record<string, string | undefined> = process.env) {
  return getCatalogBanksForDisplay(environment).some((entry) => isIGCSEReleaseBank(entry.slug));
}
export function isLocalEconomicsBank(slug: string): slug is EconomicsBankSlug {
  return slug === "ib-economics-hl" || slug === "ib-economics-sl";
}
export function isEconomicsProductionEnabled(environment: Record<string, string | undefined> = process.env) {
  const economics = getCatalogBank("ib-economics-hl");
  return Boolean(economics && isCatalogBankEnabled(economics, environment) && isCatalogBankBillable(economics, environment));
}
export function isLocalEconomicsPreviewEnabled(environment: Record<string, string | undefined> = process.env) {
  const economics = getCatalogBank("ib-economics-hl");
  return Boolean(economics && isCatalogLocalPreviewEnabled(economics, environment));
}
/**
 * One choke point for "this private bank's metadata index may be served". The index is
 * metadata-only (see createPublicBankIndex), so it is served to anonymous visitors too;
 * assets, answers, and PDFs remain entitlement-protected elsewhere.
 */
export function isPrivateBankIndexEnabled(bank: string, environment: Record<string, string | undefined> = process.env): bank is BankSlug {
  if (isLocalEconomicsBank(bank)) return isEconomicsProductionEnabled(environment);
  // A bank staged for pending storage is not served, even while the shared release gate is on for others.
  if (isIGCSEReleaseBank(bank)) return getCatalogBanksForDisplay(environment).some((entry) => entry.slug === bank);
  return false;
}
export function getEntitlementBanks(): readonly Bank[] { return runtimeBanks(BANK_CATALOG); }
export function getBillingBanks(environment: Record<string, string | undefined> = process.env): readonly Bank[] { return runtimeBanks(getCatalogBillingBanks(environment)); }
export function getAvailableBanks(environment: Record<string, string | undefined> = process.env): readonly Bank[] { return runtimeBanks(getCatalogBanksForDisplay(environment)); }
export function getBank(slug: string, environment: Record<string, string | undefined> = process.env): Bank | undefined {
  const entry = getCatalogBanksForDisplay(environment).find((candidate) => candidate.slug === slug);
  if (!entry) return undefined;
  const runtimeBank = catalogBankToRuntimeBank(entry);
  if (isLocalEconomicsBank(slug) && isCatalogBankBillable(entry, environment)) {
    runtimeBank.productionEnabled = true;
  }
  return runtimeBank;
}
