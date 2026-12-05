import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { loadBankQuestions, notFound, createClient } = vi.hoisted(() => ({
  loadBankQuestions: vi.fn(),
  notFound: vi.fn(() => { throw new Error("NEXT_NOT_FOUND"); }),
  createClient: vi.fn(),
}));

vi.mock("next/navigation", () => ({ notFound }));
vi.mock("next/headers", () => ({ cookies: () => ({ getAll: () => [] }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/supabase/proxy", () => ({ hasSupabaseAuthCookie: () => false }));
vi.mock("@/lib/question-loader", () => ({ loadBankQuestions }));

import BankPage from "./page";

const RELEASE_ENVIRONMENT: Record<string, string> = {
  NODE_ENV: "production",
  PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS: "true",
  PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED: "true",
};

beforeEach(() => {
  for (const [key, value] of Object.entries(RELEASE_ENVIRONMENT)) vi.stubEnv(key, value);
  vi.clearAllMocks();
  createClient.mockResolvedValue({ auth: { getClaims: async () => ({ data: { claims: null } }) } });
});

afterEach(() => vi.unstubAllEnvs());

describe("bank route fail-closed behaviour", () => {
  it("404s a gated bank whose sealed runtime is not promoted, instead of rendering an error boundary", async () => {
    loadBankQuestions.mockRejectedValue(new Error("IGCSE runtime is not backed by verified storage, candidate, runtime, taxonomy, and question-state seals"));

    await expect(BankPage({
      params: Promise.resolve({ slug: "igcse-coordinated-sciences-0654" }),
    })).rejects.toThrow("NEXT_NOT_FOUND");

    expect(loadBankQuestions).toHaveBeenCalledWith("igcse-coordinated-sciences-0654");
    expect(notFound).toHaveBeenCalled();
  });

  it("404s an unknown slug before loading any corpus", async () => {
    await expect(BankPage({
      params: Promise.resolve({ slug: "not-a-bank" }),
    })).rejects.toThrow("NEXT_NOT_FOUND");

    expect(loadBankQuestions).not.toHaveBeenCalled();
  });
  it("links each bank to the paper builder with the bank preselected", () => {
    const source = readFileSync(join(process.cwd(), "src/app/banks/[slug]/page.tsx"), "utf8");
    expect(source).toContain("data-signed-in-only href={buildPaperPath(slug)}");
    expect(source).toContain(">Build a paper</IntentPrefetchLink>");
  });

  it("sends signed-out visitors straight to sign-in instead of through the builder's redirect", () => {
    // A client navigation that lands on the builder's server redirect crashed iOS Safari (React #482).
    const source = readFileSync(join(process.cwd(), "src/app/banks/[slug]/page.tsx"), "utf8");
    expect(source).toContain("data-signed-out-only href={buildPaperLoginPath(slug)}");
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    expect(css).toContain(":root:not([data-session]) [data-signed-in-only] { display: none; }");
    expect(css).toContain(":root[data-session] [data-signed-out-only] { display: none; }");
  });

  it("keeps the hero to title, stats and actions: no restated description or extra paragraphs", () => {
    const source = readFileSync(join(process.cwd(), "src/app/banks/[slug]/page.tsx"), "utf8");
    const hero = source.slice(source.indexOf('<section className={`bank-hero'), source.indexOf("</section>", source.indexOf('<section className={`bank-hero')));
    expect(hero).not.toContain("{bank.description}");
    expect(hero).not.toContain("Want whole papers instead?");
    expect(hero).not.toContain("printable practice set");
    // Freshness stays machine-readable (dateModified, sitemap) instead of a visible "Updated" stamp.
    expect(hero).not.toContain("Updated");
    expect(source).toContain("dateModified: updated");
    // Full papers is a button beside Build a paper, so it shows on phones too.
    const actions = hero.slice(hero.indexOf('className="bank-hero-actions"'));
    expect(actions).toContain(">Full past papers</Link>");
    // Banks with predicted papers link to them beside Full past papers.
    expect(actions).toContain('{predicted ? <Link className="button secondary" href={`/predicted-papers/${predicted.slug}`}>Predicted papers</Link> : null}');
    expect(source).toContain("const predicted = predictedSubjectForBank(slug);");
    expect(actions).toContain(">Build a paper</IntentPrefetchLink>");
  });
});
