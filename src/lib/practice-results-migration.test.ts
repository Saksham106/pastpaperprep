import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BANK_CATALOG } from "@/lib/catalog";

const sql = readFileSync(join(process.cwd(), "supabase/migrations/20261204150000_practice_results.sql"), "utf8");

describe("practice_results migration", () => {
  it("accepts every bank in the catalogue (a new bank's release migration must add it here too)", () => {
    // The latest definition wins: a bank release migration re-adds the constraint with its slugs.
    const directory = join(process.cwd(), "supabase/migrations");
    const latest = readdirSync(directory).filter((file) => file.endsWith(".sql")).sort()
      .map((file) => readFileSync(join(directory, file), "utf8")).filter((text) => /constraint practice_results_bank check/.test(text)).at(-1) ?? "";
    const list = /constraint practice_results_bank check \(bank_slug in \(([\s\S]*?)\)\)/.exec(latest)?.[1] ?? "";
    const banks = [...list.matchAll(/'([^']+)'/g)].map((match) => match[1]).sort();
    expect(banks).toEqual(BANK_CATALOG.map((bank) => bank.slug).sort());
  });

  it("keeps recording the attempt inside record_practice_result (the study-state route relies on it for grades)", () => {
    const directory = join(process.cwd(), "supabase/migrations");
    const latest = readdirSync(directory).filter((file) => file.endsWith(".sql")).sort()
      .map((file) => readFileSync(join(directory, file), "utf8"))
      .filter((text) => /create (or replace )?function public\.record_practice_result\(/.test(text)).at(-1) ?? "";
    const body = /create (?:or replace )?function public\.record_practice_result\([\s\S]*?\n\$\$;/.exec(latest)?.[0] ?? "";
    expect(body).toMatch(/insert into public\.attempts \(user_id, bank_slug, question_id\)[\s\S]*?on conflict \(user_id, bank_slug, question_id\) do nothing;/);
  });

  it("lets students read their own results but never write them", () => {
    expect(sql).toMatch(/grant select on table public\.practice_results to authenticated;/);
    expect(sql).not.toMatch(/grant [^;]*(insert|update)[^;]* on table public\.practice_results to authenticated/);
    expect(sql).toMatch(/using \(\(select auth\.uid\(\)\) = user_id\)/);
    expect(sql).toMatch(/revoke all on function public\.record_practice_result\([^)]*\) from public, anon, authenticated;/);
    expect(sql).toMatch(/grant execute on function public\.record_practice_result\([^)]*\) to service_role;/);
  });

  it("keeps marks to Pepper rows and grades to the three values", () => {
    expect(sql).toContain("grade in ('got', 'partly', 'missed')");
    expect(sql).toContain("source = 'self' and marks_earned is null");
    expect(sql).toContain("marks_earned between 0 and marks_available");
  });

  it("exposes the latest and weekly views as security-invoker views", () => {
    expect(sql).toMatch(/create or replace view public\.practice_results_latest\s+with \(security_invoker = true\)/);
    expect(sql).toMatch(/create or replace view public\.practice_results_weekly\s+with \(security_invoker = true\)/);
  });
});
