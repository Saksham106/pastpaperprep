import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CBSE_BANKS } from "@/lib/cbse";
import { HELD_BANKS } from "@/lib/held-banks.mjs";
import { CBSE_GUIDES as CBSE_GUIDES_2026_11 } from "@/lib/article-clusters/cbse-guides-2026-11";
import { CBSE_EXAM_SEASON_GUIDES } from "@/lib/article-clusters/cbse-exam-season-2026-12";
import { CBSE_REPEAT_GUIDES } from "@/lib/article-clusters/cbse-repeats-2026-12";

// The exam-season guides (date sheet, sample papers, 2026-12-01) sit behind the same gate and guards.
// Repeated-question and pre-board guides (2026-12-04) too.
const CBSE_GUIDES = [...CBSE_GUIDES_2026_11, ...CBSE_EXAM_SEASON_GUIDES, ...CBSE_REPEAT_GUIDES];

// The guides follow the CBSE release gate, read when the articles module loads (at build), so load it with the gate set.
// "held" previews held (wave 2) banks too, the way an owner switch-on would show them.
async function articles(live: boolean, held = false) {
  vi.resetModules();
  if (live) {
    vi.stubEnv("PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS", "true");
    vi.stubEnv("PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED", "true");
  }
  if (held) {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("PASTPAPERPREP_PREVIEW_PENDING_BANKS", "true");
  }
  return { ...(await import("@/lib/articles")), ...(await import("@/lib/article-links")) };
}

describe("CBSE guides (2026-11-28)", () => {
  beforeEach(() => vi.unstubAllEnvs());
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

  it("stay drafts, off /articles, the sitemap and llms.txt, while the CBSE release gate is off", async () => {
    const { ARTICLES, ALL_ARTICLES } = await articles(false);
    for (const article of CBSE_GUIDES) {
      expect(ARTICLES.some((entry) => entry.slug === article.slug), article.slug).toBe(false);
      expect(ALL_ARTICLES.find((entry) => entry.slug === article.slug)?.draft, article.slug).toBe(true);
    }
  });

  it("publish as CBSE guides, listed on the /cbse hub, once CBSE is live", async () => {
    const { ARTICLES, getArticleIndexDetail, articlesForExam } = await articles(true, true);
    const hub = new Set(articlesForExam("CBSE").map((link) => link.href));
    for (const article of CBSE_GUIDES) {
      expect(ARTICLES.some((entry) => entry.slug === article.slug), article.slug).toBe(true);
      expect(getArticleIndexDetail(article.slug)?.exam, article.slug).toBe("CBSE");
      expect(hub.has(`/articles/${article.slug}`), article.slug).toBe(true);
    }
  });

  it("give every released CBSE bank page at least one guide once live", async () => {
    // Held banks (wave 2) need theirs before they are switched on: scripts/check-bank-activation.mjs refuses a bank
    // without a guide (tested in src/lib/waiver-expiry.test.ts).
    const { articlesForBank } = await articles(true);
    const released = CBSE_BANKS.filter((slug) => !HELD_BANKS.includes(slug));
    expect(released.length).toBeGreaterThanOrEqual(6);
    for (const slug of released) expect(articlesForBank(slug).length, slug).toBeGreaterThan(0);
  });

  it("keep a guide private while its bank is held, so it never links to a 404", async () => {
    const { ALL_ARTICLES } = await articles(true);
    // Whatever is held today (empty once every bank is switched on): its guides are drafts.
    for (const held of HELD_BANKS.filter((slug) => slug.startsWith("cbse-"))) {
      const guides = ALL_ARTICLES.filter((article) => article.answerLink?.href === `/banks/${held}`);
      expect(guides.length, held).toBeGreaterThan(0);
      for (const guide of guides) expect(guide.draft, guide.slug).toBe(true);
    }
  });

  it("give every CBSE bank page, held ones included, a guide ready for switch-on (dev held-bank preview)", async () => {
    const { articlesForBank } = await articles(true, true);
    for (const slug of CBSE_BANKS) expect(articlesForBank(slug).length, slug).toBeGreaterThan(0);
  });

  it("never claim worked explanations, which the CBSE banks don't have", () => {
    expect(JSON.stringify(CBSE_GUIDES)).not.toMatch(/worked explanation|step-by-step explanation/i);
  });

  it("date every competitor price they quote", () => {
    for (const article of CBSE_GUIDES_2026_11) {
      const text = JSON.stringify(article);
      if (/₹\d/.test(text)) expect(text, article.slug).toContain("28 November 2026");
    }
    expect(CBSE_GUIDES.find((article) => article.slug === "best-websites-for-cbse-previous-year-questions")?.comparison?.caption).toContain("28 November 2026");
  });

  it("cite only CBSE's own sites for official facts", () => {
    for (const article of CBSE_GUIDES) {
      for (const source of article.sources ?? []) {
        if (/^CBSE( Academic)?:|^CBSE press release/.test(source.label)) expect(source.href, source.label).toMatch(/^https:\/\/(www\.cbse\.gov\.in|cbseacademic\.nic\.in)\//);
      }
    }
  });

  it("render with their answer link and every section (the shared render tests skip them while gated)", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { ArticleContent } = await import("@/components/Articles");
    for (const article of CBSE_GUIDES) {
      const html = renderToStaticMarkup(ArticleContent({ article }));
      expect(html, article.slug).toContain(`href="${article.answerLink!.href}"`);
      for (const section of article.sections) expect(html, `${article.slug}: ${section.heading}`).toContain(section.heading.replaceAll("'", "&#x27;"));
    }
  });

  it("keep title tags within 60 characters", () => {
    for (const article of CBSE_GUIDES) expect((article.seoTitle ?? article.title).length, article.slug).toBeLessThanOrEqual(60);
  });
});
