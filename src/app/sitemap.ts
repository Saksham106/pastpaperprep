import type { MetadataRoute } from "next";
import { ARTICLES } from "@/lib/articles";
import { getCatalogBanksForDisplay } from "@/lib/catalog";
import { getLandingManifests, paperPath, topicPath } from "@/lib/search-landing";
import { pastPaperSitemapPaths } from "@/lib/past-paper-pages";
import { PAST_PAPER_PAGES_UPDATED } from "@/lib/past-paper-seo";
import { notesPaths } from "@/lib/revision-notes";
import { predictedPaperSitemapPaths } from "@/lib/predicted-papers/catalog";
import { GRADE_THRESHOLDS } from "@/lib/grade-thresholds";
import { bankLastUpdated, lastUpdated } from "@/lib/updates";

const SITE_URL = "https://pastpaperprep.com";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const manifests = await getLandingManifests();
  const pastPapers = await pastPaperSitemapPaths();
  const hasALevel = getCatalogBanksForDisplay().some((bank) => bank.qualification === "Cambridge A Level");
  const hasCbse = getCatalogBanksForDisplay().some((bank) => bank.qualification === "CBSE");
  return [
    { url: SITE_URL },
    { url: `${SITE_URL}/pricing` },
    { url: `${SITE_URL}/articles` },
    { url: `${SITE_URL}/articles/ib-past-papers-mistakes-tutoring`, lastModified: "2026-09-26" },
    { url: `${SITE_URL}/faq` },
    { url: `${SITE_URL}/about` },
    { url: `${SITE_URL}/teachers` },
    { url: `${SITE_URL}/updates` },
    { url: `${SITE_URL}/cambridge-igcse` },
    { url: `${SITE_URL}/ib` },
    ...(hasALevel ? [{ url: `${SITE_URL}/cambridge-a-level` }] : []),
    ...(hasCbse ? [{ url: `${SITE_URL}/cbse` }] : []),
    ...ARTICLES.map(({ slug, updatedAt }) => ({
      url: `${SITE_URL}/articles/${slug}`,
      lastModified: updatedAt,
    })),
    // Banks and syllabus guides carry the same date as their JSON-LD dateModified: the newest changelog entry for the bank.
    ...getCatalogBanksForDisplay().map(({ slug }) => ({ url: `${SITE_URL}/banks/${slug}`, ...lastModified(bankLastUpdated(slug)) })),
    ...manifests.flatMap((manifest) => [
      { url: `${SITE_URL}/syllabus/${manifest.bankSlug}`, ...lastModified(bankLastUpdated(manifest.bankSlug)) },
      ...manifest.topics.map((topic) => ({ url: `${SITE_URL}${topicPath(manifest.bankSlug, topic)}` })),
      ...manifest.papers.map((paper) => ({ url: `${SITE_URL}${paperPath(manifest.bankSlug, paper)}` })),
    ]),
    ...pastPapers.map((path) => ({ url: `${SITE_URL}${path}`, lastModified: PAST_PAPER_PAGES_UPDATED })),
    { url: `${SITE_URL}/revision-notes` },
    // Notes carry the date of the newest changelog entry for their course (never the build date).
    ...notesPaths().map((path) => {
      const updated = lastUpdated([path.split("/").slice(0, 3).join("/")]);
      return { url: `${SITE_URL}${path}`, ...(updated ? { lastModified: updated } : {}) };
    }),
    ...predictedPaperSitemapPaths().map((path) => ({ url: `${SITE_URL}${path}` })),
    ...GRADE_THRESHOLDS.map(({ subjectSlug }) => ({ url: `${SITE_URL}/grade-thresholds/${subjectSlug}` })),
  ];
}

function lastModified(date: string | undefined): { lastModified?: string } {
  return date ? { lastModified: date } : {};
}
