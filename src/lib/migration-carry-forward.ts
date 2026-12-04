// Test support for bank-release migrations. Every bank appears in nine database lists: six of product ids and three of
// bank slugs. A migration that redefines any of those lists replaces it whole, so it must carry every earlier bank
// forward. A migration may redefine only some of them (the exam pass migration rewrites three), so the check is per
// object, not per file.

const PRODUCT_LISTS = [
  { name: "products_known_id", kind: "constraint" },
  { name: "stripe_subscriptions_product", kind: "constraint" },
  { name: "stripe_price_catalog_product_id_check", kind: "constraint" },
  { name: "confirm_addon_billing_checkout", kind: "function" },
  { name: "confirm_billing_checkout", kind: "function" },
  { name: "apply_stripe_subscription_event", kind: "function" },
] as const;

const SLUG_LISTS = [
  { name: "saved_questions_bank", kind: "constraint" },
  { name: "attempts_bank", kind: "constraint" },
  { name: "is_valid_custom_bank_ids", kind: "function" },
] as const;

type ListObject = { name: string; kind: "constraint" | "function" };

/** The SQL text of each list object this migration (re)defines, by name. */
export function redefinedBankLists(sql: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const object of [...PRODUCT_LISTS, ...SLUG_LISTS] as readonly ListObject[]) {
    const start = object.kind === "constraint"
      ? sql.search(new RegExp(`add constraint ${object.name} check`))
      : sql.search(new RegExp(`create (?:or replace )?function public\\.${object.name}\\(`));
    if (start < 0) continue;
    const end = object.kind === "constraint" ? sql.indexOf(";", start) : sql.indexOf("$$;", start);
    if (end < 0) throw new Error(`${object.name}: definition has no end`);
    found.set(object.name, sql.slice(start, end));
  }
  return found;
}

/** One message per redefined list that lacks a product id or bank slug; empty when everything is carried forward. */
export function missingCarryForward(sql: string, ids: { products?: readonly string[]; slugs?: readonly string[] }): string[] {
  const lists = redefinedBankLists(sql);
  const missing: string[] = [];
  const check = (objects: readonly ListObject[], values: readonly string[] = []) => {
    for (const { name } of objects) {
      const body = lists.get(name);
      if (body === undefined) continue;
      for (const value of values) if (!body.includes(`'${value}'`)) missing.push(`${name} drops ${value}`);
    }
  };
  check(PRODUCT_LISTS, ids.products);
  check(SLUG_LISTS, ids.slugs);
  return missing;
}
