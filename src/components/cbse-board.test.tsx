import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as llms } from "@/app/llms.txt/route";
import CbsePage, { generateMetadata } from "@/app/cbse/page";
import sitemap from "@/app/sitemap";
import { MarketingHome } from "@/components/MarketingHome";
import { SiteFooter } from "@/components/SiteFooter";
import { freeQuestionYears, questionYear } from "@/lib/access";
import { isCbseBank, isIGCSEReleaseBank } from "@/lib/banks";
import { BANK_CATALOG, getCatalogBank, getCatalogBanksForDisplay, getCatalogBillingBanks, getCatalogRuntimeBanks, isCatalogBankBillable, isCatalogBankEnabled } from "@/lib/catalog";
import { CBSE_BANKS, CBSE_SUBTOPICS, CBSE_TOPICS, cbseChapterOrder } from "@/lib/cbse";
import { defaultRouteSelection, deriveCourseRoute, matchesCourseRoute, parseRouteSelection, resolveCourseRoute, routeConfigFor } from "@/lib/course-route";
import { HELD_BANKS } from "@/lib/held-banks.mjs";
import { pdfSourceLabel } from "@/lib/pdf-labels";
import { formatPublicLabel } from "@/lib/presentation";
import { helperBoard, HELPER_BOARDS } from "@/lib/helper/config";
import { publicMetadataToQuestion, toPublicQuestionMetadata } from "@/lib/question-index";
import { normalizeBankQuestions } from "@/lib/questions";
import { QUALIFICATION_IDS, qualificationIdOfSlug, qualifiedBankTitle } from "@/lib/qualifications";
import { qualificationOfBank } from "@/lib/past-paper-catalog";
import { hubCopy, hubFaq, subjectSearchName } from "@/lib/past-paper-seo";
import { socialPreview } from "@/lib/seo";
import { subjectTerms } from "@/lib/site-search";
import { getControlledSubtopics, getSubtopicGroups, getTopicOptions } from "@/lib/taxonomy-router";
import { getBillingPlan, validateStripeConfig } from "@/lib/stripe-config";
import { getCustomBundlePlan } from "@/lib/custom-bundles";
import { getAvailableBanks, getBillingBanks } from "@/lib/banks";
import { courseToneForBank } from "@/components/CourseIcon";
import { subjectGroups } from "@/components/CourseCards";
import { cbsePaperPageRedirects } from "@/lib/cbse-paper-redirects.mjs";
import { buildLandingManifest } from "@/lib/search-landing";
import nextConfig from "../../next.config";

vi.mock("@/components/SmartSearch", () => ({ SmartSearch: () => null }));

const ROOT = process.cwd();
/** The dev-only held-bank preview: it shows held banks only, and none is held now. */
const PREVIEW = { NODE_ENV: "development", PASTPAPERPREP_PREVIEW_PENDING_BANKS: "true" };
/** Production: the shared release gate that serves every private-storage bank, CBSE included since its launch. */
const PRODUCTION = { NODE_ENV: "production", PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS: "true", PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED: "true" };
const liveEnv = () => { vi.stubEnv("PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS", "true"); vi.stubEnv("PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED", "true"); };
const PRODUCTS = CBSE_BANKS.map((slug) => `bank_${slug.replaceAll("-", "_")}`);

describe("CBSE board registration", () => {
  it("is the fourth board, after IGCSE, A Level and IB", () => {
    expect(QUALIFICATION_IDS).toEqual(["igcse", "a-level", "ib", "cbse"]);
    for (const slug of CBSE_BANKS) expect(qualificationIdOfSlug(slug)).toBe("cbse");
    expect(qualificationOfBank("cbse-12-physics")).toBe("cbse");
    expect(qualifiedBankTitle(getCatalogBank("cbse-10-maths")!)).toBe("CBSE Class 10 Mathematics");
  });

  it("registers eight live banks (wave 2's Class 12 Economics and Accountancy since 2026-11-29), each with its own product", () => {
    const cbse = BANK_CATALOG.filter((bank) => bank.qualification === "CBSE");
    expect(cbse.map((bank) => bank.slug)).toEqual([...CBSE_BANKS]);
    expect(cbse.map((bank) => bank.productId)).toEqual(PRODUCTS);
    expect(getCatalogBank("cbse-12-economics")).toMatchObject({ subject: "Economics", syllabusCode: "030", level: "Class 12" });
    expect(getCatalogBank("cbse-12-accountancy")).toMatchObject({ subject: "Accountancy", syllabusCode: "055", level: "Class 12" });
    expect(HELD_BANKS).toEqual([]);
    for (const bank of cbse) {
      expect("pendingStorage" in bank).toBe(false);
      expect(bank.bundleProductId).toBeUndefined();
      expect(HELD_BANKS).not.toContain(bank.slug);
      expect(isCbseBank(bank.slug)).toBe(true);
      expect(isIGCSEReleaseBank(bank.slug)).toBe(true);
    }
  });

  it("is served and sold under the shared release gate, in subject order, and hidden without it", () => {
    const order = ["cbse-10-maths", "cbse-12-maths", "cbse-10-science", "cbse-12-physics", "cbse-12-chemistry", "cbse-12-biology", "cbse-12-accountancy", "cbse-12-economics"];
    expect(getCatalogBanksForDisplay(PRODUCTION).filter((bank) => bank.qualification === "CBSE").map((bank) => bank.slug)).toEqual(order);
    expect(getCatalogBillingBanks(PRODUCTION).filter((bank) => bank.qualification === "CBSE").map((bank) => bank.slug)).toEqual(order);
    expect(getCatalogBanksForDisplay({}).some((bank) => bank.qualification === "CBSE")).toBe(false);
    // No bank is held, so the dev preview has no CBSE bank of its own to show.
    expect(getCatalogBanksForDisplay(PREVIEW).some((bank) => bank.qualification === "CBSE")).toBe(false);
  });

  it("names banks by class, the way CBSE students search", () => {
    expect(getCatalogRuntimeBanks(PRODUCTION).find((bank) => bank.slug === "cbse-12-maths")?.subject).toBe("Mathematics Class 12");
    expect(subjectSearchName(getCatalogBank("cbse-10-maths")!)).toBe("CBSE Class 10 Maths");
    expect(subjectTerms("CBSE Class 12 Physics", "Class 12 Physics", "Physics", "042", "Class 12", "CBSE")).toEqual(expect.arrayContaining(["cbse", "12th", "xii", "pyq"]));
    expect(hubCopy(10, "cbse").h1).toBe("CBSE past papers");
    expect(hubFaq("cbse").length).toBeGreaterThan(0);
  });

  it("puts every live CBSE bank on a subject card, Accountancy on its own in the business tone", () => {
    const live = getAvailableBanks(PRODUCTION);
    const carded = subjectGroups(live).flatMap((group) => group.banks.map((bank) => bank.slug));
    expect(carded).toHaveLength(live.length);
    for (const slug of CBSE_BANKS) expect(carded, slug).toContain(slug);
    const accountancy = subjectGroups(live).find((group) => group.name === "Accountancy")!;
    expect(accountancy).toMatchObject({ tone: "economics" });
    expect(accountancy.banks.map((bank) => bank.slug)).toEqual(["cbse-12-accountancy"]);
    expect(courseToneForBank(getCatalogBank("cbse-12-accountancy")!)).toBe("economics");
  });

  it("gives CBSE pages their own A1 link preview, without another board's video", () => {
    const preview = socialPreview("CBSE");
    expect(preview.images[0].url).toBe("/social/do-better-cbse.png");
    expect("videos" in preview).toBe(false);
    expect(readFileSync(join(ROOT, "public/social/do-better-cbse.png")).length).toBeGreaterThan(0);
  });

  it("frees the 2023 papers and reads the year from CBSE question ids", () => {
    for (const slug of CBSE_BANKS) expect(freeQuestionYears(slug)).toEqual([2023]);
    expect(questionYear("cbse-12-physics-2024-main-55-1-1-q3")).toBe(2024);
    expect(questionYear("cbse-10-maths-2023-compartment-30-1-1-q12")).toBe(2023);
    // The ingestion toolkit's id form.
    expect(questionYear("cbse12p-2025-m-111-q5-or")).toBe(2025);
    expect(questionYear("cbse10m-2023-c-30-1-1-q2")).toBe(2023);
  });

  it("keeps orbital block names lowercase on cards and in the picker", () => {
    expect(formatPublicLabel("d- and f-Block Elements")).toBe("d- and f-Block Elements");
    expect(formatPublicLabel("amines")).toBe("Amines");
  });

  it("cites a CBSE question by its set on worksheets", () => {
    expect(pdfSourceLabel({ id: "cbse-12-physics-2024-main-55-1-1-q12", bankSlug: "cbse-12-physics", year: 2024, session: "Main", paper: 1, component: "55/1/1", number: 12 }))
      .toBe("2024 Main · Set 55/1/1 · Q12");
  });

  it("keeps the AI helper off for CBSE until launch", () => {
    expect(helperBoard("cbse-10-science")).toBe("cbse");
    expect(HELPER_BOARDS.cbse).toBe(false);
  });
});

describe("CBSE Class 10 Maths levels", () => {
  it("offers Standard, Basic and All, opening on Standard", () => {
    const config = routeConfigFor("cbse-10-maths")!;
    expect(config.options.map((option) => option.label)).toEqual(["Standard", "Basic"]);
    expect(config.showAll).toBe(true);
    expect(config.scopesTopics).toBe(false);
    expect(defaultRouteSelection("cbse-10-maths")).toBe("standard");
    expect(parseRouteSelection("cbse-10-maths", "all")).toBe("all");
    expect(parseRouteSelection("cbse-10-maths", "core")).toBeUndefined();
    for (const slug of CBSE_BANKS.filter((slug) => slug !== "cbse-10-maths" && slug !== "cbse-10-science" && !WAVE_2.includes(slug))) expect(routeConfigFor(slug)).toBeUndefined();
  });

  it("puts paper 1 under Standard, paper 2 under Basic, and a question set in both under both", () => {
    expect(deriveCourseRoute("cbse-10-maths", 1)).toBe("standard");
    expect(deriveCourseRoute("cbse-10-maths", 2)).toBe("basic");
    const shared = resolveCourseRoute("cbse-10-maths", 1, "both");
    expect(shared).toBe("both");
    expect(matchesCourseRoute(shared, "basic") && matchesCourseRoute(shared, "standard")).toBe(true);
    // A bank without routes ignores the declaration.
    expect(resolveCourseRoute("cbse-12-physics", 1, "both")).toBe("");
  });

  it("carries a declared shared route through normalization and the public index, and nothing for other rows", () => {
    const [standard, shared] = normalizeBankQuestions("cbse-10-maths", [
      { id: "cbse-10-maths-2024-main-30-1-1-q1", number: 1, paper: 1, year: 2024, session: "Main", primaryTopic: "Real Numbers" },
      { id: "cbse-10-maths-2024-main-30-1-1-q2", number: 2, paper: 1, year: 2024, session: "Main", primaryTopic: "Polynomials", syllabusRoute: "both" },
    ]);
    expect(standard.syllabusRoute).toBe("standard");
    expect(shared.syllabusRoute).toBe("both");
    expect("syllabusRoute" in toPublicQuestionMetadata(standard)).toBe(false);
    const metadata = toPublicQuestionMetadata(shared);
    expect(metadata.syllabusRoute).toBe("both");
    expect(publicMetadataToQuestion(metadata, "cbse-10-maths").syllabusRoute).toBe("both");
    expect(publicMetadataToQuestion(toPublicQuestionMetadata(standard), "cbse-10-maths").syllabusRoute).toBe("standard");
  });
});

describe("CBSE chapters", () => {
  it("lists each bank's chapters once, in curriculum order", () => {
    for (const slug of CBSE_BANKS) {
      const chapters = cbseChapterOrder(slug);
      expect(new Set(chapters).size).toBe(chapters.length);
      expect(CBSE_TOPICS[slug].every((unit) => unit.chapters.length > 0)).toBe(true);
    }
    expect(cbseChapterOrder("cbse-10-maths")).toHaveLength(15);
    expect(cbseChapterOrder("cbse-12-physics")).toHaveLength(14);
  });

  it("orders the topic picker by chapter, with named earlier-syllabus topics after", () => {
    const questions = normalizeBankQuestions("cbse-12-physics", [
      { id: "cbse-12-physics-2024-main-55-1-1-q1", number: 1, paper: 1, year: 2024, session: "Main", primaryTopic: "Wave Optics" },
      { id: "cbse-12-physics-2023-main-55-1-1-q2", number: 2, paper: 1, year: 2023, session: "Main", primaryTopic: "Communication Systems (earlier syllabus)" },
      { id: "cbse-12-physics-2024-main-55-1-1-q3", number: 3, paper: 1, year: 2024, session: "Main", primaryTopic: "Electric Charges and Fields" },
    ]);
    expect(getTopicOptions(questions)).toEqual(["Electric Charges and Fields", "Wave Optics", "Communication Systems (earlier syllabus)"]);
  });

  it("groups subtopics under their chapter, never under another board's default vocabulary", () => {
    const questions = normalizeBankQuestions("cbse-12-maths", [
      { id: "cbse-12-maths-2024-main-65-1-1-q1", number: 1, paper: 1, year: 2024, session: "Main", primaryTopic: "Matrices", subtopics: ["Invertible matrices"] },
      { id: "cbse-12-maths-2024-main-65-1-1-q2", number: 2, paper: 1, year: 2024, session: "Main", primaryTopic: "Integrals", subtopics: ["Integration by parts"] },
    ]);
    const integrals = CBSE_SUBTOPICS["cbse-12-maths"]!.Integrals;
    const groups = getSubtopicGroups(questions, ["Integrals"], []);
    expect(groups.relevant).toEqual(["Integration by parts"]);
    expect(groups.other).toEqual(["Invertible matrices"]);
    expect(getControlledSubtopics("cbse-12-maths", "Integrals")).toEqual(integrals);
  });

  it("pins Class 10 Science sections under their chapters, in NCERT order", () => {
    const sections = CBSE_SUBTOPICS["cbse-10-science"]!;
    expect(Object.keys(sections)).toEqual([...cbseChapterOrder("cbse-10-science")]);
    expect(Object.values(sections).flat()).toHaveLength(53);
    expect(getControlledSubtopics("cbse-10-science", "Chemical Reactions and Equations")[1]).toBe("Types of Chemical Reactions");
  });

  it("splits Class 10 Science into Biology, Chemistry and Physics tabs by chapter, opening on the whole paper", () => {
    const config = routeConfigFor("cbse-10-science")!;
    expect(config.options.map((option) => option.label)).toEqual(["Biology", "Chemistry", "Physics"]);
    expect(config.scopesTopics).toBe(true);
    expect(defaultRouteSelection("cbse-10-science")).toBe("all");
    expect(config.options.flatMap((option) => option.topics ?? []).sort()).toEqual([...cbseChapterOrder("cbse-10-science")].sort());
    const [electricity, environment] = normalizeBankQuestions("cbse-10-science", [
      { id: "cbse-10-science-2024-main-31-1-1-q1", number: 1, paper: 1, year: 2024, session: "Main", primaryTopic: "Electricity" },
      { id: "cbse-10-science-2024-main-31-1-1-q2", number: 2, paper: 1, year: 2024, session: "Main", primaryTopic: "Our Environment" },
    ]);
    expect([electricity.syllabusRoute, environment.syllabusRoute]).toEqual(["physics", "biology"]);
    expect(publicMetadataToQuestion(toPublicQuestionMetadata(electricity), "cbse-10-science").syllabusRoute).toBe("physics");
    expect(matchesCourseRoute(electricity.syllabusRoute, "biology")).toBe(false);
  });
});

describe("CBSE surfaces without the release gate", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("adds nothing to llms.txt, the footer, the home page or the sitemap", async () => {
    expect(await (await llms()).text()).not.toMatch(/CBSE|Class 1[02]/);
    render(<SiteFooter />);
    expect(screen.queryByText(/CBSE/)).not.toBeInTheDocument();
    expect((await sitemap()).some((entry) => /cbse/.test(entry.url))).toBe(false);
    render(<MarketingHome />);
    expect(screen.queryByRole("tab", { name: "CBSE" })).not.toBeInTheDocument();
  });

  it("returns 404 from the hub, with no CBSE title or canonical", () => {
    expect(() => CbsePage()).toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    expect(generateMetadata()).toEqual({});
  });
});

describe("CBSE surfaces once live (release gate on)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("adds a CBSE tab last on the home page", () => {
    liveEnv();
    render(<MarketingHome environment={PRODUCTION} />);
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent).at(-1)).toBe("CBSE");
    expect(screen.getByText(/IB and CBSE past-paper questions/)).toBeInTheDocument();
  });

  it("adds a footer group, a hub link, an llms.txt section and the hub to the sitemap", async () => {
    liveEnv();
    render(<SiteFooter />);
    expect(screen.getByRole("heading", { name: "CBSE" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "CBSE Class 12 Physics" })).toHaveAttribute("href", "/banks/cbse-12-physics");
    expect(screen.getByRole("link", { name: "CBSE hub" })).toHaveAttribute("href", "/cbse");
    expect(await (await llms()).text()).toContain("## CBSE question banks");
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls).toContain("https://pastpaperprep.com/cbse");
    expect(urls).toContain("https://pastpaperprep.com/banks/cbse-12-physics");
    expect(urls.filter((url) => /\/banks\/cbse-[^/]+\/papers\//.test(url))).toEqual([]);
    expect(generateMetadata().alternates?.canonical).toBe("/cbse");
  });
});

describe("CBSE has no \"Paper N\" pages", () => {
  it("builds no paper landing pages for any CBSE bank, so the sitemap and the paper route list none", () => {
    for (const slug of CBSE_BANKS) {
      const questions = normalizeBankQuestions(slug, JSON.parse(readFileSync(join(ROOT, "src/data/production", `${slug}.json`), "utf8")).questions);
      // A held bank whose runtime hasn't landed (Accountancy's placeholder) has nothing to build yet.
      if (!questions.length) continue;
      const manifest = buildLandingManifest(slug, questions);
      expect(manifest.papers, slug).toEqual([]);
      expect(manifest.topics.length, slug).toBeGreaterThan(0);
    }
    // A bank with real papers keeps them.
    expect(buildLandingManifest("a-level-physics-9702", normalizeBankQuestions("a-level-physics-9702", JSON.parse(readFileSync(join(ROOT, "src/data/production/a-level-physics-9702.json"), "utf8")).questions)).papers.length).toBeGreaterThan(1);
  });

  it("redirects the old paper URLs permanently: the bank page, or Class 10 Maths' Standard / Basic tab", async () => {
    expect(cbsePaperPageRedirects()).toEqual([
      { source: "/banks/cbse-10-maths/papers/paper-1", destination: "/banks/cbse-10-maths?route=standard", permanent: true },
      { source: "/banks/cbse-10-maths/papers/paper-2", destination: "/banks/cbse-10-maths?route=basic", permanent: true },
      ...["cbse-10-science", "cbse-12-physics", "cbse-12-chemistry", "cbse-12-maths", "cbse-12-biology", "cbse-12-economics"].map((slug) => ({ source: `/banks/${slug}/papers/paper-1`, destination: `/banks/${slug}`, permanent: true })),
      { source: "/banks/cbse-12-accountancy/papers/paper-1", destination: "/banks/cbse-12-accountancy?route=afs", permanent: true },
      { source: "/banks/cbse-12-accountancy/papers/paper-2", destination: "/banks/cbse-12-accountancy?route=ca", permanent: true },
    ]);
    // withPostHogConfig wraps the config in a phase function (as in src/security-headers.test.ts).
    const config = typeof nextConfig === "function" ? await (nextConfig as (phase: string, options: object) => Promise<{ redirects: () => Promise<unknown[]> }>)("phase-production-server", { defaultConfig: {} }) : nextConfig as unknown as { redirects: () => Promise<unknown[]> };
    // Under the release gate: every live CBSE bank's paper URLs redirect (a held bank's never would: see the predicate below).
    vi.stubEnv("PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS", "true");
    vi.stubEnv("PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED", "true");
    try {
      const redirects = await config.redirects() as { source: string }[];
      for (const rule of cbsePaperPageRedirects()) expect(redirects).toContainEqual(rule);
    } finally { vi.unstubAllEnvs(); }
    // Without it no CBSE bank page is built, so none redirects.
    vi.stubEnv("PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS", "");
    vi.stubEnv("PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED", "");
    try {
      expect((await config.redirects() as { source: string }[]).filter((rule) => rule.source.startsWith("/banks/cbse-"))).toEqual([]);
    } finally { vi.unstubAllEnvs(); }
    expect(cbsePaperPageRedirects((slug) => slug === "cbse-12-physics")).toEqual([{ source: "/banks/cbse-12-physics/papers/paper-1", destination: "/banks/cbse-12-physics", permanent: true }]);
  });
});

describe("CBSE billing", () => {
  const stripeConfig = validateStripeConfig({
    NEXT_PUBLIC_SITE_URL: "https://pastpaperprep.com", STRIPE_SECRET_KEY: "sk_test_example", STRIPE_WEBHOOK_SECRET: "whsec_example",
    STRIPE_FOUNDING_MONTHLY_PRICE_ID: "price_founding_monthly", STRIPE_FOUNDING_ANNUAL_PRICE_ID: "price_founding_annual",
    STRIPE_CUSTOM_MONTHLY_PRICE_ID: "price_custom_monthly", STRIPE_CUSTOM_ANNUAL_PRICE_ID: "price_custom_annual",
    STRIPE_SINGLE_MONTHLY_PRICE_ID: "price_single_monthly", STRIPE_SINGLE_ANNUAL_PRICE_ID: "price_single_annual",
    STRIPE_PAIR_MONTHLY_PRICE_ID: "price_pair_monthly", STRIPE_PAIR_ANNUAL_PRICE_ID: "price_pair_annual",
    STRIPE_ALL_MONTHLY_PRICE_ID: "price_all_monthly", STRIPE_ALL_ANNUAL_PRICE_ID: "price_all_annual",
  });
  it("sells each bank alone and in Build Your Plan under the release gate, and nothing without it", () => {
    for (const product of PRODUCTS) for (const interval of ["monthly", "annual"] as const) {
      expect(getBillingPlan(product, interval, stripeConfig, undefined, PRODUCTION)).toMatchObject({ priceId: `price_single_${interval}` });
      expect(() => getBillingPlan(product, interval, stripeConfig, undefined, { NODE_ENV: "production" })).toThrow("Bank is not available for checkout");
    }
    for (const slug of CBSE_BANKS) {
      expect(getCustomBundlePlan("monthly", [slug, "igcse"], stripeConfig, PRODUCTION)).toMatchObject({ productId: "bundle_custom", quantity: 2 });
      expect(() => getCustomBundlePlan("monthly", [slug, "igcse"], stripeConfig, { NODE_ENV: "production" })).toThrow("Bank is not available for checkout");
    }
    expect(getBillingBanks(PRODUCTION).filter((bank) => isCbseBank(bank.slug))).toHaveLength(8);
  });

  it("would never sell a held bank, even where the dev preview shows it", () => {
    const held = { ...getCatalogBank("cbse-12-physics")!, pendingStorage: true } as const;
    for (const environment of [PREVIEW, PRODUCTION, { ...PRODUCTION, ...PREVIEW }]) expect(isCatalogBankBillable(held, environment)).toBe(false);
    expect(isCatalogBankEnabled(held, PREVIEW)).toBe(true);
  });
});

/** The objects the CBSE product migrations rewrite: product, slug and price lists and the billing functions. */
const CARRIED_OBJECTS = /products_known_id|is_valid_custom_bank_ids|confirm_billing_checkout|confirm_addon_billing_checkout|apply_stripe_subscription_event|stripe_price_catalog_product_id_check|saved_questions_bank|attempts_bank|stripe_subscriptions_product/;
const WAVE_2 = ["cbse-12-economics", "cbse-12-accountancy"];
const WAVE_1 = CBSE_BANKS.filter((slug) => !WAVE_2.includes(slug));
const WAVE_1_PRODUCTS = WAVE_1.map((slug) => `bank_${slug.replaceAll("-", "_")}`);

describe("CBSE products migration", () => {
  const name = "20261128010000_cbse_banks_release.sql";
  const migrations = readdirSync(join(ROOT, "supabase/migrations")).sort();
  const migration = readFileSync(join(ROOT, "supabase/migrations", name), "utf8");

  it("is the latest definition of every product list and billing function it carries, and has no Stripe id", () => {
    // Later migrations (e.g. 20261128100000_subscription_end_reminders) may exist. One that redefines an object this one
    // rewrites must carry every CBSE id forward (20261129000000_cbse_commerce_banks does), or it would drop them.
    const later = migrations.slice(migrations.indexOf(name) + 1);
    expect(migrations).toContain(name);
    for (const file of later) {
      const sql = readFileSync(join(ROOT, "supabase/migrations", file), "utf8");
      if (!CARRIED_OBJECTS.test(sql)) continue;
      for (const id of [...PRODUCTS, ...WAVE_1]) expect(sql, `${file} drops ${id}`).toContain(`'${id}'`);
    }
    expect(migration.startsWith("begin;")).toBe(true);
    expect(migration.trimEnd().endsWith("commit;")).toBe(true);
    expect(migration).toContain("where source.product_id = 'bank_igcse'");
    expect(migration).toContain("NOT APPLIED");
    expect(migration).not.toMatch(/'price_[A-Za-z0-9_]{6,}'/);
    expect(migration).not.toMatch(/bundle_cbse/);
    for (const product of WAVE_1_PRODUCTS) expect(migration.match(new RegExp(`'${product}'`, "g"))?.length).toBe(8);
    for (const slug of WAVE_1) expect(migration.match(new RegExp(`'${slug}'`, "g"))?.length).toBe(3);
  });

  it("carries every earlier bank and product forward", () => {
    const previous = readFileSync(join(ROOT, "supabase/migrations/20261123000000_ib_business_management_release.sql"), "utf8");
    const ids = (sql: string) => new Set(sql.match(/'(?:bank|bundle)_[a-z0-9_]+'|'(?:igcse|ib|a-level)[a-z0-9-]*'/g));
    for (const id of ids(previous)) expect(migration).toContain(id);
    expect(migration.match(/'bank_ib_business_management_sl'/g)?.length).toBe(6);
  });
});

describe("CBSE wave-2 products migration (Class 12 Economics and Accountancy)", () => {
  const name = "20261129000000_cbse_commerce_banks.sql";
  const migrations = readdirSync(join(ROOT, "supabase/migrations")).sort();
  const migration = readFileSync(join(ROOT, "supabase/migrations", name), "utf8");
  const previous = readFileSync(join(ROOT, "supabase/migrations/20261128010000_cbse_banks_release.sql"), "utf8");

  it("is the latest definition of every object it rewrites, inserts only the new products and has no Stripe id", () => {
    for (const file of migrations.slice(migrations.indexOf(name) + 1)) expect(readFileSync(join(ROOT, "supabase/migrations", file), "utf8")).not.toMatch(CARRIED_OBJECTS);
    expect(migrations.indexOf(name)).toBeGreaterThan(migrations.indexOf("20261128100000_subscription_end_reminders.sql"));
    expect(migration.startsWith("begin;")).toBe(true);
    expect(migration.trimEnd().endsWith("commit;")).toBe(true);
    expect(migration).toContain("NOT APPLIED");
    expect(migration).toContain("where source.product_id = 'bank_igcse'");
    expect(migration).not.toMatch(/'price_[A-Za-z0-9_]{6,}'/);
    expect(migration).toContain("insert into public.products (id, name, active) values\n  ('bank_cbse_12_economics', 'CBSE Class 12 Economics', true),\n  ('bank_cbse_12_accountancy', 'CBSE Class 12 Accountancy', true)\non conflict");
    expect(migration).toContain("cross join (values ('bank_cbse_12_economics'), ('bank_cbse_12_accountancy')) as target(product_id)");
    // In every list beside Biology, as often as Biology appears in the wave-1 migration.
    for (const product of ["bank_cbse_12_economics", "bank_cbse_12_accountancy"]) expect(migration.match(new RegExp(`'${product}'`, "g"))?.length, product).toBe(previous.match(/'bank_cbse_12_biology'/g)?.length);
    for (const slug of ["cbse-12-economics", "cbse-12-accountancy"]) expect(migration.match(new RegExp(`'${slug}'`, "g"))?.length, slug).toBe(3);
  });

  it("carries every earlier bank, product and slug forward", () => {
    const ids = (sql: string) => new Set(sql.match(/'(?:bank|bundle)_[a-z0-9_]+'|'(?:igcse|ib|a-level|cbse)[a-z0-9-]*'/g));
    for (const id of ids(previous)) expect(migration).toContain(id);
    // The six wave-1 products stay in every list (only their insert rows are not repeated).
    for (const product of WAVE_1_PRODUCTS) expect(migration.match(new RegExp(`'${product}'`, "g"))?.length).toBe(6);
  });
});
