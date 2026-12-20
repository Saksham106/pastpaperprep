import type { ProductId } from "@/lib/access";
import type { Bank, BankSlug } from "@/lib/banks";
import { isUpgradePlacement, type UpgradePlacement } from "@/lib/upgrade-copy";

/**
 * What a /pricing URL asks for. Parsed in the browser from an allowlist so the page itself can
 * be served from the CDN. These values only preselect UI: checkout re-validates every product,
 * interval and bank on the server.
 */
export type PricingIntent = {
  initialInterval: "monthly" | "annual";
  /** The "Exam pass" tab (`plan=pass`; old `plan=lifetime` links open it too). */
  initialPassSelected: boolean;
  /** Pass only: the exam session and All Access tier the link asked for. Checked again by the pass route. */
  initialPassSessionId?: string;
  initialPassTier?: "all";
  initialProductId?: ProductId;
  initialBankIds?: BankSlug[];
  addOnIntent: boolean;
  source?: UpgradePlacement;
  checkoutStatus?: "cancelled";
  /** Set by the sign-in link on a checkout button: once signed in, go straight on to Stripe. */
  autoContinue: boolean;
};

export const PURCHASABLE_PRODUCTS: readonly ProductId[] = [
  "bank_igcse", "bank_igcse_additional", "bank_ib_hl", "bank_ib_sl", "bank_ib_ai_hl", "bank_ib_ai_sl",
  "bank_ib_chemistry_hl", "bank_ib_chemistry_sl", "bank_ib_physics_hl", "bank_ib_physics_sl", "bank_ib_biology_hl", "bank_ib_biology_sl", "bank_igcse_biology_0610", "bank_igcse_economics_0455", "bank_igcse_chemistry_0620", "bank_igcse_physics_0625", "bank_igcse_coordinated_sciences_0654", "bank_igcse_computer_science_0478", "bank_ib_computer_science_hl", "bank_ib_computer_science_sl", "bank_ib_business_management_hl", "bank_ib_business_management_sl", "bank_ib_psychology_hl", "bank_ib_psychology_sl", "bank_ib_history_hl", "bank_ib_history_sl", "bank_ib_ess_hl", "bank_ib_ess_sl", "bank_a_level_maths_9709", "bank_a_level_physics_9702", "bank_a_level_chemistry_9701", "bank_a_level_biology_9700", "bank_a_level_economics_9708", "bank_a_level_computer_science_9618", "bank_a_level_further_maths_9231", "bank_cbse_10_maths", "bank_cbse_10_science", "bank_cbse_12_physics", "bank_cbse_12_chemistry", "bank_cbse_12_maths", "bank_cbse_12_biology", "bank_cbse_12_economics", "bank_cbse_12_accountancy", "bundle_igcse", "bundle_ib_aa", "bundle_ib_ai", "bundle_ib_chemistry", "bundle_ib_physics", "bundle_ib_biology", "bundle_all", "bundle_custom",
];

function purchaseBanks(value: string | null, availableBanks: readonly Pick<Bank, "slug">[]): BankSlug[] | undefined {
  if (!value) return undefined;
  const ids = value.split(",");
  const selected = ids.filter((id, index) => ids.indexOf(id) === index && availableBanks.some((bank) => bank.slug === id));
  return selected.length ? selected as BankSlug[] : undefined;
}

const PASS_SESSION = /^[a-z]{3}-[a-z]{3}-\d{4}$/;

function purchaseProduct(value: string | null): ProductId | undefined {
  return PURCHASABLE_PRODUCTS.find((productId) => productId === value);
}

export function parsePricingIntent(params: { get(name: string): string | null }, availableBanks: readonly Pick<Bank, "slug">[]): PricingIntent {
  const initialProductId = purchaseProduct(params.get("product"));
  const initialBankIds = purchaseBanks(params.get("banks"), availableBanks);
  const from = params.get("from") ?? undefined;
  const plan = params.get("plan");
  return {
    initialInterval: params.get("interval") === "annual" ? "annual" : "monthly",
    initialPassSelected: plan === "pass" || plan === "lifetime",
    initialPassSessionId: plan === "pass" ? PASS_SESSION.exec(params.get("session") ?? "")?.[0] : undefined,
    initialPassTier: plan === "pass" && params.get("tier") === "all" ? "all" : undefined,
    initialProductId,
    initialBankIds,
    addOnIntent: plan !== "pass" && plan !== "lifetime" && Boolean(initialProductId || initialBankIds?.length),
    source: isUpgradePlacement(from) ? from : undefined,
    checkoutStatus: params.get("checkout") === "cancelled" ? "cancelled" : undefined,
    autoContinue: params.get("continue") === "1",
  };
}

/**
 * Runs before the pricing markup is parsed. When the URL changes what the first screen shows
 * (annual, the exam pass, a bank or a builder selection), the CDN's default grid is hidden by CSS until
 * the browser renders the requested view, so it never swaps in visibly.
 */
export const PRICING_INTENT_HINT_SCRIPT = `try{var p=new URLSearchParams(location.search);if(p.get("interval")==="annual"||p.get("plan")==="pass"||p.get("plan")==="lifetime"||p.has("product")||p.has("banks"))document.documentElement.dataset.pricingIntent="1"}catch(e){}`;
