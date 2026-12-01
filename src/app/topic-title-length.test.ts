import { afterEach, describe, expect, it, vi } from "vitest";

// Long topic labels ("Reconstitution of a Partnership Firm: Admission of a Partner", "Unit 1: Introduction to business
// management") used to push title tags past 60 characters, where search results cut them.
describe("topic page title tags", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("keeps every shown topic page title within 60 characters", async () => {
    // Release gates on, as in production, so the CBSE and other released banks are checked too.
    vi.stubEnv("PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS", "true");
    vi.stubEnv("PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED", "true");
    vi.resetModules();
    const { getCatalogBanksForDisplay } = await import("@/lib/catalog");
    const topicPage = await import("@/app/banks/[slug]/topics/[topicSlug]/page");
    const { getLandingManifest } = await import("@/lib/search-landing");
    const long: string[] = [];
    for (const bank of getCatalogBanksForDisplay()) {
      for (const topic of (await getLandingManifest(bank.slug)).topics) {
        const meta = await topicPage.generateMetadata({ params: Promise.resolve({ slug: bank.slug, topicSlug: topic.slug }) });
        const title = typeof meta.title === "string" ? `${meta.title} | PastPaperPrep` : (meta.title as { absolute: string }).absolute;
        if (title.length > 60) long.push(`${title.length} ${title}`);
      }
    }
    expect(long).toEqual([]);
  }, 60_000);
});
