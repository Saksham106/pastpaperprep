import { afterEach, describe, expect, it, vi } from "vitest";
import { CBSE_BANKS } from "@/lib/cbse";
import { HELD_BANKS } from "@/lib/held-banks.mjs";
import { getCatalogBank } from "@/lib/catalog";
import { assessmentGuideFor } from "@/lib/assessment-guides";

// CBSE students search "previous year questions", "PYQ", "chapter wise" and "marking scheme" (Bing India and Google
// autocomplete, 2026-11-28), never "topical past papers". These pages must use their words, not Cambridge's.
const live = () => { vi.stubEnv("PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS", "true"); vi.stubEnv("PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED", "true"); };
const text = (meta: { title?: unknown; description?: unknown }) => JSON.stringify([meta.title, meta.description]);

describe("CBSE search metadata", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("gives every CBSE bank a CBSE assessment guide, never the IB science one", () => {
    for (const slug of CBSE_BANKS) {
      const guide = assessmentGuideFor(getCatalogBank(slug)!);
      expect(guide.version, slug).toBe("2026-27 curriculum");
      expect(JSON.stringify(guide), slug).not.toMatch(/Paper 1A|Paper 1B|Check the current official guide/);
    }
  });

  it("titles bank, chapter and syllabus pages with previous year questions, not topical past papers", async () => {
    live();
    const bankPage = await import("@/app/banks/[slug]/page");
    const topicPage = await import("@/app/banks/[slug]/topics/[topicSlug]/page");
    const syllabusPage = await import("@/app/syllabus/[bankSlug]/page");
    const { getLandingManifest } = await import("@/lib/search-landing");
    // Held banks have no pages yet (a held bank's metadata is empty until it is switched on).
    for (const slug of CBSE_BANKS.filter((bank) => !HELD_BANKS.includes(bank))) {
      const bank = await bankPage.generateMetadata({ params: Promise.resolve({ slug }) });
      expect(text(bank), slug).toMatch(/Previous Year Questions|PYQ/);
      expect(String(bank.description), slug).toContain("marking scheme");
      const topic = (await getLandingManifest(slug)).topics[0];
      const topicMeta = await topicPage.generateMetadata({ params: Promise.resolve({ slug, topicSlug: topic.slug }) });
      expect(text(topicMeta), slug).toMatch(/previous year questions|PYQ/i);
      const syllabus = await syllabusPage.generateMetadata({ params: Promise.resolve({ bankSlug: slug }) });
      expect(text(syllabus), slug).toContain("2026-27");
      for (const meta of [bank, topicMeta, syllabus]) {
        expect(text(meta), slug).not.toMatch(/topical|past[- ]paper|first assessment/i);
        expect(String(meta.description ?? "").length, slug).toBeLessThanOrEqual(160);
      }
    }
  }, 60000);
});
