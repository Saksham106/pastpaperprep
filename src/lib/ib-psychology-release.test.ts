import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import hlRuntime from "@/data/production/ib-psychology-hl.json";
import slRuntime from "@/data/production/ib-psychology-sl.json";
import hlIndex from "@/data/private-index/ib-psychology-hl.json";
import slIndex from "@/data/private-index/ib-psychology-sl.json";
import taxonomy from "@/data/ib-psychology-taxonomy.json";
import { BANK_CATALOG, getCatalogBank, getCatalogBanksForDisplay, getCatalogBillingBanks, isCatalogBankEnabled } from "@/lib/catalog";
import { getAvailableBanks, getBank, IGCSE_RELEASE_BANK_CATALOG, isIGCSEReleaseBank, isPrivateBankIndexEnabled } from "@/lib/banks";
import { BANK_PRODUCTS, bankEntryHref, hasBankAccess, hasFreeTier, isPreviewQuestion, questionYear } from "@/lib/access";
import { normalizeEntitlements } from "@/lib/entitlements";
import { getBillingPlan, isStripePriceAllowedForProduct, validateStripeConfig } from "@/lib/stripe-config";
import { PRIVATE_RUNTIME_OBJECT_PREFIXES } from "@/lib/private-runtime-mapping";
import { getControlledSubtopics, getSubtopicGroups, getTopicOptions } from "@/lib/taxonomy-router";
import { normalizeBankQuestions } from "@/lib/questions";
import { filterQuestions, questionPrintings } from "@/lib/question-filter";
import { qualificationOfBank, SUBJECT_SLUGS } from "@/lib/past-paper-catalog";
import { courseToneForBank } from "@/components/CourseIcon";
import { inferredPdfDpiForBank } from "@/lib/pdf-export";
import { pdfSourceLabel } from "@/lib/pdf-labels";
import { createPublicBankIndex, publicMetadataToQuestion, type PublicQuestionMetadata } from "@/lib/question-index";
import { PUBLIC_BANK_INDEX_FILES } from "@/lib/bank-index-manifest";

const ROOT = process.cwd();
const sha = (value: unknown) => createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex");

type RuntimeQuestion = {
  id: string; paperId: string; bankSlug: string; level: string; paper: number; number: number; year: number; session: string; zone: string; timezone: string;
  alsoIn?: Array<{ year: number; session: string; zone: string; paper: number }>;
  component: string; marks: number; maxMarks: number; syllabusScope: string | null; courseEra: string;
  primaryTopic: string; primaryTopicId: string; secondaryTopics: string[]; subtopics: string[]; officialCodeRefs: string[];
  stimulusId?: string; stimulusImageCount?: number; stimulusKey?: string; markbandId?: string; markbandKind?: string; accessibleText: string;
  questionImages: string[]; markschemeImages: string[]; questionImageHashes: string[]; markschemeImageHashes: string[]; officialMarkscheme: { images: string[] };
  classificationProvenance: { primaryCode: string; secondaryCodes: string[] };
  sourceQuestionUrl: string; sourceMarkSchemeUrl: string; publicationStatus: string; classificationReviewStatus: string; rightsStatus: string;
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
  "Biological approach", "Cognitive approach", "Sociocultural approach", "Research methodology", "Health and well-being",
  "Human development", "Human relationships", "Learning and cognition", "HL extensions",
];
const EARLIER_TOPICS = [
  "Core approaches (earlier syllabus)", "Abnormal psychology (earlier syllabus)", "Developmental psychology (earlier syllabus)",
  "Health psychology (earlier syllabus)", "Psychology of human relationships (earlier syllabus)",
];

const BANKS = [
  {
    slug: "ib-psychology-hl", product: "bank_ib_psychology_hl", level: "HL", title: "IB Psychology Higher Level", shortName: "Psychology HL",
    rows: 402, papers: 55, sectionsShown: 40, freeQuestions: 68, freeObjects: 160, stimulusObjects: 10, markbandObjects: 43, objects: 911,
    papersByNumber: { 1: 142, 2: 230, 3: 30 },
    runtime_sha: "d488b50411c6ca052d6e1a7aa0e4034ce95d1e1b09129d098bacf86fec864bec",
    candidate: "60957793d0d1b09547d2a776ce158769490d3227790928606ef855b4c8fc490b", prefix: "ib-psychology-hl/releases/full402-v1-60957793d0d1",
    runtime: hlRuntime as unknown as Runtime, index: hlIndex,
  },
  {
    slug: "ib-psychology-sl", product: "bank_ib_psychology_sl", level: "SL", title: "IB Psychology Standard Level", shortName: "Psychology SL",
    rows: 372, papers: 45, sectionsShown: 35, freeQuestions: 59, freeObjects: 135, stimulusObjects: 0, markbandObjects: 35, objects: 824,
    papersByNumber: { 1: 142, 2: 230 },
    runtime_sha: "6a4c70e1cc9ee7b14a19cdb35a9479b70404d3d94e1515de943b62aa376775be",
    candidate: "7ffe49ad08c4f2523fdb6f8be2bbf1238546e27e51976105384b802b10ca7cd1", prefix: "ib-psychology-sl/releases/full372-v1-7ffe49ad08c4",
    runtime: slRuntime as unknown as Runtime, index: slIndex,
  },
] as const;

const entitlement = (product_id: string, selected_bank_ids?: string[]) => normalizeEntitlements([{ product_id, status: "active", starts_at: "2026-01-01T00:00:00Z", expires_at: null, ...(selected_bank_ids ? { selected_bank_ids } : {}) }]);
const sectionTopic = new Map(tree.topics.flatMap((topic) => topic.sections.map((section) => [section.label, topic] as const)));
const sectionById = new Map(tree.topics.flatMap((topic) => topic.sections.map((section) => [section.id, section] as const)));
const usedSections = (runtime: Runtime) => new Set(runtime.questions.flatMap((question) => question.subtopics));
const refs = (runtime: Runtime) => runtime.questions.flatMap((question) => [...question.questionImages, ...question.markschemeImages]);

describe.each(BANKS)("IB Psychology $level release", (bank) => {
  const production = bank.runtime;

  it("is a gated, paid IB catalog bank with its exact identity and no pair bundle", () => {
    expect(BANK_CATALOG.filter((entry) => entry.slug === bank.slug)).toHaveLength(1);
    const entry = getCatalogBank(bank.slug)!;
    expect(entry).toMatchObject({
      qualification: "IB Diploma", subject: "Psychology", syllabusCode: "Psychology", title: bank.title, shortName: bank.shortName, level: bank.level,
      questionCount: bank.rows, paperCount: bank.papers, years: "2019-2026", access: "paid-bank", productId: bank.product, release: "gated", delivery: "hosted",
    });
    expect(entry.bundleProductId).toBeUndefined();
    expect(BANK_PRODUCTS[bank.slug]).toBe(bank.product);
    expect(isIGCSEReleaseBank(bank.slug)).toBe(true);
    expect(qualificationOfBank(bank.slug)).toBe("ib");
    expect(SUBJECT_SLUGS[bank.slug]).toBe(bank.slug);
    expect(IGCSE_RELEASE_BANK_CATALOG.some((item) => item.slug === bank.slug)).toBe(false);
    expect(courseToneForBank({ subject: "Psychology" })).toBe("psychology");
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
    for (const other of ["bundle_igcse", "bundle_ib_aa", "bank_ib_business_management_hl", "bank_ib_economics_hl"]) expect(hasBankAccess(bank.slug, entitlement(other))).toBe(false);
  });

  it("opens 2019 and 2020 free (May 2019, Nov 2019, Nov 2020) and nothing else", () => {
    expect(hasFreeTier(bank.slug)).toBe(true);
    expect(bankEntryHref(bank.slug)).toBe(`/banks/${bank.slug}?free=1`);
    const free = production.questions.filter((question) => isPreviewQuestion(bank.slug, question.id));
    expect(free).toHaveLength(bank.freeQuestions);
    expect(free.every((question) => FREE_YEARS.includes(question.year) && FREE_YEARS.includes(questionYear(question.id)!))).toBe(true);
    expect(new Set(free.map((question) => `${question.session} ${question.year}`))).toEqual(new Set(["May 2019", "November 2019", "November 2020"]));
    expect(production.questions.filter((question) => FREE_YEARS.includes(question.year))).toHaveLength(bank.freeQuestions);
    // Free crops are copied on their own. The only objects a free question shares with a paid one are markband crops:
    // the generic SAQ markbands and ERQ criteria A to E, printed identically in many sessions' mark schemes.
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
      expect(question.id).toMatch(/^ibpsy-20\d\d-(may|nov)-p[123]-tz[0-3]-(hl|sl|hlsl)-q\d+$/);
      expect(["May", "November"]).toContain(question.session);
      expect(question.zone).toMatch(/^TZ[0-3]$/);
      expect(question.timezone).toBe(question.zone);
      expect(question.component).toBe(`P${question.paper}`);
      expect(question.courseEra).toBe("2019");
      expect(question.marks).toBeGreaterThan(0);
      expect(question.maxMarks).toBeGreaterThanOrEqual(question.marks);
      expect(question.syllabusScope).toBe(question.paper === 3 ? "HL" : null);
      expect(question.officialMarkscheme.images).toEqual(question.markschemeImages);
      expect(question.sourceQuestionUrl).toMatch(/^https:\/\/(ibdocs\.re|papers\.xtremepape\.rs)\//);
      expect(question.sourceMarkSchemeUrl).toMatch(/^https:\/\/(ibdocs\.re|papers\.xtremepape\.rs)\//);
      expect(question.rightsStatus).toBe("user_attested_rights_authorized");
      // Marks by paper: 9-mark SAQs and 22-mark ERQs in P1, 22-mark ERQs in P2, 9/6/9 in P3.
      expect(question.paper === 1 ? [9, 22] : question.paper === 2 ? [22] : [6, 9]).toContain(question.marks);
    }
    // Paper 3 is HL only and was not set in 2021 or 2022.
    expect(production.questions.some((question) => question.paper === 3)).toBe(bank.level === "HL");
    expect(production.questions.some((question) => question.paper === 3 && (question.year === 2021 || question.year === 2022))).toBe(false);
  });

  it("serves SL from the HL Paper 2 printing in the four sessions whose SL Paper 2 no host has, at the SL 22-mark maximum", () => {
    const gap = production.questions.filter((question) => question.paper === 2 && (question.year === 2021 || question.year === 2022));
    expect(gap.length).toBeGreaterThan(0);
    for (const question of gap) {
      expect(question.paperId, question.id).toMatch(/-p2-tz0-hl$/);
      expect(question.maxMarks, question.id).toBe(bank.level === "SL" ? 22 : 44);
    }
    for (const question of production.questions.filter((entry) => entry.paper === 2 && !(entry.year === 2021 || entry.year === 2022))) {
      expect(question.paperId.endsWith(`-${bank.level.toLowerCase()}`), question.id).toBe(true);
    }
  });

  it("finds a prompt printed in two time zones under each one", () => {
    const repeated = production.questions.filter((question) => question.alsoIn);
    expect(repeated).toHaveLength(18);
    const questions = normalizeBankQuestions(bank.slug as never, production.questions as never);
    for (const source of repeated) {
      const question = questions.find((entry) => entry.id === source.id)!;
      expect(question.alsoIn, source.id).toEqual(source.alsoIn);
      const zones = questionPrintings(question).map((printing) => printing.zone);
      expect(new Set(zones).size, source.id).toBe(zones.length);
      expect(source.alsoIn!.every((printing) => printing.year === source.year && printing.session === source.session && printing.paper === source.paper), source.id).toBe(true);
    }
    const may2019 = questions.find((question) => question.id === "ibpsy-2019-may-p1-tz1-hlsl-q2")!;
    expect(questionPrintings(may2019).map((printing) => printing.zone)).toEqual(["TZ1", "TZ2"]);
    // The citation names the zone the row is filed under (TZ0 is not shown).
    expect(pdfSourceLabel(may2019)).toBe("2019 May · Paper 1 · TZ1 · Q2");
  });

  it("finds every printing of every question through the committed static bank index and the bank filter", () => {
    // The bank page reads public/bank-index, not the runtime: every placement must survive that projection.
    const file = PUBLIC_BANK_INDEX_FILES[bank.slug as keyof typeof PUBLIC_BANK_INDEX_FILES];
    const text = readFileSync(join(ROOT, "public/bank-index", file), "utf8");
    expect(file).toBe(`${bank.slug}.v1-${sha(text).slice(0, 12)}.json`);
    const index = JSON.parse(text) as { questions: PublicQuestionMetadata[] };
    expect(index.questions).toHaveLength(bank.rows);
    const questions = index.questions.map((question) => publicMetadataToQuestion(question, bank.slug as never));
    let alternates = 0;
    for (const source of production.questions) {
      const printings = [{ year: source.year, session: source.session, zone: source.zone, paper: source.paper }, ...(source.alsoIn ?? [])];
      alternates += printings.length - 1;
      for (const printing of printings) {
        const found = filterQuestions(questions, { years: [String(printing.year)], sessions: [printing.session], zones: [printing.zone], papers: [String(printing.paper)] });
        expect(found.some((question) => question.id === source.id), `${source.id} under ${printing.year} ${printing.session} ${printing.zone} P${printing.paper}`).toBe(true);
      }
    }
    expect(alternates).toBe(24);
    const may2019 = questions.find((question) => question.id === "ibpsy-2019-may-p1-tz1-hlsl-q2")!;
    expect(filterQuestions([may2019], { years: ["2019"], sessions: ["May"], zones: ["TZ2"] })).toHaveLength(1);
  });

  it("labels every question with valid sections, primary first, and every shown section has questions", () => {
    for (const question of production.questions) {
      const { primaryCode, secondaryCodes } = question.classificationProvenance;
      expect(question.officialCodeRefs, question.id).toEqual([primaryCode, ...secondaryCodes]);
      expect(question.subtopics, question.id).toEqual([...new Set(question.officialCodeRefs.map((code) => sectionById.get(code)!.label))]);
      expect(question.subtopics[0], question.id).toBe(sectionById.get(primaryCode)!.label);
      expect(sectionTopic.get(question.subtopics[0])!.label, question.id).toBe(question.primaryTopic);
      expect(question.officialCodeRefs.every((ref) => /^(2027|2019):/.test(ref))).toBe(true);
      const topics = new Set(question.subtopics.map((subtopic) => sectionTopic.get(subtopic)!.label));
      expect([...topics].filter((topic) => topic !== question.primaryTopic).sort(), question.id).toEqual([...question.secondaryTopics].sort());
      // HL-only labels (the HL extensions and HL data analysis) never reach SL.
      if (bank.level === "SL") expect(question.officialCodeRefs.every((code) => sectionById.get(code)!.scope !== "HL"), question.id).toBe(true);
    }
    const used = usedSections(production);
    expect(used.size).toBe(bank.sectionsShown);
    const listed = new Set(tree.topics.flatMap((topic) => topic.sections.filter((section) => section.banks.includes(bank.slug)).map((section) => section.label)));
    expect(listed).toEqual(used);
    for (const topic of tree.topics) expect(topic.banks.includes(bank.slug), topic.label).toBe(topic.sections.some((section) => used.has(section.label)));
  });

  it("shows the 2027 course's topics first and the earlier-syllabus topics last, only with sections that carry questions", () => {
    const questions = normalizeBankQuestions(bank.slug as never, production.questions as never);
    const topics = getTopicOptions(questions);
    expect(topics).toEqual([...NEW_TOPICS.filter((topic) => bank.level === "HL" || topic !== "HL extensions"), ...EARLIER_TOPICS]);
    const used = usedSections(production);
    const groups = getSubtopicGroups(questions, [], []);
    expect(new Set(groups.all)).toEqual(used);
    for (const topic of topics) {
      const sections = getControlledSubtopics(bank.slug, topic);
      expect(sections.length, topic).toBeGreaterThan(0);
      for (const section of sections) expect(questions.some((question) => question.subtopics.includes(section)), `${topic} ${section}`).toBe(true);
    }
    expect(getControlledSubtopics(bank.slug, "Abnormal psychology (earlier syllabus)")).toEqual(["Factors influencing diagnosis (earlier syllabus)"]);
    expect(getControlledSubtopics(bank.slug, "Health and well-being")).toEqual(["Mental health disorders", "Health problems", "Prevention and treatment"]);
    expect(getSubtopicGroups(questions, [topics[0]], []).relevant).toEqual(getControlledSubtopics(bank.slug, topics[0]));
  });

  it("stores each stimulus and markband set once, stimulus first in the question and markbands last in the mark scheme", () => {
    expect(new Set(refs(production).filter((key) => key.startsWith("stimuli/"))).size).toBe(bank.stimulusObjects);
    expect(new Set(refs(production).filter((key) => key.startsWith("markbands/"))).size).toBe(bank.markbandObjects);
    for (const question of production.questions) {
      const own = question.questionImages.filter((key) => key.startsWith("questions/"));
      const stimulus = question.questionImages.filter((key) => key.startsWith("stimuli/"));
      expect(question.questionImages, question.id).toEqual([...stimulus, ...own]);
      expect(stimulus.length, question.id).toBe(question.stimulusId ? question.stimulusImageCount : 0);
      expect(Boolean(question.stimulusId), question.id).toBe(question.paper === 3);
      expect(own.every((key) => new RegExp(`^questions/${question.id}/q-p\\d+-\\d+\\.webp$`).test(key)), question.id).toBe(true);
      const msOwn = question.markschemeImages.filter((key) => key.startsWith("markschemes/"));
      const band = question.markschemeImages.filter((key) => key.startsWith("markbands/"));
      expect(question.markschemeImages, question.id).toEqual([...msOwn, ...band]);
      expect(msOwn.length, question.id).toBeGreaterThan(0);
      expect(band.length > 0, question.id).toBe(Boolean(question.markbandId));
      expect(band.every((key) => key.startsWith(`markbands/${question.markbandId}/`)), question.id).toBe(true);
      // Every SAQ and ERQ carries its markbands (criteria A to E for an ERQ); P3 Q1 and Q2 are marked by listed points.
      expect(Boolean(question.markbandId), question.id).toBe(question.paper !== 3 || question.number === 3);
      if (question.paper === 1) expect(question.markbandKind, question.id).toBe(question.marks === 9 ? "saq" : "erq");
      if (question.paper === 2) expect(question.markbandKind, question.id).toBe("erq");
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

  it("carries a Paper 3 stimulus as accessible text with a content-derived key", () => {
    for (const question of production.questions.filter((entry) => entry.stimulusId)) {
      const [own, ...rest] = question.accessibleText.split("\n\nStimulus:\n");
      expect(rest, question.id).toHaveLength(1);
      expect(own.length, question.id).toBeGreaterThan(0);
      expect(rest[0].trim().length, question.id).toBeGreaterThan(200);
      expect(question.stimulusKey, question.id).toBe(sha(question.questionImageHashes.slice(0, question.stimulusImageCount).join("\n")).slice(0, 16));
    }
    for (const question of production.questions.filter((entry) => !entry.stimulusId)) expect(question.accessibleText, question.id).not.toContain("\n\nStimulus:\n");
  });

  it("is sealed to the pinned candidate and finalized against a complete verified readback of exactly the manifest's crops", async () => {
    const { assertContentSealedCandidate, blankedCandidateSha256, RELEASE_BANKS } = await import("../../scripts/igcse-release.mjs");
    const { SOURCE_COMMIT, SOURCE_SHA256 } = await import("../../scripts/generate-ib-psychology-runtime.mjs");
    const meta = production.runtimeArtifact;
    const candidate = reconstructCandidate(production);
    expect(blankedCandidateSha256(candidate)).toBe(bank.candidate);
    expect(() => assertContentSealedCandidate(bank.slug, candidate)).not.toThrow();
    expect(meta.originalCandidateRuntimeSha256).toBe(bank.candidate);
    expect(meta.runtimeSha256).toBe(bank.runtime_sha);
    expect(meta.finalizedContentSha256).toBe(sha(production.questions));
    expect(meta.runtimeTaxonomySha256).toBe(sha(taxonomy));
    expect(meta.releaseTaxonomySha256).toBe(sha(readFileSync(join(ROOT, "src/data/ib-psychology-taxonomy.json"), "utf8")));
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

  it("exposes a metadata-only private index and tells the worksheet PDF which leading images are the stimulus", () => {
    expect(bank.index.bank).toBe(bank.slug);
    expect(bank.index.questions).toHaveLength(bank.rows);
    const serialized = JSON.stringify(bank.index);
    for (const key of ["summary", "accessibleText", "questionImages", "markschemeImages", "sourceQuestionUrl", "classificationProvenance", "stimulusId", "markbandId"]) expect(serialized).not.toContain(`"${key}"`);
    expect(serialized).not.toContain(".webp");
    const questions = normalizeBankQuestions(bank.slug as never, production.questions as never);
    const index = createPublicBankIndex(bank.slug as never, questions);
    expect(index.questions.filter((question) => question.stimulusId)).toHaveLength(production.questions.filter((question) => question.stimulusId).length);
    expect(index.questions.filter((question) => question.alsoIn)).toHaveLength(18);
    expect(JSON.stringify(index)).not.toContain(".webp");
  });
});

describe("IB Psychology shared tree and the two banks together", () => {
  it("holds all 431 source records: P2 and shared P1 questions in both banks, P3 and the HL-extension ERQs in HL only", () => {
    const hl = new Map((hlRuntime as unknown as Runtime).questions.map((question) => [question.id, question]));
    const sl = new Map((slRuntime as unknown as Runtime).questions.map((question) => [question.id, question]));
    const both = [...hl.keys()].filter((id) => sl.has(id));
    expect(hl.size + sl.size - both.length).toBe(431);
    expect([...hl.values()].filter((question) => question.paper === 2).every((question) => sl.has(question.id))).toBe(true);
    for (const id of both) {
      const [a, b] = [hl.get(id)!, sl.get(id)!];
      expect(b.questionImages).toEqual(a.questionImages);
      expect(b.markschemeImages).toEqual(a.markschemeImages);
      expect(b.marks).toBe(a.marks);
      expect(b.primaryTopicId).toBe(a.primaryTopicId);
    }
  });

  it("orders the 2027 topics, then five earlier-syllabus topics, every label official with its era", () => {
    expect(tree.topics.map((topic) => topic.label)).toEqual([...NEW_TOPICS, ...EARLIER_TOPICS]);
    expect(tree.topics.map((topic) => topic.era)).toEqual([...Array(9).fill("2027"), ...Array(5).fill("2019")]);
    const sections = tree.topics.flatMap((topic) => topic.sections);
    expect(sections).toHaveLength(59);
    expect(sections.every((section) => section.official && section.era === section.id.slice(0, 4))).toBe(true);
    expect(new Set(sections.map((section) => section.label)).size).toBe(sections.length);
    expect(tree.topics.slice(9).flatMap((topic) => topic.sections).every((section) => section.label.endsWith("(earlier syllabus)"))).toBe(true);
  });

  it("puts most questions under a 2027 topic and keeps the rest findable by their earlier-syllabus topic", () => {
    const all = new Map([...(hlRuntime as unknown as Runtime).questions, ...(slRuntime as unknown as Runtime).questions].map((question) => [question.id, question]));
    const mapped = [...all.values()].filter((question) => question.primaryTopicId.startsWith("2027:")).length;
    expect(all.size).toBe(431);
    expect(mapped).toBe(332);
    expect([...all.values()].filter((question) => question.primaryTopicId.startsWith("2019:"))).toHaveLength(99);
  });

  it("registers the products in a migration copied from the latest billing definitions, with no Stripe id", () => {
    const name = "20261216000000_ib_psychology_release.sql";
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
    for (const product of ["bank_ib_psychology_hl", "bank_ib_psychology_sl"]) expect(migration.match(new RegExp(`'${product}'`, "g"))?.length).toBe(8);
    for (const slug of ["ib-psychology-hl", "ib-psychology-sl"]) expect(migration.match(new RegExp(`'${slug}'`, "g"))?.length).toBe(4);
    expect(migration).not.toMatch(/bundle_ib_psychology/);
    expect(migration).not.toMatch(/'price_[A-Za-z0-9_]{6,}'/);
    // Every bank id and slug the previous definitions carried is still there.
    for (const previous of ["20261129000000_cbse_commerce_banks.sql", "20261205000000_exam_pass.sql", "20261204150000_practice_results.sql"]) {
      const text = readFileSync(join(ROOT, "supabase/migrations", previous), "utf8");
      for (const id of text.match(/'bank_[a-z0-9_]+'/g) ?? []) expect(migration, `${previous} ${id}`).toContain(id);
    }
  });

  it("reproduces the committed runtimes byte for byte from the pinned source, when the workspace is present", async () => {
    const { buildRuntimes, DEFAULT_SOURCE_ROOT } = await import("../../scripts/generate-ib-psychology-runtime.mjs");
    if (!existsSync(DEFAULT_SOURCE_ROOT)) return;
    const built = await buildRuntimes({ sourceRoot: DEFAULT_SOURCE_ROOT });
    const banks = built.banks as Record<string, { serialized: string; seals: { candidate: string } }>;
    for (const bank of BANKS) {
      const committed = JSON.parse(readFileSync(join(ROOT, "src/data/production", `${bank.slug}.json`), "utf8")) as Runtime;
      expect(banks[bank.slug].serialized).toBe(`${JSON.stringify(reconstructCandidate(committed), null, 2)}\n`);
      expect(banks[bank.slug].seals.candidate).toBe(bank.candidate);
    }
    expect(built.taxonomySerialized).toBe(readFileSync(join(ROOT, "src/data/ib-psychology-taxonomy.json"), "utf8"));
  });
});
