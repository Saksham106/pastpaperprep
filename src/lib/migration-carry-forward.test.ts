import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { missingCarryForward, redefinedBankLists } from "@/lib/migration-carry-forward";

const read = (file: string) => readFileSync(join(process.cwd(), "supabase/migrations", file), "utf8");

describe("migration carry-forward check", () => {
  it("finds all nine lists in a full bank release", () => {
    expect([...redefinedBankLists(read("20261129000000_cbse_commerce_banks.sql")).keys()].sort()).toEqual([
      "apply_stripe_subscription_event", "attempts_bank", "confirm_addon_billing_checkout", "confirm_billing_checkout", "is_valid_custom_bank_ids",
      "products_known_id", "saved_questions_bank", "stripe_price_catalog_product_id_check", "stripe_subscriptions_product",
    ]);
  });

  it("checks only the lists a migration redefines, and the exam pass migration keeps every bank in them", () => {
    const sql = read("20261205000000_exam_pass.sql");
    expect([...redefinedBankLists(sql).keys()].sort()).toEqual(["confirm_addon_billing_checkout", "confirm_billing_checkout", "products_known_id"]);
    // Every product the previous full release knew about.
    const previous = redefinedBankLists(read("20261129000000_cbse_commerce_banks.sql")).get("products_known_id") ?? "";
    const products = [...previous.matchAll(/'([a-z0-9_]+)'/g)].map((match) => match[1]);
    expect(products.length).toBeGreaterThan(30);
    expect(missingCarryForward(sql, { products: products.filter((id) => id.startsWith("bank_")) })).toEqual([]);
    expect(redefinedBankLists(sql).get("products_known_id")).toContain("'exam_pass_all'");
  });

  it("reports a dropped id per list", () => {
    const sql = "alter table public.products add constraint products_known_id check (id in ('bank_a'));\n"
      + "create or replace function public.is_valid_custom_bank_ids(p text[]) returns boolean as $$ select p <@ array['a'] $$;";
    expect(missingCarryForward(sql, { products: ["bank_a", "bank_b"], slugs: ["a", "b"] })).toEqual(["products_known_id drops bank_b", "is_valid_custom_bank_ids drops b"]);
  });
});
