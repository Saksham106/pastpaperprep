import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import hlRuntime from "@/data/production/ib-history-hl.json";
import slRuntime from "@/data/production/ib-history-sl.json";
import hlIndex from "@/data/private-index/ib-history-hl.json";
import slIndex from "@/data/private-index/ib-history-sl.json";
import taxonomy from "@/data/ib-history-taxonomy.json";
import { BANK_CATALOG, getCatalogBank, getCatalogBanksForDisplay, getCatalogBillingBanks, getCatalogRuntimeBanks, isCatalogBankEnabled } from "@/lib/catalog";
import { getAvailableBanks, getBank, IGCSE_RELEASE_BANK_CATALOG, isIGCSEReleaseBank, isPrivateBankIndexEnabled } from "@/lib/banks";
import { BANK_PRODUCTS, bankEntryHref, hasBankAccess, hasFreeTier, isPreviewQuestion, questionYear } from "@/lib/access";
import { normalizeEntitlements } from "@/lib/entitlements";
import { getBillingPlan, isStripePriceAllowedForProduct, validateStripeConfig } from "@/lib/stripe-config";
import { PRIVATE_RUNTIME_OBJECT_PREFIXES } from "@/lib/private-runtime-mapping";
import { getControlledSubtopics, getSubtopicGroups, getTopicOptions } from "@/lib/taxonomy-router";
import { normalizeBankQuestions } from "@/lib/questions";
import { qualificationOfBank, SUBJECT_SLUGS } from "@/lib/past-paper-catalog";
import { courseToneForBank } from "@/components/CourseIcon";
import { subjectGroups } from "@/components/CourseCards";
import { inferredPdfDpiForBank } from "@/lib/pdf-export";
import { pdfSourceLabel } from "@/lib/pdf-labels";
import { createPublicBankIndex, publicMetadataToQuestion, type PublicQuestionMetadata } from "@/lib/question-index";
import { PUBLIC_BANK_INDEX_FILES } from "@/lib/bank-index-manifest";
import { filterQuestions, questionPrintings } from "@/lib/question-filter";

const ROOT = process.cwd();
const sha = (value: unknown) => createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex");

type RuntimeQuestion = {
  id: string; paperId: string; bankSlug: string; level: string; paper: number; number: number; year: number; session: string; zone: string; timezone: string;
  component: string; marks: number; maxMarks: number; syllabusScope: string | null;
  primaryTopic: string; secondaryTopics: string[]; subtopics: string[]; officialCodeRefs: string[];
  stimulusId?: string; stimulusImageCount?: number; stimulusKey?: string; markbandId?: string; accessibleText: string;
  questionImages: string[]; markschemeImages: string[]; questionImageHashes: string[]; markschemeImageHashes: string[]; officialMarkscheme: { images: string[] };
  alsoIn?: Array<{ year: number; session: string; zone: string; paper: number }>;
  classificationProvenance: { primaryCode: string; secondaryCodes: string[]; earlierCodes: string[]; appearances: string[] };
  sourceQuestionUrl: string; sourceMarkSchemeUrl: string; publicationStatus: string; classificationReviewStatus: string; rightsStatus: string;
};
type Runtime = {
  years: string; paperCount: number; questionCount: number; assetVerification: string; releaseStatus: string; publicationStatus: string;
  taxonomy: { sha256: string }; questions: RuntimeQuestion[]; runtimeArtifact: Record<string, unknown>;
};
type Section = { id: string; code: string; label: string; official: boolean; paper: number; scope: string; banks: string[] };
type Tree = { topics: Array<{ id: string; label: string; official: boolean; paper: number; scope: string; banks: string[]; sections: Section[] }> };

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
const FREE_YEARS = [2017, 2018];
const P1_TOPICS = ["P1 · Military leaders", "P1 · Conquest and its impact", "P1 · The move to global war", "P1 · Rights and protest", "P1 · Conflict and intervention"];
const P2_TOPICS = [
  "P2 · Society and economy (750–1400)", "P2 · Causes and effects of wars (750–1500)", "P2 · Dynasties and rulers (750–1500)", "P2 · Societies in transition (1400–1700)",
  "P2 · Early Modern states (1450–1789)", "P2 · Causes and effects of Early Modern wars (1500–1750)", "P2 · Origins, development and impact of industrialization (1750–2005)",
  "P2 · Independence movements (1800–2000)", "P2 · Emergence and development of democratic states (1848–2000)", "P2 · Authoritarian states (20th century)",
  "P2 · Causes and effects of 20th century wars", "P2 · The Cold War: Superpower tensions and rivalries (20th century)",
];
const P3_TOPICS = ["P3 · History of Africa and the Middle East", "P3 · History of the Americas", "P3 · History of Asia and Oceania", "P3 · History of Europe"];
const EARLIER = ["Impact of the world wars on South-East Asia (earlier syllabus)", "The Reformation (1517–1572) (earlier syllabus)"];

const BANKS = [
  {
    slug: "ib-history-hl", product: "bank_ib_history_hl", level: "HL", title: "IB History Higher Level", shortName: "History HL",
    rows: 3703, papers: 138, sectionsShown: 140, freeQuestions: 764, freeObjects: 1671, stimulusObjects: 188, markbandObjects: 180, objects: 8065,
    papersByNumber: { 1: 360, 2: 571, 3: 2772 }, topics: [...P1_TOPICS, ...P2_TOPICS, ...P3_TOPICS],
    candidate: "e227903ee67fb61c7ea3fb68dc3401dfaaa09d8c469cb5d114c22731b4ec5301", firstCandidate: "bfcc6d1a5733", prefix: "ib-history-hl/releases/full3703-v1-bfcc6d1a5733",
    alternatePrintings: 785,
    runtime: hlRuntime as unknown as Runtime, index: hlIndex,
  },
  {
    slug: "ib-history-sl", product: "bank_ib_history_sl", level: "SL", title: "IB History Standard Level", shortName: "History SL",
    rows: 931, papers: 49, sectionsShown: 66, freeQuestions: 188, freeObjects: 489, stimulusObjects: 188, markbandObjects: 69, objects: 2389,
    papersByNumber: { 1: 360, 2: 571 }, topics: [...P1_TOPICS, ...P2_TOPICS],
    candidate: "5ff7b343db77fa6ad62fa9b50ada8408775b56787c56258492efa2f08d944d62", firstCandidate: "5a9c8a9d1540", prefix: "ib-history-sl/releases/full931-v1-5a9c8a9d1540",
    alternatePrintings: 173,
    runtime: slRuntime as unknown as Runtime, index: slIndex,
  },
] as const;

const entitlement = (product_id: string, selected_bank_ids?: string[]) => normalizeEntitlements([{ product_id, status: "active", starts_at: "2026-01-01T00:00:00Z", expires_at: null, ...(selected_bank_ids ? { selected_bank_ids } : {}) }]);
const sectionTopic = new Map(tree.topics.flatMap((topic) => topic.sections.map((section) => [section.label, topic] as const)));
const sectionById = new Map(tree.topics.flatMap((topic) => topic.sections.map((section) => [section.id, section] as const)));
const usedSections = (runtime: Runtime) => new Set(runtime.questions.flatMap((question) => question.subtopics));
const refs = (runtime: Runtime) => runtime.questions.flatMap((question) => [...question.questionImages, ...question.markschemeImages]);
const finalized = (BANKS[0].runtime.assetVerification as string) === "verified_readback";

describe.each(BANKS)("IB History $level release", (bank) => {
  const production = bank.runtime;

  it("is a gated, paid IB catalog bank with its exact identity and no pair bundle", () => {
    expect(BANK_CATALOG.filter((entry) => entry.slug === bank.slug)).toHaveLength(1);
    const entry = getCatalogBank(bank.slug)!;
    expect(entry).toMatchObject({
      qualification: "IB Diploma", subject: "History", syllabusCode: "History", title: bank.title, shortName: bank.shortName, level: bank.level,
      questionCount: bank.rows, paperCount: bank.papers, years: "2017-2026", access: "paid-bank", productId: bank.product, release: "gated", delivery: "hosted",
    });
    expect(entry.bundleProductId).toBeUndefined();
    expect(BANK_PRODUCTS[bank.slug]).toBe(bank.product);
    expect(isIGCSEReleaseBank(bank.slug)).toBe(true);
  });

  it("keeps Cambridge-only behaviour off the IB bank and has its own tone", () => {
    expect(qualificationOfBank(bank.slug)).toBe("ib");
    expect(SUBJECT_SLUGS[bank.slug]).toBe(bank.slug);
    expect(IGCSE_RELEASE_BANK_CATALOG.some((entry) => entry.slug === bank.slug)).toBe(false);
    expect(courseToneForBank({ subject: "History" })).toBe("history");
    expect(inferredPdfDpiForBank(bank.slug)).toBe(108);
    expect(production.questions.every((question) => question.bankSlug === bank.slug)).toBe(true);
  });

  it("is shown and sellable with the shared release gates on once finalized, hidden with them off", () => {
    const entry = getCatalogBank(bank.slug)!;
    expect("pendingStorage" in entry).toBe(!finalized);
    expect(isCatalogBankEnabled(entry, RELEASE_ON)).toBe(finalized);
    expect(getAvailableBanks(RELEASE_ON).some((candidate) => candidate.slug === bank.slug)).toBe(finalized);
    expect(getCatalogBanksForDisplay(RELEASE_ON).some((candidate) => candidate.slug === bank.slug)).toBe(finalized);
    expect(getCatalogBillingBanks(RELEASE_ON).some((candidate) => candidate.slug === bank.slug)).toBe(finalized);
    if (finalized) {
      expect(getBank(bank.slug, RELEASE_ON)).toBeDefined();
      expect(isPrivateBankIndexEnabled(bank.slug, RELEASE_ON)).toBe(true);
    }
    expect(getAvailableBanks(RELEASE_OFF).some((candidate) => candidate.slug === bank.slug)).toBe(false);
    expect(getCatalogBillingBanks(RELEASE_OFF).some((candidate) => candidate.slug === bank.slug)).toBe(false);
  });

  it("is sold at the generic single-bank price only while released", () => {
    if (!finalized) return;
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
  });

  it("is reached by its own product, All Access, lifetime and a custom bundle, never by a pair bundle", () => {
    expect(hasBankAccess(bank.slug, entitlement(bank.product))).toBe(true);
    expect(hasBankAccess(bank.slug, entitlement("bundle_all"))).toBe(true);
    expect(hasBankAccess(bank.slug, entitlement("bundle_custom", [bank.slug, "ib-hl"]))).toBe(true);
    expect(hasBankAccess(bank.slug, entitlement("lifetime_all_access"))).toBe(true);
    for (const other of ["bundle_igcse", "bundle_ib_aa", "bundle_ib_economics", "bank_ib_business_management_hl", "bank_ib_economics_hl"]) expect(hasBankAccess(bank.slug, entitlement(other))).toBe(false);
  });

  it("opens 2017 and 2018 free (May and November of each) and nothing else, with no crop shared with a paid question", () => {
    expect(hasFreeTier(bank.slug)).toBe(true);
    expect(bankEntryHref(bank.slug)).toBe(`/banks/${bank.slug}?free=1`);
    const free = production.questions.filter((question) => isPreviewQuestion(bank.slug, question.id));
    expect(free).toHaveLength(bank.freeQuestions);
    expect(free.every((question) => FREE_YEARS.includes(question.year) && FREE_YEARS.includes(questionYear(question.id)!))).toBe(true);
    expect(new Set(free.map((question) => `${question.session} ${question.year}`))).toEqual(new Set(["May 2017", "November 2017", "May 2018", "November 2018"]));
    expect(production.questions.filter((question) => FREE_YEARS.includes(question.year))).toHaveLength(bank.freeQuestions);
    const freeKeys = new Set(refs({ ...production, questions: free }));
    const paidKeys = new Set(refs({ ...production, questions: production.questions.filter((question) => !free.includes(question)) }));
    expect(freeKeys.size).toBe(bank.freeObjects);
    expect([...freeKeys].filter((key) => paidKeys.has(key))).toEqual([]);
  });

  it(`ships ${bank.rows} ${bank.level} questions across ${bank.papers} papers, May 2017 to May 2026`, () => {
    expect(production.questions).toHaveLength(bank.rows);
    expect(production.questionCount).toBe(bank.rows);
    expect(production.paperCount).toBe(bank.papers);
    expect(new Set(production.questions.map((question) => question.paperId)).size).toBe(bank.papers);
    expect(production.years).toBe("2017-2026");
    expect(new Set(production.questions.map((question) => question.id)).size).toBe(bank.rows);
    // There was no May 2020 session.
    expect(production.questions.some((question) => question.year === 2020 && question.session === "May")).toBe(false);
    expect(production.questions.some((question) => question.year === 2026 && question.session === "November")).toBe(false);
    for (const [paper, count] of Object.entries(bank.papersByNumber)) expect(production.questions.filter((question) => question.paper === Number(paper))).toHaveLength(count);
    for (const question of production.questions) {
      expect(question.level).toBe(bank.level);
      expect(question.id.startsWith(question.paperId)).toBe(true);
      expect(["May", "November"]).toContain(question.session);
      expect(question.zone).toMatch(/^TZ[0-3]$/);
      expect(question.timezone).toBe(question.zone);
      expect(question.component).toBe(`P${question.paper}`);
      expect(question.marks).toBeGreaterThan(0);
      expect(question.maxMarks).toBeGreaterThanOrEqual(question.marks);
      // P2 and P3 essays are worth 15; P1 questions are 4, 5, 6 or 9.
      expect(question.paper === 1 ? [4, 5, 6, 9] : [15], question.id).toContain(question.marks);
      expect(question.syllabusScope).toBe(question.paper === 3 ? "HL" : null);
      expect(question.officialMarkscheme.images).toEqual(question.markschemeImages);
      expect(question.sourceQuestionUrl).toMatch(/^https:\/\/(ibdocs\.re|papers\.xtremepape\.rs)\//);
      expect(question.sourceMarkSchemeUrl).toMatch(/^https:\/\/(ibdocs\.re|papers\.xtremepape\.rs)\//);
      expect(question.rightsStatus).toBe("user_attested_rights_authorized");
      // A time-zone repeat is one question that lists every paper it appeared in, its own first.
      expect(question.classificationProvenance.appearances[0], question.id).toBe(question.paperId);
    }
    expect(production.questions.some((question) => question.paper === 3)).toBe(bank.level === "HL");
  });

  it("exposes Paper 1, 2 and 3 the way the other IB banks expose paper, and P3 only in HL", () => {
    const questions = normalizeBankQuestions(bank.slug as never, production.questions as never);
    expect([...new Set(questions.map((question) => question.paper))].sort()).toEqual(bank.level === "HL" ? [1, 2, 3] : [1, 2]);
    expect(questions.every((question) => question.component === `P${question.paper}`)).toBe(true);
  });

  it("cites the time zone in worksheet PDFs, except TZ0", () => {
    const tz2 = production.questions.find((question) => question.zone === "TZ2" && question.paper !== 3)!;
    expect(pdfSourceLabel(tz2 as never)).toBe(`${tz2.year} ${tz2.session} · Paper ${tz2.paper} · TZ2 · Q${tz2.number}`);
    const tz0 = production.questions.find((question) => question.zone === "TZ0")!;
    expect(pdfSourceLabel(tz0 as never)).toBe(`${tz0.year} ${tz0.session} · Paper ${tz0.paper} · Q${tz0.number}`);
    // Paper 3 is four regional papers on the same session, zone and numbers: the region tells them apart.
    const p3 = production.questions.filter((question) => question.paper === 3);
    const labels = new Map<string, number>();
    for (const question of p3) labels.set(pdfSourceLabel(question as never), (labels.get(pdfSourceLabel(question as never)) ?? 0) + 1);
    expect([...labels.values()].filter((count) => count > 1)).toEqual([]);
    const eu = p3.find((question) => question.id === "ibhist-2026-may-p3-eu-tz1-q1");
    if (bank.level === "HL") expect(pdfSourceLabel(eu as never)).toBe("2026 May · Paper 3 (Europe) · TZ1 · Q1");
  });

  it("lists every other time zone a question was printed in, so the filters find it under each printing", () => {
    let printings = 0;
    for (const question of production.questions) {
      const others = question.classificationProvenance.appearances.slice(1);
      expect((question.alsoIn ?? []).length, question.id).toBe(others.length);
      for (const [index, set] of (question.alsoIn ?? []).entries()) {
        expect(set, question.id).toEqual({ year: question.year, session: question.session, zone: `TZ${/-tz(\d)$/.exec(others[index])![1]}`, paper: question.paper });
        expect(set.zone, question.id).not.toBe(question.zone);
      }
      printings += others.length;
    }
    expect(printings).toBe(bank.alternatePrintings);
    // The server-side loader keeps them too (paper pages, Pepper and the private index read normalized rows).
    const normalized = normalizeBankQuestions(bank.slug as never, production.questions as never);
    expect(normalized.reduce((sum, question) => sum + (question.alsoIn?.length ?? 0), 0)).toBe(bank.alternatePrintings);
    expect(createPublicBankIndex(bank.slug as never, normalized).questions.reduce((sum, row) => sum + (row.alsoIn?.length ?? 0), 0)).toBe(bank.alternatePrintings);
    // May 2019 Paper 2 prints the same sentence as Q1 and Q7: the TZ2 Q7 repeat belongs to Q7, not Q1.
    const byId = new Map(production.questions.map((question) => [question.id, question]));
    expect(byId.get("ibhist-2019-may-p2-tz1-q1")!.classificationProvenance.appearances).toEqual(["ibhist-2019-may-p2-tz1", "ibhist-2019-may-p2-tz2"]);
    expect(byId.get("ibhist-2019-may-p2-tz1-q7")!.classificationProvenance.appearances).toEqual(["ibhist-2019-may-p2-tz1", "ibhist-2019-may-p2-tz2"]);
  });

  it("finds every printing through the committed static index and the bank's real filter", () => {
    const file = (PUBLIC_BANK_INDEX_FILES as Record<string, string>)[bank.slug];
    const index = JSON.parse(readFileSync(join(ROOT, "public/bank-index", file), "utf8")) as { questions: PublicQuestionMetadata[] };
    const questions = index.questions.map((row) => publicMetadataToQuestion(row, bank.slug as never));
    expect(questions).toHaveLength(bank.rows);
    const byPrinting = Map.groupBy(questions.flatMap((question) => questionPrintings(question).map((set) => ({ set, id: question.id }))), ({ set }) => `${set.year}|${set.session}|${set.zone}|${set.paper}`);
    let checked = 0;
    for (const [key, rows] of byPrinting) {
      const [year, session, zone, paper] = key.split("|");
      const found = new Set(filterQuestions(questions, { years: [year], sessions: [session], zones: [zone], papers: [paper] } as never).map((question) => question.id));
      for (const { id } of rows) expect(found.has(id), `${id} under ${key}`).toBe(true);
      checked += rows.length;
    }
    expect(checked).toBe(bank.rows + bank.alternatePrintings);
    const repeat = questions.find((question) => question.id === "ibhist-2026-may-p2-tz1-q1")!;
    expect(filterQuestions(questions, { years: ["2026"], sessions: ["May"], zones: ["TZ2"], papers: ["2"] } as never).map((question) => question.id)).toContain(repeat.id);
  });

  it("labels every question with sections of its own paper, primary first, and every shown section has questions", () => {
    for (const question of production.questions) {
      const { primaryCode, secondaryCodes, earlierCodes } = question.classificationProvenance;
      expect(question.officialCodeRefs, question.id).toEqual([primaryCode, ...secondaryCodes, ...earlierCodes]);
      expect(question.subtopics, question.id).toEqual([...new Set(question.officialCodeRefs.map((code) => sectionById.get(code)!.label))]);
      expect(question.officialCodeRefs.every((code) => sectionById.get(code)!.paper === question.paper), question.id).toBe(true);
      expect(sectionTopic.get(question.subtopics[0])!.label, question.id).toBe(question.primaryTopic);
      expect(question.primaryTopic.startsWith(`P${question.paper} · `), question.id).toBe(true);
      // P1 and P3 sections are printed on the paper: one section each. P2 may add secondaries within its printed topic.
      if (question.paper !== 2) expect(secondaryCodes, question.id).toEqual([]);
      if (question.paper === 2) expect(question.secondaryTopics, question.id).toEqual([]);
    }
    const used = usedSections(production);
    expect(used.size).toBe(bank.sectionsShown);
    const listed = new Set(tree.topics.flatMap((topic) => topic.sections.filter((section) => section.banks.includes(bank.slug)).map((section) => section.label)));
    expect(listed).toEqual(used);
    for (const topic of tree.topics) expect(topic.banks.includes(bank.slug), topic.label).toBe(topic.sections.some((section) => used.has(section.label)));
  });

  it("shows Paper 1 subjects, then Paper 2 topics, then (HL) Paper 3 regions, only with sections that carry questions", () => {
    const questions = normalizeBankQuestions(bank.slug as never, production.questions as never);
    const topics = getTopicOptions(questions);
    expect(topics).toEqual(bank.topics);
    const used = usedSections(production);
    const groups = getSubtopicGroups(questions, [], []);
    expect(new Set(groups.all)).toEqual(used);
    for (const topic of topics) {
      const sections = getControlledSubtopics(bank.slug, topic);
      expect(sections.length, topic).toBeGreaterThan(0);
      for (const section of sections) expect(questions.some((question) => question.subtopics.includes(section)), `${topic} ${section}`).toBe(true);
    }
    expect(getControlledSubtopics(bank.slug, "P1 · Military leaders")).toEqual([
      "Genghis Khan: Leadership", "Genghis Khan: Campaigns", "Genghis Khan: Impact",
      "Richard I of England: Leadership", "Richard I of England: Campaigns", "Richard I of England: Impact",
    ]);
    expect(getControlledSubtopics(bank.slug, "P2 · Authoritarian states (20th century)")).toEqual([
      "Emergence of authoritarian states", "Consolidation and maintenance of power", "Aims and results of policies (authoritarian states)",
    ]);
    expect(getSubtopicGroups(questions, [topics[0]], []).relevant).toEqual(getControlledSubtopics(bank.slug, topics[0]));
    if (bank.level === "HL") {
      expect(getControlledSubtopics(bank.slug, "P3 · History of Europe")).toHaveLength(19);
      expect(getControlledSubtopics(bank.slug, "P3 · History of Europe").at(-1)).toBe(EARLIER[1]);
      expect(getControlledSubtopics(bank.slug, "P3 · History of Asia and Oceania").at(-1)).toBe(EARLIER[0]);
    } else {
      expect(EARLIER.some((label) => used.has(label))).toBe(false);
      expect([...used].some((label) => sectionTopic.get(label)!.paper === 3)).toBe(false);
    }
  });

  it("stores each P1 source booklet and markband set once and shares its keys across every question that uses it", () => {
    const stimulusKeys = new Set(refs(production).filter((key) => key.startsWith("stimuli/")));
    const markbandKeys = new Set(refs(production).filter((key) => key.startsWith("markbands/")));
    expect(stimulusKeys.size).toBe(bank.stimulusObjects);
    expect(markbandKeys.size).toBe(bank.markbandObjects);
    for (const question of production.questions) {
      // Every P1 question carries its block's sources; no P2 or P3 question has any.
      expect(Boolean(question.stimulusId), question.id).toBe(question.paper === 1);
      const own = question.questionImages.filter((key) => key.startsWith("questions/"));
      const stimulus = question.questionImages.filter((key) => key.startsWith("stimuli/"));
      expect(question.questionImages, question.id).toEqual([...stimulus, ...own]);
      expect(stimulus.length, question.id).toBe(question.stimulusId ? question.stimulusImageCount : 0);
      expect(stimulus.every((key) => key.startsWith(`stimuli/${question.stimulusId}/`) && /\.webp$/.test(key)), question.id).toBe(true);
      expect(own.length, question.id).toBeGreaterThan(0);
      expect(own.every((key) => key.startsWith(`questions/${question.paperId}/`)), question.id).toBe(true);
      const msOwn = question.markschemeImages.filter((key) => key.startsWith("markschemes/"));
      const band = question.markschemeImages.filter((key) => key.startsWith("markbands/"));
      expect(question.markschemeImages, question.id).toEqual([...msOwn, ...band]);
      expect(msOwn.length, question.id).toBeGreaterThan(0);
      expect(band.length > 0, question.id).toBe(Boolean(question.markbandId));
      expect(band.every((key) => key.startsWith(`markbands/${question.markbandId}/`)), question.id).toBe(true);
      // Essays (P2, P3, P1's last two questions of a block) get the generic markbands; P1's point-marked questions do not.
      expect(Boolean(question.markbandId), question.id).toBe(question.paper !== 1 || [3, 0].includes(question.number % 4));
      expect(question.questionImageHashes).toHaveLength(question.questionImages.length);
      expect(question.markschemeImageHashes).toHaveLength(question.markschemeImages.length);
    }
    const byStimulus = Map.groupBy(production.questions.filter((question) => question.stimulusId), (question) => question.stimulusId!);
    for (const [id, questions] of byStimulus) {
      expect(questions, id).toHaveLength(4);
      const lead = questions[0].questionImages.slice(0, questions[0].stimulusImageCount);
      expect(questions.every((question) => JSON.stringify(question.questionImages.slice(0, question.stimulusImageCount)) === JSON.stringify(lead)), id).toBe(true);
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

  it("carries the P1 sources as accessible text, with a content-derived key", () => {
    for (const question of production.questions.filter((entry) => entry.stimulusId)) {
      const [own, ...rest] = question.accessibleText.split("\n\nSources:\n");
      expect(rest, question.id).toHaveLength(1);
      expect(own.length, question.id).toBeGreaterThan(0);
      expect(rest[0].trim().length, question.id).toBeGreaterThan(200);
      expect(question.stimulusKey, question.id).toBe(sha(question.questionImageHashes.slice(0, question.stimulusImageCount).join("\n")).slice(0, 16));
    }
    for (const question of production.questions.filter((entry) => !entry.stimulusId)) {
      expect(question.stimulusKey, question.id).toBeUndefined();
      expect(question.accessibleText, question.id).not.toContain("\n\nSources:\n");
    }
  });

  it("is sealed to the pinned, content-derived candidate and the release-script and runtime pins", async () => {
    const { assertContentSealedCandidate, blankedCandidateSha256, RELEASE_BANKS } = await import("../../scripts/igcse-release.mjs");
    const { SOURCE_SHA256 } = await import("../../scripts/generate-ib-history-runtime.mjs");
    const meta = production.runtimeArtifact;
    const candidate = finalized ? reconstructCandidate(production) : production;
    expect(blankedCandidateSha256(candidate)).toBe(bank.candidate);
    expect(() => assertContentSealedCandidate(bank.slug, candidate)).not.toThrow();
    expect(meta.sourceCandidateSha256).toBe(bank.candidate);
    expect(meta.originalCandidateRuntimeSha256).toBe(bank.candidate);
    const copy = JSON.parse(JSON.stringify(production)) as Runtime;
    copy.runtimeArtifact.runtimeSha256 = null;
    expect(meta.runtimeSha256).toBe(sha(copy));
    expect(meta.contentSha256).toBe(sha(candidate.questions));
    expect(meta.runtimeTaxonomySha256).toBe(sha(taxonomy));
    expect(meta.releaseTaxonomySha256).toBe(sha(readFileSync(join(ROOT, "src/data/ib-history-taxonomy.json"), "utf8")));
    expect(production.taxonomy.sha256).toBe(meta.releaseTaxonomySha256);
    expect(meta.sourceSha256).toEqual(SOURCE_SHA256);
    expect(Object.values(SOURCE_SHA256).every((value) => /^[a-f0-9]{64}$/.test(value as string))).toBe(true);
    expect(RELEASE_BANKS[bank.slug]).toMatchObject({ originalCandidateRuntimeSha256: bank.candidate, candidateSeal: "blanked-v1", prefix: bank.prefix });
    // The prefix is named for the first candidate, whose crops were uploaded; the review fix (alternate printings) changed
    // metadata only, so the crops and prefix stay and the candidate pin moves (as IB Business Management did).
    expect(bank.prefix).toBe(`${bank.slug}/releases/full${bank.rows}-v1-${bank.firstCandidate}`);
    expect(PRIVATE_RUNTIME_OBJECT_PREFIXES[bank.slug]).toBe(`${bank.prefix}/`);
    const runtimeSource = readFileSync(join(ROOT, "src/lib/igcse-runtime.ts"), "utf8");
    expect(runtimeSource.match(new RegExp(`"${bank.slug}": "${bank.candidate}"`, "g"))).toHaveLength(2);
    expect(runtimeSource).toContain(`"${bank.slug}": [${bank.rows}, ${bank.papers}]`);
  });

  it("rejects an edited candidate even when its self-seal is recomputed and the stored pin kept", async () => {
    const { assertContentSealedCandidate, runtimeSha256 } = await import("../../scripts/igcse-release.mjs");
    const candidate = finalized ? reconstructCandidate(production) : (JSON.parse(JSON.stringify(production)) as Runtime);
    const forged = JSON.parse(JSON.stringify(candidate)) as Runtime & { questions: Array<Record<string, unknown>> };
    forged.questions[0].marks = 999;
    forged.runtimeArtifact.runtimeSha256 = null;
    forged.runtimeArtifact.runtimeSha256 = runtimeSha256(forged);
    expect(() => assertContentSealedCandidate(bank.slug, forged)).toThrow("candidate content does not reproduce its pinned seal");
  });

  it("is finalized against a complete verified readback of exactly the manifest's crops", async () => {
    const manifest = JSON.parse(readFileSync(join(ROOT, "data/storage", `${bank.slug}.manifest.json`), "utf8")) as { objectPrefix: string; assets: Array<{ objectKey: string; sha256: string; size: number; contentType: string }> };
    expect(manifest.objectPrefix).toBe(`${bank.prefix}/`);
    const keys = new Set(refs(production));
    expect(manifest.assets).toHaveLength(keys.size);
    expect(manifest.assets).toHaveLength(bank.objects);
    expect(manifest.assets.every((asset) => keys.has(asset.objectKey.slice(manifest.objectPrefix.length)) && asset.contentType === "image/webp")).toBe(true);
    if (!finalized) return;
    expect(production.releaseStatus).toBe("production");
    expect(production.questions.every((question) => question.publicationStatus === "production" && question.classificationReviewStatus === "classified")).toBe(true);
    const receiptText = readFileSync(join(ROOT, "data/storage", `${bank.slug}.receipt.json`), "utf8");
    const receipt = JSON.parse(receiptText) as { assetManifestSha256: string; storageState: string; completed: string[]; failed: string[]; readbackProvenance: { logSha256: string } };
    expect(receipt.storageState).toBe("verified_readback");
    expect(receipt.failed).toEqual([]);
    expect(production.runtimeArtifact.assetManifestSha256).toBe(receipt.assetManifestSha256);
    expect([...receipt.completed].sort()).toEqual(manifest.assets.map((asset) => asset.objectKey).sort());
    expect(production.runtimeArtifact.storageReceiptSha256).toBe(sha(receiptText));
    const logText = readFileSync(join(ROOT, "docs", `${bank.slug}-r2-upload-log.jsonl`), "utf8");
    expect(receipt.readbackProvenance.logSha256).toBe(sha(logText));
    const log = logText.split("\n").filter(Boolean).map((line) => JSON.parse(line) as { key: string; sha256: string; bytes: number; status: string });
    const byKey = new Map(manifest.assets.map((asset) => [asset.objectKey, asset]));
    expect(new Set(log.map((row) => row.key)).size).toBe(manifest.assets.length);
    for (const row of log) {
      expect(row.status).toBe("verified");
      expect(byKey.get(row.key)).toMatchObject({ sha256: row.sha256, size: row.bytes });
    }
    const { getIGCSERuntimeArtifact } = await import("@/lib/igcse-runtime");
    expect(getIGCSERuntimeArtifact(bank.slug as never, RELEASE_ON).questions).toHaveLength(bank.rows);
  });

  it("exposes a metadata-only private index with no text, answers or asset paths", () => {
    expect(bank.index.bank).toBe(bank.slug);
    expect(bank.index.questions).toHaveLength(bank.rows);
    const serialized = JSON.stringify(bank.index);
    for (const key of ["summary", "accessibleText", "answer", "questionImages", "markschemeImages", "sourceQuestionUrl", "classificationProvenance", "stimulusId", "markbandId"]) {
      expect(serialized).not.toContain(`"${key}"`);
    }
    expect(serialized).not.toContain(".webp");
    expect(serialized).not.toContain("https://");
  });

  it("tells the worksheet PDF which leading images are the shared sources, in the public index only as counts", () => {
    const questions = normalizeBankQuestions(bank.slug as never, production.questions as never);
    const index = createPublicBankIndex(bank.slug as never, questions);
    const shared = production.questions.filter((question) => question.stimulusId);
    expect(index.questions.filter((question) => question.stimulusId)).toHaveLength(shared.length);
    for (const row of index.questions.filter((question) => question.stimulusId)) {
      const source = production.questions.find((question) => question.id === row.id)!;
      expect(row.stimulusImageCount).toBe(source.stimulusImageCount);
      expect(row.stimulusImageCount!).toBeLessThan(row.questionImageCount);
    }
    const serialized = JSON.stringify(index);
    expect(serialized).not.toContain(".webp");
    expect(serialized).not.toContain("https://");
  });
});

describe("IB History shared tree and the two banks together", () => {
  it("holds all 3,703 source questions: every P1 and P2 question in both banks, P3 in HL only", () => {
    const hl = new Map((hlRuntime as unknown as Runtime).questions.map((question) => [question.id, question]));
    const sl = (slRuntime as unknown as Runtime).questions;
    expect(hl.size).toBe(3703);
    expect(sl.every((question) => hl.has(question.id))).toBe(true);
    expect([...hl.values()].filter((question) => question.paper !== 3)).toHaveLength(sl.length);
    for (const question of sl) {
      const twin = hl.get(question.id)!;
      expect(twin.questionImages).toEqual(question.questionImages);
      expect(twin.markschemeImages).toEqual(question.markschemeImages);
      expect(twin.marks).toBe(question.marks);
      expect(twin.officialCodeRefs).toEqual(question.officialCodeRefs);
    }
  });

  it("follows the guide: 5 subjects x 6 case-study groups, 12 topics x 3 groups, 4 regions x 18 sections, plus two earlier-syllabus filters", () => {
    expect(tree.topics.map((topic) => topic.label)).toEqual([...P1_TOPICS, ...P2_TOPICS, ...P3_TOPICS]);
    const sections = tree.topics.flatMap((topic) => topic.sections);
    expect(sections.filter((section) => section.official)).toHaveLength(30 + 36 + 72);
    expect(sections.filter((section) => !section.official).map((section) => section.label)).toEqual(EARLIER);
    expect(new Set(sections.map((section) => section.label)).size).toBe(sections.length);
    expect(tree.topics.find((topic) => topic.label === "P3 · History of Asia and Oceania")!.sections[17].label).toBe("Social, cultural and economic developments in Asia (excluding China, Japan and India) (1980–2005)");
    expect(tree.topics.find((topic) => topic.label === "P3 · History of Europe")!.sections[11].label).toBe("Imperial Russia, revolution and the establishment of the Soviet Union (1855–1924)");
    // Every guide section carries at least one question in HL.
    expect(sections.filter((section) => section.banks.length === 0)).toEqual([]);
  });

  it("lists both banks on one History subject card, HL first, once released", () => {
    if (!finalized) return;
    const history = subjectGroups(getCatalogRuntimeBanks(RELEASE_ON)).find((group) => group.name === "History");
    expect(history?.tone).toBe("history");
    expect(history?.banks.map((bank) => bank.slug)).toEqual(["ib-history-hl", "ib-history-sl"]);
  });

  it("keeps the other banks' catalog entries unchanged", () => {
    expect(getCatalogBank("ib-business-management-hl")).toMatchObject({ questionCount: 260, paperCount: 49 });
    expect(getCatalogBank("ib-economics-hl")).toMatchObject({ bundleProductId: "bundle_ib_economics" });
  });

  it("reproduces the committed runtimes byte for byte from the pinned source, when the workspace is present", async () => {
    const { buildRuntimes, DEFAULT_SOURCE_ROOT } = await import("../../scripts/generate-ib-history-runtime.mjs");
    if (!existsSync(DEFAULT_SOURCE_ROOT)) return;
    const built = await buildRuntimes({ sourceRoot: DEFAULT_SOURCE_ROOT });
    const banks = built.banks as Record<string, { serialized: string; seals: { candidate: string } }>;
    for (const bank of BANKS) {
      const committed = JSON.parse(readFileSync(join(ROOT, "src/data/production", `${bank.slug}.json`), "utf8")) as Runtime;
      const candidate = finalized ? reconstructCandidate(committed) : committed;
      expect(banks[bank.slug].serialized).toBe(`${JSON.stringify(candidate, null, 2)}\n`);
      expect(banks[bank.slug].seals.candidate).toBe(bank.candidate);
    }
    expect(built.taxonomySerialized).toBe(readFileSync(join(ROOT, "src/data/ib-history-taxonomy.json"), "utf8"));
  }, 60_000);
});
