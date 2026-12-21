import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BANK_CATALOG } from "@/lib/catalog";
import { missingCarryForward, redefinedBankLists } from "./migration-carry-forward";

const dir = join(process.cwd(), "supabase/migrations");
const FILE = "20261216010000_ib_history_release.sql";
const sql = readFileSync(join(dir, FILE), "utf8");

const PRODUCT_LISTS = [
  "products_known_id",
  "stripe_subscriptions_product",
  "stripe_price_catalog_product_id_check",
  "confirm_addon_billing_checkout",
  "confirm_billing_checkout",
  "apply_stripe_subscription_event",
];
const SLUG_LISTS = ["saved_questions_bank", "attempts_bank", "is_valid_custom_bank_ids"];
const HISTORY_PRODUCTS = ["bank_ib_history_hl", "bank_ib_history_sl"];
const HISTORY_SLUGS = ["ib-history-hl", "ib-history-sl"];
// IB Psychology (#681) shares the 20261216 release day; both migrations keep both subjects in every list.
const PSYCHOLOGY_PRODUCTS = ["bank_ib_psychology_hl", "bank_ib_psychology_sl"];
const PSYCHOLOGY_SLUGS = ["ib-psychology-hl", "ib-psychology-sl"];
const practiceResultsSlugs = (text: string) =>
  [...(/constraint practice_results_bank check \(bank_slug in \(([\s\S]*?)\)\)/.exec(text)?.[1] ?? "").matchAll(/'([^']+)'/g)].map((m) => m[1]);

/** Quoted ids in the latest definition of one list object before this migration. */
function priorIds(name: string, prefix: RegExp): string[] {
  const earlier = readdirSync(dir).filter((f) => f.endsWith(".sql") && f < FILE).sort();
  let latest: string | undefined;
  for (const file of earlier) latest = redefinedBankLists(readFileSync(join(dir, file), "utf8")).get(name) ?? latest;
  expect(latest, `${name} has a prior definition`).toBeDefined();
  return [...new Set([...latest!.matchAll(/'([a-z0-9_-]+)'/g)].map((m) => m[1]).filter((id) => prefix.test(id)))];
}

describe("IB History release migration", () => {
  it("is one transaction", () => {
    expect(sql.trimStart().startsWith("begin;")).toBe(true);
    expect(sql.trimEnd().endsWith("commit;")).toBe(true);
  });

  it("redefines all nine bank lists", () => {
    expect([...redefinedBankLists(sql).keys()].sort()).toEqual([...PRODUCT_LISTS, ...SLUG_LISTS].sort());
  });

  it("carries every earlier bank forward and adds History", () => {
    // Each object is checked against its own latest prior definition (not every list holds the same extras).
    const check = (names: string[], prefix: RegExp, extra: string[], key: "products" | "slugs") => {
      for (const name of names) {
        const ids = [...priorIds(name, prefix), ...extra];
        expect(ids.length).toBeGreaterThan(30);
        const missing = missingCarryForward(sql, { [key]: ids }).filter((m) => m.startsWith(`${name} `));
        expect(missing).toEqual([]);
      }
    };
    check(PRODUCT_LISTS, /^(bank_|bundle_|lifetime_|exam_pass)/, HISTORY_PRODUCTS, "products");
    check(SLUG_LISTS, /^[a-z]+(-[a-z0-9]+)*$/, HISTORY_SLUGS, "slugs");
  });

  it("lists each History product in all six product lists and each slug in all three slug lists", () => {
    const lists = redefinedBankLists(sql);
    for (const id of HISTORY_PRODUCTS) for (const name of PRODUCT_LISTS) expect(lists.get(name), `${name} ${id}`).toContain(`'${id}'`);
    for (const slug of HISTORY_SLUGS) for (const name of SLUG_LISTS) expect(lists.get(name), `${name} ${slug}`).toContain(`'${slug}'`);
  });

  it("keeps the IB Psychology products and slugs in every list, so either release order is safe", () => {
    const lists = redefinedBankLists(sql);
    for (const id of PSYCHOLOGY_PRODUCTS) for (const name of PRODUCT_LISTS) expect(lists.get(name), `${name} ${id}`).toContain(`'${id}'`);
    for (const slug of PSYCHOLOGY_SLUGS) for (const name of SLUG_LISTS) expect(lists.get(name), `${name} ${slug}`).toContain(`'${slug}'`);
    expect(practiceResultsSlugs(sql)).toEqual(expect.arrayContaining(PSYCHOLOGY_SLUGS));
  });

  it("inserts only the History products and prices (Psychology's are its own migration's)", () => {
    const inserts = sql.match(/insert into public\.products[\s\S]*?;/)?.[0] ?? "";
    expect([...inserts.matchAll(/\('(bank_[a-z_]+)'/g)].map((m) => m[1])).toEqual(HISTORY_PRODUCTS);
    expect(sql).toContain("cross join (values ('bank_ib_history_hl'), ('bank_ib_history_sl')) as target(product_id)");
    expect(sql).not.toMatch(/'IB Psychology/);
  });

  it("re-adds practice_results_bank with every catalogue bank and every earlier slug", () => {
    const slugs = practiceResultsSlugs(sql);
    // IB ESS's release migration (20261216020000) comes after this one and adds its own slugs, so they are not here.
    expect(slugs).toEqual(expect.arrayContaining(BANK_CATALOG.map((bank) => bank.slug).filter((slug) => !slug.startsWith("ib-ess-"))));
    const earlier = practiceResultsSlugs(readFileSync(join(dir, "20261204150000_practice_results.sql"), "utf8"));
    expect(earlier.length).toBeGreaterThan(30);
    expect(slugs).toEqual(expect.arrayContaining(earlier));
  });

  it("does not share its version with another migration", () => {
    const versions = readdirSync(dir).filter((f) => f.endsWith(".sql")).map((f) => f.split("_")[0]);
    expect(versions.filter((v) => v === FILE.split("_")[0])).toHaveLength(1);
    expect(FILE > "20261216000000_ib_psychology_release.sql").toBe(true);
  });

  it("embeds no Stripe price id and no pair bundle", () => {
    expect(sql).not.toMatch(/'price_/);
    expect(sql).not.toMatch(/bundle_ib_history/);
  });
});
