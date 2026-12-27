// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { NextConfig } from "next";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import exported from "../next.config";
import { PDFJS_LIBRARY_URL, PDFJS_WORKER_URL } from "./lib/pdfjs-assets";

// withPostHogConfig wraps the config in a phase function.
async function resolveConfig(): Promise<NextConfig> {
  const value = exported as unknown;
  return typeof value === "function" ? await value("phase-production-server", { defaultConfig: {} }) : value as NextConfig;
}

describe("site-wide security headers", () => {
  it("sends low-risk browser hardening headers on every route", async () => {
    const rules = await (await resolveConfig()).headers!();
    const siteWide = rules.find((rule) => rule.source === "/:path*");
    expect(Object.fromEntries(siteWide!.headers.map(({ key, value }) => [key, value]))).toEqual({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    });
  });

  it("keeps immutable caching for hashed bank indexes", async () => {
    const rules = await (await resolveConfig()).headers!();
    const bankIndex = rules.find((rule) => rule.source === "/bank-index/:slug.v1-:hash.json");
    expect(bankIndex!.headers).toContainEqual({ key: "Cache-Control", value: "public, max-age=31536000, immutable" });
  });
});

describe("PDF.js files", () => {
  const OLD_URLS = ["/pdfjs/pdf.min.mjs", "/pdfjs/pdf.worker.min.mjs"];

  it("caches exactly the two hashed URLs for a year", async () => {
    const rules = await (await resolveConfig()).headers!();
    const cacheControl = (path: string) => rules.filter((rule) => getPathMatch(rule.source)(path))
      .flatMap((rule) => rule.headers).filter(({ key }) => key.toLowerCase() === "cache-control").map(({ value }) => value);

    expect(rules.map((rule) => rule.source).filter((source) => source.includes("pdfjs"))).toEqual([PDFJS_LIBRARY_URL, PDFJS_WORKER_URL]);
    for (const url of [PDFJS_LIBRARY_URL, PDFJS_WORKER_URL]) expect(cacheControl(url)).toEqual(["public, max-age=31536000, immutable"]);
    // A missing version must not be cached as a 404, and the old URLs keep revalidating.
    const folder = PDFJS_LIBRARY_URL.replace("/pdf.min.mjs", "");
    for (const url of [...OLD_URLS, "/pdfjs/0000000000000000/pdf.min.mjs", "/pdfjs/0000000000000000/pdf.worker.min.mjs", folder, `${folder}/pdf.mjs`, `${folder}/pdfxmin.mjs`, `${PDFJS_LIBRARY_URL}/x`, `${PDFJS_LIBRARY_URL}.map`]) {
      expect(cacheControl(url), url).toEqual([]);
    }
  });

  it("still serves the old URLs, for tabs opened before the hashed ones", async () => {
    const rewrites = await (await resolveConfig()).rewrites!();
    expect(rewrites).toEqual([
      { source: OLD_URLS[0], destination: PDFJS_LIBRARY_URL },
      { source: OLD_URLS[1], destination: PDFJS_WORKER_URL },
    ]);
  });
});
