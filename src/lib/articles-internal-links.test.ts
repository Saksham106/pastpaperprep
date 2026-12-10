import { describe, expect, it } from "vitest";
import { ARTICLES, ARTICLE_INDEX_DETAILS } from "@/lib/articles";

// Site-relative hrefs (a JSON string or markdown link starting with /articles/) or absolute links to our own domain.
// Other sites' help-centre URLs also contain /articles/, so a bare substring match is not enough.
const ARTICLE_LINK = /(?:(?<=["(])|https:\/\/(?:www\.)?pastpaperprep\.com)\/articles\/([a-z0-9-]+)/g;

function linkedSlugs(value: unknown): string[] {
  return [...JSON.stringify(value).matchAll(ARTICLE_LINK)].map((match) => match[1]);
}

describe("article cross-links", () => {
  // A hidden draft has no page, so a link to it from a live article is a 404.
  it("only links to published articles", () => {
    const published = new Set(ARTICLES.map((article) => article.slug));
    const broken: string[] = [];
    for (const article of ARTICLES) {
      const sources = [article, ARTICLE_INDEX_DETAILS[article.slug]];
      for (const slug of linkedSlugs(sources)) {
        if (!published.has(slug)) broken.push(`${article.slug} -> /articles/${slug}`);
      }
    }
    expect(broken).toEqual([]);
  });
});
