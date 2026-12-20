import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import hlRuntime from "@/data/production/ib-ess-hl.json";
import slRuntime from "@/data/production/ib-ess-sl.json";
import hlIndex from "@/data/private-index/ib-ess-hl.json";
import slIndex from "@/data/private-index/ib-ess-sl.json";
import taxonomy from "@/data/ib-ess-taxonomy.json";
import { BANK_CATALOG, getCatalogBank, getCatalogBanksForDisplay, getCatalogBillingBanks, isCatalogBankEnabled } from "@/lib/catalog";
import { getAvailableBanks, getBank, IGCSE_RELEASE_BANK_CATALOG, isIGCSEReleaseBank, isPrivateBankIndexEnabled } from "@/lib/banks";
import { BANK_PRODUCTS, bankEntryHref, hasBankAccess, hasFreeTier, isPreviewQuestion, questionYear } from "@/lib/access";
import { normalizeEntitlements } from "@/lib/entitlements";
import { getBillingPlan, isStripePriceAllowedForProduct, validateStripeConfig } from "@/lib/stripe-config";
import { PRIVATE_RUNTIME_OBJECT_PREFIXES } from "@/lib/private-runtime-mapping";
import { getControlledSubtopics, getSubtopicGroups, getTopicOptions } from "@/lib/taxonomy-router";
import { normalizeBankQuestions } from "@/lib/questions";
import { questionPrintings } from "@/lib/question-filter";
import { qualificationOfBank, SUBJECT_SLUGS } from "@/lib/past-paper-catalog";
import { courseToneForBank } from "@/components/CourseIcon";
import { inferredPdfDpiForBank } from "@/lib/pdf-export";
import { pdfSourceLabel } from "@/lib/pdf-labels";
import { createPublicBankIndex, publicMetadataToQuestion, type PublicQuestionMetadata } from "@/lib/question-index";
import { filterQuestions } from "@/lib/question-filter";
import { metadataFromRaw } from "../../scripts/generate-bank-index.mjs";

const ROOT = process.cwd();
const sha = (value: unknown) => createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex");

type RuntimeQuestion = {
  id: string; paperId: string; bankSlug: string; level: string; paper: number; section?: string; number: number; year: number; session: string; zone: string; timezone: string;
  alsoIn?: Array<{ year: number; session: string; zone: string; paper: number }>;
  component: string; marks: number; maxMarks: number; syllabusScope: string | null; courseEra: string;
  primaryTopic: string; primaryTopicId: string; secondaryTopics: string[]; subtopics: string[]; officialCodeRefs: string[];
  stimulusId?: string; stimulusImageCount?: number; stimulusKey?: string; markbandId?: string; accessibleText: string; searchSourceText?: string;
  questionImages: string[]; markschemeImages: string[]; questionImageHashes: string[]; markschemeImageHashes: string[]; officialMarkscheme: { images: string[] };
  classificationProvenance: { primaryCode: string; secondaryCodes: string[] };
  sourceQuestionUrl: string; sourceMarkSchemeUrl: string; sourceResourceBookletUrl?: string; publicationStatus: string; classificationReviewStatus: string; rightsStatus: string;
};
type Runtime = {
  years: string; paperCount: number; questionCount: number; assetVerification: string; releaseStatus: string; publicationStatus: string;
  taxonomy: { sha256: string }; questions: RuntimeQuestion[]; runtimeArtifact: Record<string, unknown>;
};
type Section = { id: string; code: string; label: string; era: string; official: boolean; scope: string; banks: string[] };
type Tree = { topics: Array<{ id: string; label: string; era: string; official: boolean; banks: string[]; sections: Section[] }> };

const tree = taxonomy as unknown as Tree;
const RELEASE_ON = { NODE_ENV: "production", PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS: "true", PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED: "true" };
const RELEASE_OFF = { NODE_ENV: "production", PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS: "false", PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED: "false" };
/** Undo exactly what `generate-igcse-release.mjs --finalize` writes; the result must be the pinned candidate. */
function reconstructCandidate(finalized: Runtime): Runtime {
  const candidate = JSON.parse(JSON.stringify(finalized)) as Runtime;
  for (const question of candidate.questions) {
    question.publicationStatus = "authorized_production_candidate";
    question.classificationReviewStatus = "candidate_not_approved";
  }
  candidate.releaseStatus = "authorized_production_candidate";
  candidate.publicationStatus = "authorized_production_candidate";
  candidate.assetVerification = "pending_upload";
  const meta = candidate.runtimeArtifact;
  meta.assetVerification = "pending_upload";
  meta.publicationStatus = "authorized_production_candidate";
  meta.assetManifestSha256 = null;
  meta.storageReceiptSha256 = null;
  delete meta.storageState;
  delete meta.finalizedContentSha256;
  meta.runtimeSha256 = null;
  meta.runtimeSha256 = sha(candidate);
  return candidate;
}
const FREE_YEARS = [2019, 2020];
const NEW_TOPICS = [
  "Topic 1: Foundation", "Topic 2: Ecology", "Topic 3: Biodiversity and conservation", "Topic 4: Water", "Topic 5: Land",
  "Topic 6: Atmosphere and climate change", "Topic 7: Natural resources", "Topic 8: Human populations and urban systems", "HL lenses",
];
const EARLIER_TOPICS = [
  "Foundations of environmental systems and societies (earlier syllabus)", "Ecosystems and ecology (earlier syllabus)",
  "Biodiversity and conservation (earlier syllabus)", "Water and aquatic food production systems and societies (earlier syllabus)",
  "Soil systems and terrestrial food production systems and societies (earlier syllabus)", "Atmospheric systems and societies (earlier syllabus)",
  "Climate change and energy production (earlier syllabus)", "Human systems and resource use (earlier syllabus)",
];

const BANKS = [
  {
    slug: "ib-ess-hl", product: "bank_ib_ess_hl", level: "HL", title: "IB Environmental Systems and Societies Higher Level", shortName: "ESS HL",
    rows: 380, papers: 50, sectionsShown: 34, freeQuestions: 49, freeObjects: 177, stimulusObjects: 321, markbandObjects: 3, objects: 1517,
    papersByNumber: { 1: 198, 2: 182 }, hlOnly: 54, repeated: 9,
    topics: ["Topic 1: Foundation", "Topic 2: Ecology", "Topic 3: Biodiversity and conservation", "Topic 4: Water", "Topic 5: Land", "Topic 6: Atmosphere and climate change", "Topic 7: Natural resources", "Topic 8: Human populations and urban systems", "HL lenses", "Foundations of environmental systems and societies (earlier syllabus)", "Biodiversity and conservation (earlier syllabus)", "Atmospheric systems and societies (earlier syllabus)", "Human systems and resource use (earlier syllabus)"],
    runtime_sha: "c1924577e9f04be65fc428b44b0c3e41a6b90105732fd3d6b5e1e9813fb24011",
    candidate: "bd4a8e382231295b7046b39c472b9010f3504ada89d7671315296544677ba7fb", prefix: "ib-ess-hl/releases/full380-v1-bd4a8e382231",
    runtime: hlRuntime as unknown as Runtime, index: hlIndex,
  },
  {
    slug: "ib-ess-sl", product: "bank_ib_ess_sl", level: "SL", title: "IB Environmental Systems and Societies Standard Level", shortName: "ESS SL",
    rows: 326, papers: 44, sectionsShown: 31, freeQuestions: 49, freeObjects: 177, stimulusObjects: 258, markbandObjects: 2, objects: 1263,
    papersByNumber: { 1: 166, 2: 160 }, hlOnly: 0, repeated: 9,
    topics: ["Topic 1: Foundation", "Topic 2: Ecology", "Topic 3: Biodiversity and conservation", "Topic 4: Water", "Topic 5: Land", "Topic 6: Atmosphere and climate change", "Topic 7: Natural resources", "Topic 8: Human populations and urban systems", "Foundations of environmental systems and societies (earlier syllabus)", "Biodiversity and conservation (earlier syllabus)", "Atmospheric systems and societies (earlier syllabus)", "Human systems and resource use (earlier syllabus)"],
    runtime_sha: "80c1a640f26853cd36ff5ccfee9c2f3aa3a26b29971091a77d41f1adb0dfea2c",
    candidate: "2324bc911b7eb81296b1adf42363afa2cca87f655ed0fc3c3b1ebefa6450395e", prefix: "ib-ess-sl/releases/full326-v1-2324bc911b7e",
    runtime: slRuntime as unknown as Runtime, index: slIndex,
  },
] as const;

const entitlement = (product_id: string, selected_bank_ids?: string[]) => normalizeEntitlements([{ product_id, status: "active", starts_at: "2026-01-01T00:00:00Z", expires_at: null, ...(selected_bank_ids ? { selected_bank_ids } : {}) }]);
const sectionTopic = new Map(tree.topics.flatMap((topic) => topic.sections.map((section) => [section.label, topic] as const)));
const sectionByCode = new Map(tree.topics.flatMap((topic) => topic.sections.map((section) => [section.code, section] as const)));
const usedSections = (runtime: Runtime) => new Set(runtime.questions.flatMap((question) => question.subtopics));
const refs = (runtime: Runtime) => runtime.questions.flatMap((question) => [...question.questionImages, ...question.markschemeImages]);

describe.each(BANKS)("IB ESS $level release", (bank) => {
  const production = bank.runtime;

  it("is a gated, paid IB catalog bank with its exact identity and no pair bundle", () => {
    expect(BANK_CATALOG.filter((entry) => entry.slug === bank.slug)).toHaveLength(1);
    const entry = getCatalogBank(bank.slug)!;
    expect(entry).toMatchObject({
      qualification: "IB Diploma", subject: "Environmental Systems and Societies", syllabusCode: "ESS", title: bank.title, shortName: bank.shortName, level: bank.level,
      questionCount: bank.rows, paperCount: bank.papers, years: "2019-2026", access: "paid-bank", productId: bank.product, release: "gated", delivery: "hosted",
    });
    expect(entry.bundleProductId).toBeUndefined();
    expect(BANK_PRODUCTS[bank.slug]).toBe(bank.product);
    expect(isIGCSEReleaseBank(bank.slug)).toBe(true);
    expect(qualificationOfBank(bank.slug)).toBe("ib");
    expect(SUBJECT_SLUGS[bank.slug]).toBe(bank.slug);
    expect(IGCSE_RELEASE_BANK_CATALOG.some((item) => item.slug === bank.slug)).toBe(false);
    expect(courseToneForBank({ subject: "Environmental Systems and Societies" })).toBe("environment");
    expect(inferredPdfDpiForBank(bank.slug)).toBe(108);
  });

  it("is launched: shown and sellable with the shared release gates on, hidden with them off", () => {
    expect("pendingStorage" in getCatalogBank(bank.slug)!).toBe(false);
    expect(isCatalogBankEnabled(getCatalogBank(bank.slug)!, RELEASE_ON)).toBe(true);
    expect(getCatalogBanksForDisplay(RELEASE_ON).some((entry) => entry.slug === bank.slug)).toBe(true);
    expect(getAvailableBanks(RELEASE_ON).some((entry) => entry.slug === bank.slug)).toBe(true);
    expect(getBank(bank.slug, RELEASE_ON)).toBeDefined();
    expect(isPrivateBankIndexEnabled(bank.slug, RELEASE_ON)).toBe(true);
    expect(getCatalogBillingBanks(RELEASE_ON).some((entry) => entry.slug === bank.slug)).toBe(true);
    expect(getAvailableBanks(RELEASE_OFF).some((entry) => entry.slug === bank.slug)).toBe(false);
    expect(getCatalogBillingBanks(RELEASE_OFF).some((entry) => entry.slug === bank.slug)).toBe(false);
  });

  it("is sold at the generic single-bank price only while released, and reached by its own product, All Access, lifetime and a custom bundle", () => {
    const config = validateStripeConfig({
      NEXT_PUBLIC_SITE_URL: "https://pastpaperprep.com", STRIPE_SECRET_KEY: "sk_test_example", STRIPE_WEBHOOK_SECRET: "whsec_example",
      STRIPE_FOUNDING_MONTHLY_PRICE_ID: "price_founding_monthly", STRIPE_FOUNDING_ANNUAL_PRICE_ID: "price_founding_annual",
      STRIPE_CUSTOM_MONTHLY_PRICE_ID: "price_custom_monthly", STRIPE_CUSTOM_ANNUAL_PRICE_ID: "price_custom_annual",
      STRIPE_SINGLE_MONTHLY_PRICE_ID: "price_single_monthly", STRIPE_SINGLE_ANNUAL_PRICE_ID: "price_single_annual",
      STRIPE_PAIR_MONTHLY_PRICE_ID: "price_pair_monthly", STRIPE_PAIR_ANNUAL_PRICE_ID: "price_pair_annual",
      STRIPE_ALL_MONTHLY_PRICE_ID: "price_all_monthly", STRIPE_ALL_ANNUAL_PRICE_ID: "price_all_annual",
    });
    expect(getBillingPlan(bank.product, "monthly", config, undefined, RELEASE_ON)).toMatchObject({ priceId: "price_single_monthly" });
    expect(getBillingPlan(bank.product, "annual", config, undefined, RELEASE_ON)).toMatchObject({ priceId: "price_single_annual" });
    expect(() => getBillingPlan(bank.product, "monthly", config, undefined, RELEASE_OFF)).toThrow("Bank is not available for checkout");
    expect(isStripePriceAllowedForProduct(bank.product, config.singleMonthlyPriceId, config, "monthly")).toBe(true);
    expect(isStripePriceAllowedForProduct(bank.product, config.pairAnnualPriceId, config, "annual")).toBe(false);
    expect(hasBankAccess(bank.slug, entitlement(bank.product))).toBe(true);
    expect(hasBankAccess(bank.slug, entitlement("bundle_all"))).toBe(true);
    expect(hasBankAccess(bank.slug, entitlement("bundle_custom", [bank.slug, "ib-hl"]))).toBe(true);
    expect(hasBankAccess(bank.slug, entitlement("lifetime_all_access"))).toBe(true);
    for (const other of ["bundle_igcse", "bundle_ib_aa", "bundle_ib_biology", "bank_ib_business_management_hl", "bank_ib_economics_hl"]) expect(hasBankAccess(bank.slug, entitlement(other))).toBe(false);
  });

  it("opens 2019 and 2020 free (May 2019, Nov 2019, Nov 2020) and nothing else", () => {
    expect(hasFreeTier(bank.slug)).toBe(true);
    expect(bankEntryHref(bank.slug)).toBe(`/banks/${bank.slug}?free=1`);
    const free = production.questions.filter((question) => isPreviewQuestion(bank.slug, question.id));
    expect(free).toHaveLength(bank.freeQuestions);
    expect(free.every((question) => FREE_YEARS.includes(question.year) && FREE_YEARS.includes(questionYear(question.id)!))).toBe(true);
    expect(new Set(free.map((question) => `${question.session} ${question.year}`))).toEqual(new Set(["May 2019", "November 2019", "November 2020"]));
    expect(production.questions.filter((question) => FREE_YEARS.includes(question.year))).toHaveLength(bank.freeQuestions);
    // Free crops are copied on their own. The only objects a free question shares with a paid one are the Paper 2 Section B
    // markband crops, printed identically in many sessions' mark schemes.
    const freeKeys = new Set(refs({ ...production, questions: free }));
    const paidKeys = new Set(refs({ ...production, questions: production.questions.filter((question) => !free.includes(question)) }));
    expect(freeKeys.size).toBe(bank.freeObjects);
    expect([...freeKeys].filter((key) => paidKeys.has(key) && !key.startsWith("markbands/"))).toEqual([]);
  });

  it(`ships ${bank.rows} ${bank.level} questions across ${bank.papers} papers, May 2019 to May 2026`, () => {
    expect(production.questions).toHaveLength(bank.rows);
    expect(production.questionCount).toBe(bank.rows);
    expect(production.paperCount).toBe(bank.papers);
    expect(new Set(production.questions.map((question) => question.paperId)).size).toBe(bank.papers);
    expect(production.years).toBe("2019-2026");
    expect(new Set(production.questions.map((question) => question.id)).size).toBe(bank.rows);
    for (const [paper, count] of Object.entries(bank.papersByNumber)) expect(production.questions.filter((question) => question.paper === Number(paper))).toHaveLength(count);
    // No May 2020 exam was set.
    expect(production.questions.some((question) => question.year === 2020 && question.session === "May")).toBe(false);
    for (const question of production.questions) {
      expect(question.bankSlug).toBe(bank.slug);
      expect(question.level).toBe(bank.level);
      expect(question.id).toMatch(/^ess-20\d\d-(may|nov)-p[12]-tz[0-3]-(hl|sl)-q\d+$/);
      expect(["May", "November"]).toContain(question.session);
      expect(question.zone).toMatch(/^TZ[0-3]$/);
      expect(question.timezone).toBe(question.zone);
      expect(question.component).toBe(`P${question.paper}`);
      expect(question.courseEra).toBe(question.year >= 2026 ? "2026" : "2017");
      expect(question.marks).toBeGreaterThan(0);
      expect(question.maxMarks).toBeGreaterThanOrEqual(question.marks);
      expect(question.officialMarkscheme.images).toEqual(question.markschemeImages);
      // IB Docs to Nov 2025; May 2026 from papers.xtremepape.rs only (older xtreme copies are stamped and never used).
      const host = question.year >= 2026 ? /^https:\/\/papers\.xtremepape\.rs\// : /^https:\/\/ibdocs\.re\//;
      expect(question.sourceQuestionUrl, question.id).toMatch(host);
      expect(question.sourceMarkSchemeUrl, question.id).toMatch(host);
      expect(Boolean(question.sourceResourceBookletUrl), question.id).toBe(question.paper === 1);
      expect(question.rightsStatus).toBe("user_attested_rights_authorized");
      expect(question.paper === 2 ? ["A", "B"] : [undefined]).toContain(question.section);
    }
    // HL papers were first set in May 2026; their questions are in the HL bank only, flagged HL.
    const hlOnly = production.questions.filter((question) => question.syllabusScope === "HL");
    expect(hlOnly).toHaveLength(bank.hlOnly);
    expect(hlOnly.every((question) => question.year === 2026 && question.session === "May" && question.paperId.includes("-hl-"))).toBe(true);
    expect(production.questions.filter((question) => question.syllabusScope !== "HL").every((question) => question.syllabusScope === null && question.paperId.includes("-sl-"))).toBe(true);
  });

  it("finds a question printed in two time zones under each one", () => {
    const repeated = production.questions.filter((question) => question.alsoIn);
    expect(repeated).toHaveLength(bank.repeated);
    const questions = normalizeBankQuestions(bank.slug as never, production.questions as never);
    for (const source of repeated) {
      const question = questions.find((entry) => entry.id === source.id)!;
      expect(question.alsoIn, source.id).toEqual(source.alsoIn);
      const zones = questionPrintings(question).map((printing) => printing.zone);
      expect(new Set(zones).size, source.id).toBe(zones.length);
      expect(source.alsoIn!.every((printing) => printing.year === source.year && printing.session === source.session && printing.paper === source.paper), source.id).toBe(true);
    }
    // The bank page filters the static public index (scripts/generate-bank-index.mjs), not the runtime: every printing,
    // home and alternate, must be found there by its own year, session, paper and zone.
    const projected = (production.questions as unknown as Array<Record<string, unknown>>)
      .map((raw) => publicMetadataToQuestion(metadataFromRaw(raw, { bank: bank.slug }) as PublicQuestionMetadata, bank.slug as never));
    let alternates = 0;
    for (const source of production.questions) {
      const printings = [{ year: source.year, session: source.session, zone: source.zone, paper: source.paper }, ...(source.alsoIn ?? [])];
      alternates += printings.length - 1;
      for (const printing of printings) {
        const found = filterQuestions(projected, { years: [String(printing.year)], sessions: [printing.session], papers: [String(printing.paper)], zones: [printing.zone] });
        expect(found.some((question) => question.id === source.id), `${source.id} ${printing.zone}`).toBe(true);
      }
    }
    expect(alternates).toBe(bank.repeated);
    const sample = questions.find((question) => question.id === repeated[0].id)!;
    expect(questionPrintings(sample).length).toBeGreaterThan(1);
    expect(pdfSourceLabel(sample)).toBe(`${sample.year} ${sample.session} · Paper ${sample.paper} · ${sample.zone} · Q${sample.number}`);
  });

  it("labels every question with valid sections, primary first, and every shown section has questions", () => {
    for (const question of production.questions) {
      const { primaryCode, secondaryCodes } = question.classificationProvenance;
      expect(question.officialCodeRefs, question.id).toEqual([primaryCode, ...secondaryCodes]);
      expect(question.subtopics, question.id).toEqual([...new Set(question.officialCodeRefs.map((code) => sectionByCode.get(code)!.label))]);
      expect(sectionTopic.get(question.subtopics[0])!.label, question.id).toBe(question.primaryTopic);
      const topics = new Set(question.subtopics.map((subtopic) => sectionTopic.get(subtopic)!.label));
      expect([...topics].filter((topic) => topic !== question.primaryTopic).sort(), question.id).toEqual([...question.secondaryTopics].sort());
      // HL-only labels (the HL lenses) never reach SL.
      if (bank.level === "SL") expect(question.officialCodeRefs.every((code) => sectionByCode.get(code)!.scope !== "HL"), question.id).toBe(true);
    }
    const used = usedSections(production);
    expect(used.size).toBe(bank.sectionsShown);
    const listed = new Set(tree.topics.flatMap((topic) => topic.sections.filter((section) => section.banks.includes(bank.slug)).map((section) => section.label)));
    expect(listed).toEqual(used);
    for (const topic of tree.topics) expect(topic.banks.includes(bank.slug), topic.label).toBe(topic.sections.some((section) => used.has(section.label)));
  });

  it("shows the current guide's topics first and the earlier-syllabus topics last, only with sections that carry questions", () => {
    const questions = normalizeBankQuestions(bank.slug as never, production.questions as never);
    const topics = getTopicOptions(questions);
    expect(topics).toEqual(bank.topics);
    const firstEarlier = topics.findIndex((topic) => topic.endsWith("(earlier syllabus)"));
    expect(topics.slice(0, firstEarlier).every((topic) => NEW_TOPICS.includes(topic))).toBe(true);
    expect(topics.slice(firstEarlier).every((topic) => EARLIER_TOPICS.includes(topic))).toBe(true);
    const used = usedSections(production);
    const groups = getSubtopicGroups(questions, [], []);
    expect(new Set(groups.all)).toEqual(used);
    for (const topic of topics) {
      const sections = getControlledSubtopics(bank.slug, topic);
      expect(sections.length, topic).toBeGreaterThan(0);
      for (const section of sections) expect(questions.some((question) => question.subtopics.includes(section)), `${topic} ${section}`).toBe(true);
    }
    expect(getSubtopicGroups(questions, [topics[0]], []).relevant).toEqual(getControlledSubtopics(bank.slug, topics[0]));
  });

  it("stores each booklet page and markband set once, booklet pages first in the question and markbands last in the mark scheme", () => {
    expect(new Set(refs(production).filter((key) => key.startsWith("stimuli/"))).size).toBe(bank.stimulusObjects);
    expect(new Set(refs(production).filter((key) => key.startsWith("markbands/"))).size).toBe(bank.markbandObjects);
    for (const question of production.questions) {
      const own = question.questionImages.filter((key) => key.startsWith("questions/"));
      const stimulus = question.questionImages.filter((key) => key.startsWith("stimuli/"));
      expect(question.questionImages, question.id).toEqual([...stimulus, ...own]);
      expect(stimulus.length, question.id).toBe(question.stimulusId ? question.stimulusImageCount : 0);
      // Every Paper 1 question carries the resource-booklet pages it cites; Paper 2 has no booklet.
      expect(Boolean(question.stimulusId), question.id).toBe(question.paper === 1);
      expect(stimulus.every((key) => key.startsWith(`stimuli/${question.stimulusId}/`)), question.id).toBe(true);
      expect(own.every((key) => new RegExp(`^questions/${question.id}/q-p\\d+-\\d+\\.webp$`).test(key)), question.id).toBe(true);
      const msOwn = question.markschemeImages.filter((key) => key.startsWith("markschemes/"));
      const band = question.markschemeImages.filter((key) => key.startsWith("markbands/"));
      expect(question.markschemeImages, question.id).toEqual([...msOwn, ...band]);
      expect(msOwn.length, question.id).toBeGreaterThan(0);
      // Paper 2 Section B essays link the shared markband page; nothing else does.
      expect(Boolean(question.markbandId), question.id).toBe(question.paper === 2 && question.section === "B");
      expect(band.length > 0, question.id).toBe(Boolean(question.markbandId));
      expect(band.every((key) => key.startsWith(`markbands/${question.markbandId}/`)), question.id).toBe(true);
    }
    const hashByKey = new Map<string, string>();
    for (const question of production.questions) {
      [...question.questionImages, ...question.markschemeImages].forEach((key, i) => {
        const hash = [...question.questionImageHashes, ...question.markschemeImageHashes][i];
        expect(hashByKey.get(key) ?? hash, key).toBe(hash);
        hashByKey.set(key, hash);
      });
    }
    expect(hashByKey.size).toBe(bank.objects);
  });

  it("carries a Paper 1 question's booklet pages as accessible text with a content-derived key, and searches the question alone", () => {
    for (const question of production.questions.filter((entry) => entry.stimulusId)) {
      const [own, ...rest] = question.accessibleText.split("\n\nResource booklet:\n");
      expect(rest, question.id).toHaveLength(1);
      expect(own, question.id).toBe(question.searchSourceText);
      expect(rest[0].trim().length, question.id).toBeGreaterThan(50);
      expect(question.stimulusKey, question.id).toBe(sha(question.questionImageHashes.slice(0, question.stimulusImageCount).join("\n")).slice(0, 16));
    }
    for (const question of production.questions.filter((entry) => !entry.stimulusId)) expect(question.accessibleText, question.id).not.toContain("\n\nResource booklet:\n");
  });

  it("is sealed to the pinned candidate and finalized against a complete verified readback of exactly the manifest's crops", async () => {
    const { assertContentSealedCandidate, blankedCandidateSha256, RELEASE_BANKS } = await import("../../scripts/igcse-release.mjs");
    const { SOURCE_COMMIT, SOURCE_SHA256 } = await import("../../scripts/generate-ib-ess-runtime.mjs");
    const meta = production.runtimeArtifact;
    const candidate = reconstructCandidate(production);
    expect(blankedCandidateSha256(candidate)).toBe(bank.candidate);
    expect(() => assertContentSealedCandidate(bank.slug, candidate)).not.toThrow();
    expect(meta.originalCandidateRuntimeSha256).toBe(bank.candidate);
    expect(meta.runtimeSha256).toBe(bank.runtime_sha);
    expect(meta.finalizedContentSha256).toBe(sha(production.questions));
    expect(meta.runtimeTaxonomySha256).toBe(sha(taxonomy));
    expect(meta.releaseTaxonomySha256).toBe(sha(readFileSync(join(ROOT, "src/data/ib-ess-taxonomy.json"), "utf8")));
    expect(meta.sourceCommit).toBe(SOURCE_COMMIT);
    expect(meta.sourceSha256).toEqual(SOURCE_SHA256);
    expect(Object.values(SOURCE_SHA256).every((value) => /^[a-f0-9]{64}$/.test(value as string))).toBe(true);
    expect(RELEASE_BANKS[bank.slug]).toMatchObject({ originalCandidateRuntimeSha256: bank.candidate, candidateSeal: "blanked-v1", prefix: bank.prefix });
    expect(bank.prefix).toBe(`${bank.slug}/releases/full${bank.rows}-v1-${bank.candidate.slice(0, 12)}`);
    expect(PRIVATE_RUNTIME_OBJECT_PREFIXES[bank.slug]).toBe(`${bank.prefix}/`);
    const runtimeSource = readFileSync(join(ROOT, "src/lib/igcse-runtime.ts"), "utf8");
    expect(runtimeSource.match(new RegExp(`"${bank.slug}": "${bank.candidate}"`, "g"))).toHaveLength(2);
    expect(runtimeSource).toContain(`"${bank.slug}": [${bank.rows}, ${bank.papers}]`);

    expect(production.assetVerification).toBe("verified_readback");
    expect(production.releaseStatus).toBe("production");
    expect(production.questions.every((question) => question.publicationStatus === "production" && question.classificationReviewStatus === "classified")).toBe(true);
    const manifest = JSON.parse(readFileSync(join(ROOT, "data/storage", `${bank.slug}.manifest.json`), "utf8")) as { objectPrefix: string; assets: Array<{ objectKey: string; sha256: string; size: number; contentType: string }> };
    expect(manifest.objectPrefix).toBe(`${bank.prefix}/`);
    const keys = new Set(refs(production));
    expect(manifest.assets).toHaveLength(bank.objects);
    expect(manifest.assets.every((asset) => keys.has(asset.objectKey.slice(manifest.objectPrefix.length)) && asset.contentType === "image/webp")).toBe(true);
    const receiptText = readFileSync(join(ROOT, "data/storage", `${bank.slug}.receipt.json`), "utf8");
    const receipt = JSON.parse(receiptText) as { assetManifestSha256: string; storageState: string; completed: string[]; failed: string[]; readbackProvenance: { logSha256: string } };
    expect(receipt.storageState).toBe("verified_readback");
    expect(receipt.failed).toEqual([]);
    expect([...receipt.completed].sort()).toEqual(manifest.assets.map((asset) => asset.objectKey).sort());
    expect(production.runtimeArtifact.storageReceiptSha256).toBe(sha(receiptText));
    const logText = readFileSync(join(ROOT, "docs", `${bank.slug}-r2-upload-log.jsonl`), "utf8");
    expect(receipt.readbackProvenance.logSha256).toBe(sha(logText));
    const log = logText.split("\n").filter(Boolean).map((line) => JSON.parse(line) as { key: string; sha256: string; bytes: number; status: string; existedBefore: boolean });
    const byKey = new Map(manifest.assets.map((asset) => [asset.objectKey, asset]));
    expect(new Set(log.map((row) => row.key)).size).toBe(bank.objects);
    for (const row of log) {
      expect(row.status).toBe("verified");
      expect(row.existedBefore).toBe(false);
      expect(byKey.get(row.key)).toMatchObject({ sha256: row.sha256, size: row.bytes });
    }
  });

  it("rejects an edited candidate even when its self-seal is recomputed and the stored pin kept", async () => {
    const { assertContentSealedCandidate, runtimeSha256 } = await import("../../scripts/igcse-release.mjs");
    const { assertOriginalCandidateRuntime } = await import("../../scripts/generate-igcse-release.mjs");
    const candidate = reconstructCandidate(production);
    expect(() => assertOriginalCandidateRuntime(bank.slug, candidate)).not.toThrow();
    const forged = JSON.parse(JSON.stringify(candidate)) as Runtime & { questions: Array<Record<string, unknown>> };
    forged.questions[0].marks = 999;
    forged.runtimeArtifact.runtimeSha256 = null;
    forged.runtimeArtifact.runtimeSha256 = runtimeSha256(forged);
    expect(() => assertContentSealedCandidate(bank.slug, forged)).toThrow("candidate content does not reproduce its pinned seal");
    expect(() => assertOriginalCandidateRuntime(bank.slug, forged)).toThrow("candidate content does not reproduce its pinned seal");
  });

  it("exposes a metadata-only private index and tells the worksheet PDF which leading images are the booklet", () => {
    expect(bank.index.bank).toBe(bank.slug);
    expect(bank.index.questions).toHaveLength(bank.rows);
    const serialized = JSON.stringify(bank.index);
    for (const key of ["summary", "accessibleText", "questionImages", "markschemeImages", "sourceQuestionUrl", "classificationProvenance", "stimulusId", "markbandId"]) expect(serialized).not.toContain(`"${key}"`);
    expect(serialized).not.toContain(".webp");
    const questions = normalizeBankQuestions(bank.slug as never, production.questions as never);
    const index = createPublicBankIndex(bank.slug as never, questions);
    expect(index.questions.filter((question) => question.stimulusId)).toHaveLength(production.questions.filter((question) => question.stimulusId).length);
    expect(index.questions.filter((question) => question.alsoIn)).toHaveLength(bank.repeated);
    expect(JSON.stringify(index)).not.toContain(".webp");
  });
});

describe("IB ESS shared tree and the two banks together", () => {
  it("holds all 380 source records: every SL-printed question in both banks, the May 2026 HL papers in HL only", () => {
    const hl = new Map((hlRuntime as unknown as Runtime).questions.map((question) => [question.id, question]));
    const sl = new Map((slRuntime as unknown as Runtime).questions.map((question) => [question.id, question]));
    expect([...sl.keys()].every((id) => hl.has(id))).toBe(true);
    expect(hl.size).toBe(380);
    expect([...hl.values()].filter((question) => !sl.has(question.id)).every((question) => question.syllabusScope === "HL")).toBe(true);
    for (const id of sl.keys()) {
      const [a, b] = [hl.get(id)!, sl.get(id)!];
      expect(b.questionImages).toEqual(a.questionImages);
      expect(b.markschemeImages).toEqual(a.markschemeImages);
      expect(b.marks).toBe(a.marks);
      expect(b.paperId).toBe(a.paperId);
      expect(b.primaryTopicId).toBe(a.primaryTopicId);
    }
  });

  it("orders the current guide's topics, then the eight earlier-syllabus topics, every label official with its era", () => {
    expect(tree.topics.map((topic) => topic.label)).toEqual([...NEW_TOPICS, ...EARLIER_TOPICS]);
    expect(tree.topics.map((topic) => topic.era)).toEqual([...Array(9).fill("2026"), ...Array(8).fill("2017")]);
    const sections = tree.topics.flatMap((topic) => topic.sections);
    expect(sections.every((section) => section.official && section.era === (section.id.startsWith("ess26-") ? "2026" : "2017"))).toBe(true);
    expect(new Set(sections.map((section) => section.label)).size).toBe(sections.length);
    expect(new Set(sections.map((section) => section.code)).size).toBe(sections.length);
  });

  it("puts all but one question under a current-guide topic and keeps that one findable by its earlier-syllabus topic", () => {
    const all = new Map([...(hlRuntime as unknown as Runtime).questions, ...(slRuntime as unknown as Runtime).questions].map((question) => [question.id, question]));
    expect(all.size).toBe(380);
    expect([...all.values()].filter((question) => question.primaryTopicId.startsWith("ess26-"))).toHaveLength(379);
    const earlier = [...all.values()].filter((question) => question.primaryTopicId.startsWith("ess17-"));
    expect(earlier.map((question) => [question.id, question.primaryTopic])).toEqual([["ess-2025-may-p1-tz1-sl-q2", "Biodiversity and conservation (earlier syllabus)"]]);
  });

  it("registers the products in a migration copied from the latest billing definitions, with no Stripe id, carrying the Psychology and History ids too", () => {
    const name = "20261216020000_ib_ess_release.sql";
    const migrations = readdirSync(join(ROOT, "supabase/migrations")).sort();
    expect(migrations).toContain(name);
    const migration = readFileSync(join(ROOT, "supabase/migrations", name), "utf8");
    expect(migration.startsWith("begin;")).toBe(true);
    expect(migration.trimEnd().endsWith("commit;")).toBe(true);
    expect(migration).toContain("where source.product_id = 'bank_igcse'");
    for (const object of ["products_known_id", "is_valid_custom_bank_ids", "saved_questions_bank", "attempts_bank", "stripe_subscriptions_product", "stripe_price_catalog_product_id_check", "confirm_addon_billing_checkout", "confirm_billing_checkout", "apply_stripe_subscription_event", "practice_results_bank"]) {
      expect(migration).toContain(object);
    }
    // The exam pass products and every earlier bank survive.
    for (const product of ["'exam_pass_banks'", "'exam_pass_all'", "'lifetime_all_access'", "'bank_cbse_12_accountancy'", "'bank_ib_business_management_hl'"]) expect(migration).toContain(product);
    // Applied after IB Psychology and IB History, so each of their lists keeps those ids as well as ESS's.
    for (const subject of ["ess", "psychology", "history"]) {
      for (const level of ["hl", "sl"]) {
        expect(migration.match(new RegExp(`'bank_ib_${subject}_${level}'`, "g"))?.length, subject).toBe(8);
        expect(migration.match(new RegExp(`'ib-${subject}-${level}'`, "g"))?.length, subject).toBe(4);
      }
    }
    expect(migration).not.toMatch(/bundle_ib_(ess|psychology|history)/);
    expect(migration).not.toMatch(/'price_[A-Za-z0-9_]{6,}'/);
    // Every bank id the previous definitions carried is still there.
    for (const previous of ["20261129000000_cbse_commerce_banks.sql", "20261205000000_exam_pass.sql", "20261204150000_practice_results.sql"]) {
      const text = readFileSync(join(ROOT, "supabase/migrations", previous), "utf8");
      for (const id of text.match(/'bank_[a-z0-9_]+'/g) ?? []) expect(migration, `${previous} ${id}`).toContain(id);
    }
  });

  it("reproduces the committed runtimes byte for byte from the pinned source, when the workspace is present", async () => {
    const { buildRuntimes, DEFAULT_SOURCE_ROOT } = await import("../../scripts/generate-ib-ess-runtime.mjs");
    if (!existsSync(DEFAULT_SOURCE_ROOT)) return;
    const built = await buildRuntimes({ sourceRoot: DEFAULT_SOURCE_ROOT });
    const banks = built.banks as Record<string, { serialized: string; seals: { candidate: string } }>;
    for (const bank of BANKS) {
      const committed = JSON.parse(readFileSync(join(ROOT, "src/data/production", `${bank.slug}.json`), "utf8")) as Runtime;
      expect(banks[bank.slug].serialized).toBe(`${JSON.stringify(reconstructCandidate(committed), null, 2)}\n`);
      expect(banks[bank.slug].seals.candidate).toBe(bank.candidate);
    }
    expect(built.taxonomySerialized).toBe(readFileSync(join(ROOT, "src/data/ib-ess-taxonomy.json"), "utf8"));
  });
});
