import type { AccessEntitlement, ProductId } from "@/lib/access";
import type { BankSlug } from "@/lib/banks";
import { fetchAccessEntitlements } from "@/lib/custom-bundle-access";

/**
 * The 3-day practice pass a student gets while a parent pays (see parent_access_passes). It opens
 * questions, mark schemes and worked answers on screen. It is merged in only where a student *views*
 * practice (bank bootstrap, signed question images, search, dashboard); PDF export, Pepper credits
 * and every billing path keep reading plain entitlements, so the pass never counts there.
 */

export type PassRow = { product_id: string; selected_bank_ids: string[] | null; starts_at: string; expires_at: string; revoked_at: string | null };
export type PassEntitlement = AccessEntitlement & { source: "parent_pass" };

const PRODUCT = /^(bank_[a-z0-9_]{1,60}|bundle_custom|bundle_all)$/;

export function passEntitlement(row: PassRow | null | undefined, now = Date.now()): PassEntitlement | null {
  if (!row || row.revoked_at || !PRODUCT.test(row.product_id)) return null;
  const end = Date.parse(row.expires_at);
  if (!Number.isFinite(end) || end <= now) return null;
  return {
    productId: row.product_id as ProductId,
    ...(row.product_id === "bundle_custom" ? { selectedBankIds: (row.selected_bank_ids ?? []) as BankSlug[] } : {}),
    status: "active",
    startsAt: row.starts_at,
    expiresAt: row.expires_at,
    source: "parent_pass",
  };
}

export const isPass = (row: unknown): boolean => Boolean(row && typeof row === "object" && (row as { source?: unknown }).source === "parent_pass");
/** Rows that may decide PDF export or anything billed: the pass removed. */
export const withoutPass = <T,>(rows: readonly T[]): T[] => rows.filter((row) => !isPass(row));

type PassReader = { from(table: "parent_access_passes"): { select(columns: string): { eq(column: string, value: string): { maybeSingle(): PromiseLike<{ data: PassRow | null; error: unknown }> } } } };

/** The student's own live pass (RLS: owner-only select). Any failure is "no pass": it is a bonus, never a reason to deny access. */
export async function readPass(client: unknown, userId: string): Promise<PassEntitlement | null> {
  try {
    const { data, error } = await (client as PassReader).from("parent_access_passes")
      .select("product_id, selected_bank_ids, starts_at, expires_at, revoked_at").eq("user_id", userId).maybeSingle();
    return error ? null : passEntitlement(data);
  } catch {
    return null;
  }
}

/** Plain entitlements plus a live pass, for viewing practice only. */
export async function fetchPracticeAccess(client: unknown, userId: string): Promise<{ rows: unknown[]; error: unknown }> {
  const [result, pass] = await Promise.all([fetchAccessEntitlements(client as never, userId), readPass(client, userId)]);
  if (result.error || !pass) return result;
  return { rows: [...result.rows, pass], error: null };
}
