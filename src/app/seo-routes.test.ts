import { bankLastUpdated, lastUpdated } from "@/lib/updates";
import type { BankSlug } from "@/lib/catalog";
import { describe, expect, it } from "vitest";
import robots, { AI_CRAWLERS } from "@/app/robots";
import sitemap from "@/app/sitemap";
import { ALL_ARTICLES, ARTICLES, isPublicArticle } from "@/lib/articles";
import { BANKS } from "@/lib/banks";
import { getLandingManifests, paperPath, topicPath } from "@/lib/search-landing";

describe("search crawler routes", () => {
  it("publishes the sitemap, blocks API crawling, and lets crawlers see private-page noindex metadata", () => {
    const result = robots();

    expect(result.sitemap).toBe("https://pastpaperprep.com/sitemap.xml");
    expect(result.host).toBe("https://pastpaperprep.com");
    const disallow = ["/api/", "/past-papers/*/*/document", "/*?_rsc=", "/*&_rsc="];
    expect(result.rules).toEqual([
      { userAgent: "*", allow: "/", disallow },
      { userAgent: [...AI_CRAWLERS], allow: "/", disallow },
    ]);
    expect(AI_CRAWLERS).toContain("meta-webindexer");
  });

  it("lists every canonical public landing page without fake freshness signals", async () => {
    const entries = await sitemap();
    const urls = entries.map(({ url }) => url);

    expect(urls).toContain("https://pastpaperprep.com");
    expect(urls).toContain("https://pastpaperprep.com/pricing");
    expect(urls).toContain("https://pastpaperprep.com/articles");
    expect(urls).toContain("https://pastpaperprep.com/faq");
    expect(urls).toContain("https://pastpaperprep.com/about");
    expect(urls).toContain("https://pastpaperprep.com/cambridge-igcse");
    expect(urls).toContain("https://pastpaperprep.com/ib");
    expect(urls).toContain("https://pastpaperprep.com/grade-calculator");
    for (const bank of BANKS) {
      expect(urls).toContain(`https://pastpaperprep.com/banks/${bank.slug}`);
      expect(urls).toContain(`https://pastpaperprep.com/syllabus/${bank.slug}`);
    }
    for (const manifest of await getLandingManifests()) {
      for (const topic of manifest.topics) {
        expect(urls).toContain(`https://pastpaperprep.com${topicPath(manifest.bankSlug, topic)}`);
      }
      for (const paper of manifest.papers) {
        expect(urls).toContain(`https://pastpaperprep.com${paperPath(manifest.bankSlug, paper)}`);
      }
    }
    for (const article of ARTICLES) {
      const entry = entries.find(({ url }) => url === `https://pastpaperprep.com/articles/${article.slug}`);
      expect(entry).toBeDefined();
      expect(entry?.lastModified).toBe(article.updatedAt);
    }
    for (const draft of ALL_ARTICLES.filter((article) => !isPublicArticle(article))) {
      expect(urls).not.toContain(`https://pastpaperprep.com/articles/${draft.slug}`);
    }
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls.every((url) => !url.includes("?"))).toBe(true);
    // Only articles (their own updatedAt), notes (their course's newest changelog entry) and bank and syllabus pages
    // (the bank's newest changelog entry, the same date as their JSON-LD dateModified) carry a date.
    for (const entry of entries.filter(({ url }) => !url.includes("/articles/"))) {
      const path = entry.url.replace("https://pastpaperprep.com", "");
      const bankOrSyllabus = /^\/(?:banks|syllabus)\/([^/]+)$/.exec(path)?.[1];
      if (path.startsWith("/revision-notes/")) expect(entry.lastModified).toBe(lastUpdated([path.split("/").slice(0, 3).join("/")]));
      else if (bankOrSyllabus) expect(entry.lastModified, entry.url).toBe(bankLastUpdated(bankOrSyllabus as BankSlug));
      else expect(entry.lastModified, entry.url).toBeUndefined();
    }
    expect(entries.every((entry) => entry.changeFrequency === undefined)).toBe(true);
    expect(entries.every((entry) => entry.priority === undefined)).toBe(true);
  }, 30_000);
});
