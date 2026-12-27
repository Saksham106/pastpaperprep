import type { NextConfig } from "next";
import { withPostHogConfig } from "@posthog/nextjs-config";
import { getPostHogBuildConfig } from "@/lib/posthog-build-config";
import { bankUrlAliases } from "@/lib/bank-url-aliases";
import { cbsePaperPageRedirects } from "@/lib/cbse-paper-redirects.mjs";
import { getCatalogBanksForDisplay } from "@/lib/catalog";
import { PDFJS_LIBRARY_URL, PDFJS_WORKER_URL } from "@/lib/pdfjs-assets";

/** Whether /banks/<slug> is built: the catalog display predicate the bank route uses. */
const bankPageBuilt = (slug: string) => getCatalogBanksForDisplay().some((bank) => bank.slug === slug);

// Set by scripts/agent-server.mjs (`npm run dev:agent` / `preview:agent`): load pages on
// first request instead of at start (0.65 -> 0.43 GB for `next start`). Builds and the
// owner's `npm run dev` are unaffected.
const agentServer = process.env.PASTPAPERPREP_AGENT_SERVER === "1";

/** `/page/` → `/page` (308, query kept), like Next's default, except the PostHog relay under /pp-relay. */
const TRAILING_SLASH_REDIRECT = { source: "/:path((?!pp-relay(?:/|$)).+)/", destination: "/:path", permanent: true };

/**
 * Signed-in students who open the site (typed address, bookmark, a search result or an email link) land on their
 * dashboard instead of the landing page. Only the browser's own top-level navigations from outside the site
 * (Sec-Fetch-Site none or cross-site): links to "/" inside the site, prefetches and crawlers (no session cookie)
 * still get the landing page. Runs in Vercel's routing layer, before the CDN cache, so "/" stays static.
 * The cookie name is Supabase's default, `sb-<project ref>-auth-token`, chunked as `.0`, `.1` when the session is large.
 */
function signedInHomeRedirects() {
  let ref: string | undefined;
  try { ref = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname.split(".")[0]; } catch { return []; }
  if (!ref) return [];
  const cookie = `sb-${ref}-auth-token`;
  return [cookie, `${cookie}.0`].map((key) => ({
    source: "/",
    has: [
      { type: "cookie" as const, key },
      { type: "header" as const, key: "sec-fetch-site", value: "(?:none|cross-site)" },
      { type: "header" as const, key: "sec-fetch-dest", value: "document" },
    ],
    destination: "/dashboard",
    permanent: false,
  }));
}

const nextConfig: NextConfig = {
  // PostHog's endpoints end in a slash (/pp-relay/e/). Next's built-in slash redirect runs before
  // vercel.json routes, so every analytics request would take an extra 308 round trip. Turn the
  // built-in redirect off and redirect trailing slashes ourselves for everything except the
  // analytics relay (first entry in redirects() below), so page URLs behave exactly as before.
  skipTrailingSlashRedirect: true,
  // Pepper counts uploaded PDF pages on the server with pdf.js (src/lib/helper/pdf-pages.ts): loaded from node_modules
  // as Node runs it rather than bundled, so its Node-only branches and worker import stay intact.
  serverExternalPackages: ["pdfjs-dist"],
  experimental: {
    // Vercel exposes two build cores. Using both keeps static-generation workers
    // below the per-worker heap ceiling as the question corpus grows.
    cpus: 2,
    // Every build compiles from scratch. A preview that restored production's Turbopack cache
    // (1.33 GB) sat in "Creating an optimized production build" until Vercel's 45-minute limit
    // (2026-11-26), and production restores that same cache. A cold compile fits since the corpus
    // is read from disk (src/lib/corpus-json.ts); dev keeps its own cache.
    turbopackFileSystemCacheForBuild: false,
    ...(agentServer ? { preloadEntriesOnStart: false } : {}),
  },
  outputFileTracingIncludes: {
    "/api/exam-style/worksheets/[course]/[slug]": ["./private/exam-style/**/*.pdf"],
    "/api/assets/sign": ["./generated/asset-manifest/**"],
    "/api/assets/free": ["./generated/asset-manifest/**"],
    "/api/pdf/sign": ["./generated/asset-manifest/**"],
    // Saves and edits check question ids against the manifest (`/**` also matches /api/worksheets itself).
    "/api/worksheets/**": ["./generated/asset-manifest/**"],
    // A practice result also stores the question's main topic, read from the public bank index.
    "/api/study-state": ["./generated/asset-manifest/**", "./public/bank-index/*.json"],
    "/api/questions/search": ["./generated/question-search/**"],
    // Question-image shapes for the first page of cards (src/lib/question-image-shapes.ts).
    "/banks/**": ["./src/data/image-shapes/*.json", "./src/data/question-trims/*.json"],
    "/api/private-bank-index/[bank]": ["./src/data/image-shapes/*.json", "./src/data/question-trims/*.json"],
    // The paper-archive manifests: a named question outside the student's plan links its free full past paper.
    "/api/helper": ["./public/search/*.json", "./public/bank-index/*.json", "./src/data/paper-archives/*.json", "./src/data/paper-archive-readback.json"],
    // Practice progress reads topic totals from the same public index the bank page loads (src/lib/practice-progress-server.ts).
    "/dashboard": ["./public/bank-index/*.json"],
    "/progress": ["./public/bank-index/*.json"],
    "/past-papers": ["./src/data/paper-archives/*.json", "./src/data/paper-archive-readback.json"],
    "/past-papers/**": ["./src/data/paper-archives/*.json", "./src/data/paper-archive-readback.json"],
  },
  outputFileTracingExcludes: {
    "/past-papers": ["./private/paper-archives/source-bindings.json", "./private/paper-archives/checkpoints/**", "./private/paper-archives/receipt.json", "./private/paper-preview/**", "./private/chemistry-paper-archive/**"],
    "/past-papers/**": ["./private/paper-archives/source-bindings.json", "./private/paper-archives/checkpoints/**", "./private/paper-archives/receipt.json", "./private/paper-preview/**", "./private/chemistry-paper-archive/**"],
  },
  async redirects() {
    return [
      TRAILING_SLASH_REDIRECT,
      ...signedInHomeRedirects(),
      // There is no bank index page; the home page lists every bank.
      { source: "/banks", destination: "/#question-banks", permanent: false },
      // Aliases and CBSE paper pages redirect only to banks whose page is built, by the bank route's own predicate:
      // a held bank gets no permanent redirect to a 404.
      ...bankUrlAliases().filter(({ bank }) => bankPageBuilt(bank)).map(({ alias, bank }) => ({ source: `/banks/${alias}/:path*`, destination: `/banks/${bank}/:path*`, permanent: true })),
      ...cbsePaperPageRedirects(bankPageBuilt),
    ];
  },
  async headers() {
    return [{
      // Low-risk defaults only; CSP and frame restrictions need a staged rollout
      // (PostHog, Stripe, and the pdf.js worker all load cross-origin resources).
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }, {
      source: "/bank-index/:slug.v1-:hash.json",
      headers: [
        { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        { key: "X-Content-Type-Options", value: "nosniff" },
      ],
    }, {
      // Pepper's diagram library; the file name carries its version, so it never changes in place.
      source: "/helper-libs/:file",
      headers: [
        { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
      ],
    }, ...[PDFJS_LIBRARY_URL, PDFJS_WORKER_URL].map((source) => ({
      // The PDF viewer's two files. Exact paths, not a pattern: on Vercel these rules also apply to 404s, so a
      // pattern could keep a missing version cached as a 404 for a year.
      source,
      headers: [
        { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
      ],
    }))];
  },
  async rewrites() {
    // The PDF viewer's addresses before they carried a hash, for tabs opened before that deploy.
    // Headers match the requested address, so these keep the default revalidating Cache-Control.
    return [
      { source: "/pdfjs/pdf.min.mjs", destination: PDFJS_LIBRARY_URL },
      { source: "/pdfjs/pdf.worker.min.mjs", destination: PDFJS_WORKER_URL },
    ];
  },
  turbopack: {
    root: process.cwd(),
  },
  // Release IDs are public build metadata; credentials remain server-only.
  env: {
    NEXT_PUBLIC_BUILD_REVISION: process.env.NEXT_PUBLIC_BUILD_REVISION || process.env.VERCEL_GIT_COMMIT_SHA || "local",
    // Only whether a key exists; the AI helper's button stays hidden on deployments without one.
    NEXT_PUBLIC_HELPER_ENABLED: process.env.ANTHROPIC_API_KEY ? "1" : "",
  },
  images: {
    // One quality for everything. The landing artwork at 75 looks the same as 90 at display
    // size and is 30-45% smaller (it was asking for 85, which Next coerced up to 90).
    qualities: [75],
    // AVIF first: the home hero layers are ~300 KB each as WebP at desktop widths and LCP on the
    // home page (2026-12-01 field audit); AVIF carries the same artwork in far fewer bytes.
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "saksham106.github.io",
      },
    ],
  },
};

export default withPostHogConfig(nextConfig, getPostHogBuildConfig());
