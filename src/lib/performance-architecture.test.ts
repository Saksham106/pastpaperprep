import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import type { NextConfig } from "next";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { config } from "@/proxy";

function source(path: string) {
  return readFileSync(join(process.cwd(), path), "utf8");
}

/** Every file a module statically imports (value imports only; `lazy` adds `import()`), resolved like the app's aliases. */
function clientImportGraph(entry: string, lazy = false) {
  const seen = new Set<string>();
  const resolveSpec = (from: string, spec: string) => {
    const base = spec.startsWith("@/") ? join(process.cwd(), "src", spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(from), spec) : null;
    if (!base) return null;
    return [base, `${base}.ts`, `${base}.tsx`, `${base}.mjs`, `${base}.js`].find((candidate) => existsSync(candidate) && statSync(candidate).isFile()) ?? null;
  };
  const walk = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    if (!/\.(ts|tsx|mjs|js)$/.test(file)) return;
    const text = readFileSync(file, "utf8");
    if (lazy) for (const match of text.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)(?!\.[A-Z])/g)) {
      const next = resolveSpec(file, match[1]);
      if (next) walk(next);
    }
    for (const match of text.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']/gm)) {
      const next = resolveSpec(file, match[1]);
      if (next) walk(next);
    }
  };
  walk(join(process.cwd(), entry));
  return [...seen].map((file) => file.replace(`${process.cwd()}/`, ""));
}

describe("serverless performance boundaries", () => {
  it("keeps the public shell and landing page free of server-side auth", () => {
    expect(source("src/app/layout.tsx")).not.toContain("@/lib/supabase/server");
    expect(source("src/app/layout.tsx")).not.toContain("getClaims(");
    expect(source("src/app/page.tsx")).not.toContain("@/lib/supabase/server");
    expect(source("src/app/page.tsx")).not.toContain("getClaims(");
  });

  it("scopes proxy work to auth-sensitive routes and static privacy fences", () => {
    expect(config.matcher).toEqual([
      // Local-fixture denial runs before both static serving and session work.
      "/dev-explanations/:path*",
      "/:path((?:d|%64)(?:e|%65)(?:v|%76)(?:-|%2[dD])(?:e|%65)(?:x|%78)(?:p|%70)(?:l|%6[cC])(?:a|%61)(?:n|%6[eE])(?:a|%61)(?:t|%74)(?:i|%69)(?:o|%6[fF])(?:n|%6[eE])(?:s|%73)(?:(?:/|%2[fF]).*)?)",
      // Source-map denial runs before static serving (see src/proxy.ts).
      "/_next/static/:path(.*(?:\\.|%2[eE])(?:m|%6[dD])(?:a|%61)(?:p|%70))",
      "/account/:path*",
      // Signed-in cancel / pause pages (no CDN cache; they read the session like /account).
      "/subscription/:path*",
      "/dashboard/:path*",
      "/practice/:path*",
      "/progress/:path*",
      // /pricing is CDN-served; only the dev-only preview fence stays in the proxy.
      "/pricing/preview",
      "/login",
      "/auth/:path*",
      "/api/((?!assets/free$).*)",
    ]);
  });

  it("serves /pricing from the CDN and reads signed-in plan state in the browser", () => {
    const page = source("src/app/pricing/page.tsx");
    expect(page).toContain('export const dynamic = "error"');
    expect(page).not.toContain('from "next/headers"');
    expect(page).not.toContain('from "@/lib/supabase/server"');
    expect(page).not.toMatch(/searchParams[?]?:/);
    expect(page).not.toContain("await searchParams");
    expect(config.matcher).not.toContain("/pricing");
    expect(source("src/components/PricingPageClient.tsx")).toContain('fetch("/api/pricing/account"');
    expect(source("src/app/api/pricing/account/route.ts")).toContain('"Cache-Control": "private, no-store, max-age=0"');
    // The signed-out CDN default is hidden before first paint when the browser will show something else.
    const css = source("src/app/globals.css");
    expect(css).toContain(":root[data-session] .pricing-page[data-pricing-fallback] > :not(.pricing-recurring-intro),");
    expect(css).toContain(":root[data-pricing-intent] .pricing-page[data-pricing-fallback] > :not(.pricing-recurring-intro) { visibility: hidden;");
  });

  it("does not viewport-prefetch the per-request /login page from pricing", () => {
    // /login renders per request with no loading.tsx, so a prefetch runs its function and keeps nothing.
    for (const file of ["src/components/BillingActions.tsx", "src/components/PricingBankFocus.tsx", "src/components/PricingContent.tsx"]) {
      for (const link of source(file).match(/<Link\b[^>]*\/login[^>]*>/g) ?? []) expect(link, file).toContain("prefetch={false}");
    }
  });

  it("keeps the cacheable free asset route out of session middleware", () => {
    const api = config.matcher.at(-1)!;
    const pattern = new RegExp(`^${api.replace("/api/", "\\/api\\/")}$`);
    expect(pattern.test("/api/assets/free")).toBe(false);
    expect(pattern.test("/api/assets/sign")).toBe(true);
    expect(pattern.test("/api/study-state")).toBe(true);
    expect(pattern.test("/api/assets/free-extra")).toBe(true);
  });

  const EXPLORER_ROUTES = ["src/app/banks/[slug]/page.tsx", "src/app/banks/[slug]/topics/[topicSlug]/page.tsx", "src/app/banks/[slug]/papers/[paperSlug]/page.tsx"];

  it("pre-renders bank, topic, and paper pages instead of doing corpus and auth work per request", () => {
    for (const route of EXPLORER_ROUTES) {
      const page = source(route);
      expect(page).not.toContain('from "next/headers"');
      expect(page).not.toContain('from "@/lib/supabase/server"');
      expect(page).not.toContain("searchParams:");
      expect(page).toMatch(route.includes("/topics/")
        // Retired topic pages render on request only to redirect, before any explorer work.
        ? /export const dynamicParams = true;[\s\S]*if \(!topic\) permanentRedirect\([\s\S]*loadBankExplorer\(/
        : /export const dynamicParams = false/);
      expect(page).toContain("loadBankExplorer(");
      expect(page).toContain("<BankQuestionExplorer");
    }
    expect(source("src/components/BankQuestionExplorer.tsx")).toContain("bootstrapUrl=");
  });

  it("preconnects explorer pages to the hosts that serve question images", () => {
    expect(source("src/components/BankQuestionExplorer.tsx")).toMatch(/for \(const origin of assetOriginsForBank\(slug\)\) preconnect\(origin/);
  });

  it("does not eagerly import every question bank into the shared question module", () => {
    const questions = source("src/lib/questions.ts");
    expect(questions).not.toContain("@/data/raw/");
    expect(questions).not.toContain("const rawBanks");
  });

  const MANIFEST_ROUTES = ["assets/sign", "assets/free", "study-state", "pdf/sign", "worksheets", "worksheets/[id]", "worksheets/split"];

  it("keeps the routes that read asset manifests free of the full question corpus", () => {
    for (const route of MANIFEST_ROUTES.map((name) => `src/app/api/${name}/route.ts`)) {
      // Lazy imports too: a corpus reached by `import()` still ships in the route's function.
      const graph = clientImportGraph(route, true);
      expect(graph, route).toContain("src/lib/asset-manifest.ts");
      expect(graph, route).not.toContain("src/lib/question-loader.ts");
      expect(graph.some((file) => file.startsWith("src/data/raw/") || file.startsWith("src/data/production/")), route).toBe(false);
    }
  });

  it("ships the asset manifests with every route that reads them", async () => {
    // Without the entry a route can work locally and miss the files on Vercel. Matched as `next build` matches it.
    const picomatch = createRequire(import.meta.url)("next/dist/compiled/picomatch") as (glob: string, options: object) => (route: string) => boolean;
    // withPostHogConfig wraps the config in a phase function.
    const exported = nextConfig as unknown;
    const resolved = (typeof exported === "function" ? await exported("phase-production-build", { defaultConfig: {} }) : exported) as NextConfig;
    const includes = Object.entries(resolved.outputFileTracingIncludes ?? {});
    for (const route of MANIFEST_ROUTES.map((name) => `/api/${name}`)) {
      const files = includes.filter(([glob]) => picomatch(glob, { dot: true, contains: true })(route)).flatMap(([, paths]) => paths);
      expect(files, route).toContain("./generated/asset-manifest/**");
    }
  });

  it("reads question-bank corpora from disk instead of bundling them", () => {
    // Bundled, the corpus (~270 MB of JSON) took a cold `next build` past Vercel's 8 GB build machine.
    const corpusImport = /(?:from\s+|import\(\s*)["'][^"']*data\/(?:production|raw|local-preview)\/[^"']+\.json["']/;
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(join(process.cwd(), dir), { withFileTypes: true })) {
        const path = `${dir}/${entry.name}`;
        if (entry.isDirectory()) walk(path);
        else if (/\.(ts|tsx|mts|mjs|js)$/.test(entry.name) && !/\.test\.|\.d\.json\.ts$/.test(entry.name)) files.push(path);
      }
    };
    walk("src");
    // question-fixtures.ts is a test helper; nothing in the app imports it.
    expect(files.filter((file) => file !== "src/lib/question-fixtures.ts" && corpusImport.test(source(file)))).toEqual([]);
    for (const loader of ["src/lib/question-loader.ts", "src/lib/igcse-runtime.ts", "src/lib/economics-runtime.ts"]) {
      // A literal path per bank keeps file tracing exact: each route ships the banks its loader can read.
      const paths = [...source(loader).matchAll(/join\(process\.cwd\(\), "(src\/data\/[^"]+\.json)"\)/g)].map((match) => match[1]);
      expect(paths.length, loader).toBeGreaterThan(0);
      for (const path of paths) expect(existsSync(join(process.cwd(), path)), path).toBe(true);
      expect(source(loader), loader).not.toMatch(/join\(process\.cwd\(\), [^")]/);
    }
  });

  it("reads asset manifests from a constant path so file tracing stays bounded", () => {
    const manifest = source("src/lib/asset-manifest.ts");
    expect(manifest).toContain('join(process.cwd(), "generated", "asset-manifest", assetManifestFileName(slug))');
    expect(manifest).not.toMatch(/join\(directory/);
  });

  it("keeps server-only classification ledgers out of the bank explorer bundle", () => {
    const graph = clientImportGraph("src/components/QuestionExplorer.tsx");
    expect(graph).toContain("src/lib/taxonomy-router.ts");
    expect(graph).not.toContain("src/data/igcse-0580-section-retrieval-v3.json");
    expect(graph).not.toContain("src/data/classification/igcse-biology-0610-official-taxonomy-v2.json");
  });

  it("keeps PDF generation out of the cold explorer entry chunk", () => {
    const explorer = source("src/components/QuestionExplorer.tsx");
    expect(explorer).not.toMatch(/^import\s+(?!type\b).*from [\"']@\/lib\/pdf-export[\"']/m);
    expect(explorer).toContain('import("@/lib/pdf-export")');
  });

  it("shows the bank skeleton on click without a route loading boundary in the bank HTML", () => {
    expect(existsSync(join(process.cwd(), "src/app/banks/[slug]/loading.tsx"))).toBe(false);
    expect(source("src/components/BankNavigationFeedback.tsx")).toContain("<BankLoadingSkeleton />");
    expect(source("src/components/BankLoadingSkeleton.tsx")).toContain("bank-loading-workspace");
  });

  it("keeps bank route delivery bounded to the first matching page", () => {
    const page = source("src/lib/bank-explorer.ts");
    expect(page).not.toContain("prepareQuestionsForDelivery");
    expect(page).toContain("const filterableQuestions = allQuestions.map");
    expect(page).toContain("mergeQuestionRichDetails");
    expect(page).toMatch(/const initialQuestions = initialMatches\.slice\(0, EXPLORER_PAGE_SIZE\)/);
  });
});
