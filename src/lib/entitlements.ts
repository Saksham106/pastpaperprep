import type { AccessEntitlement, EntitlementStatus, ProductId } from "@/lib/access";

import { validateCustomBankIds } from "@/lib/custom-bundles";

const PRODUCT_IDS = new Set<ProductId>([
  "bank_igcse",
  "bank_igcse_additional",
  "bank_ib_hl",
  "bank_ib_sl",
  "bank_ib_ai_hl",
  "bank_ib_ai_sl",
  "bank_ib_chemistry_hl",
  "bank_ib_chemistry_sl",
  "bank_ib_physics_hl",
  "bank_ib_physics_sl",
  "bank_ib_biology_hl",
  "bank_ib_biology_sl",
  "bank_ib_economics_hl",
  "bank_ib_economics_sl",
  "bank_igcse_biology_0610",
  "bank_igcse_economics_0455",
  "bank_igcse_chemistry_0620",
  "bank_igcse_physics_0625",
  "bank_igcse_coordinated_sciences_0654",
  "bank_igcse_computer_science_0478",
  "bank_ib_computer_science_hl",
  "bank_ib_computer_science_sl",
  "bank_ib_business_management_hl",
  "bank_ib_business_management_sl",
  "bank_ib_psychology_hl",
  "bank_ib_psychology_sl",
  "bank_ib_history_hl",
  "bank_ib_history_sl",
  "bank_ib_ess_hl",
  "bank_ib_ess_sl",
  "bank_a_level_maths_9709",
  "bank_a_level_physics_9702",
  "bank_a_level_chemistry_9701",
  "bank_a_level_biology_9700",
  "bank_a_level_economics_9708",
  "bank_a_level_computer_science_9618",
  "bank_a_level_further_maths_9231",
  "bank_cbse_10_maths",
  "bank_cbse_10_science",
  "bank_cbse_12_physics",
  "bank_cbse_12_chemistry",
  "bank_cbse_12_maths",
  "bank_cbse_12_biology", "bank_cbse_12_economics", "bank_cbse_12_accountancy",
  "bundle_igcse",
  "bundle_ib_aa",
  "bundle_ib_ai",
  "bundle_ib_chemistry",
  "bundle_ib_physics",
  "bundle_ib_biology",
  "bundle_ib_economics",
  "bundle_all",
  "bundle_custom",
  "lifetime_all_access",
  "exam_pass_banks",
  "exam_pass_all",
]);
const STATUSES = new Set<EntitlementStatus>(["active", "trialing", "expired", "revoked"]);

type EntitlementRow = {
  product_id?: unknown;
  status?: unknown;
  starts_at?: unknown;
  expires_at?: unknown;
  selected_bank_ids?: unknown;
};

function validDate(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

export function normalizeEntitlements(rows: unknown[]): AccessEntitlement[] {
  return rows.flatMap((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    const row = value as EntitlementRow;
    if (
      typeof row.product_id !== "string" ||
      !PRODUCT_IDS.has(row.product_id as ProductId) ||
      typeof row.status !== "string" ||
      !STATUSES.has(row.status as EntitlementStatus) ||
      !validDate(row.starts_at) ||
      (row.expires_at !== null && !validDate(row.expires_at))
    ) {
      return [];
    }

    let selectedBankIds: ReturnType<typeof validateCustomBankIds> | undefined;
    if (row.product_id === "bundle_custom" || row.product_id === "exam_pass_banks") {
      try {
        selectedBankIds = validateCustomBankIds(row.selected_bank_ids);
      } catch {
        return [];
      }
    } else if (row.selected_bank_ids !== undefined && row.selected_bank_ids !== null) {
      return [];
    }

    return [{
      productId: row.product_id as ProductId,
      ...(selectedBankIds ? { selectedBankIds } : {}),
      status: row.status as EntitlementStatus,
      startsAt: row.starts_at,
      expiresAt: row.expires_at,
    }];
  });
}
