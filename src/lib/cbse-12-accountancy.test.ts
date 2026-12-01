import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import runtimeJson from "@/data/production/cbse-12-accountancy.json";
import taxonomyJson from "@/data/cbse-12-accountancy-taxonomy.json";
import privateIndex from "@/data/private-index/cbse-12-accountancy.json";
import aliases from "@/data/question-id-aliases.json";
import manifestJson from "../../data/storage/cbse-12-accountancy.manifest.json";
import dryRun from "../../data/storage/cbse-12-accountancy.dry-run.json";
import { assertContentSealedCandidate, blankedCandidateSha256, RELEASE_BANKS } from "../../scripts/igcse-release.mjs";
import { buildRuntime, reconstructCandidate, sourceRootPath } from "../../scripts/generate-cbse-12-accountancy-runtime.mjs";
import { freeQuestionYears, isPreviewQuestion } from "@/lib/access";
import { getBank, getBillingBanks, isIGCSEReleaseBank, isPrivateBankIndexEnabled } from "@/lib/banks";
import { getCatalogBank, getCatalogBanksForDisplay, isPendingStoragePreview } from "@/lib/catalog";
import { CBSE_SUBTOPICS, CBSE_TOPICS, cbseChapterOrder } from "@/lib/cbse";
import { matchesCourseRoute } from "@/lib/course-route";
import { filterQuestions } from "@/lib/question-filter";
import { HELD_BANKS } from "@/lib/held-banks.mjs";
import { buildMcqAnswerMap, isMcqRow } from "@/lib/mcq-answer-letters";
import { inferredPdfDpiForBank } from "@/lib/pdf-export";
import { PRIVATE_RUNTIME_OBJECT_PREFIXES } from "@/lib/private-runtime-mapping";
import { publicMetadataToQuestion, toPublicQuestionMetadata } from "@/lib/question-index";
import { currentQuestionId } from "@/lib/question-id-aliases";
import { normalizeBankQuestions } from "@/lib/questions";
import { getSubtopicGroups, getTopicOptions } from "@/lib/taxonomy-router";

const ROOT = process.cwd();
const slug = "cbse-12-accountancy";
/** The candidate the crops were uploaded for (it names the prefix and the manifest). */
const FIRST_CANDIDATE = "c1256c5ae6e4d41242e1aab035ea808e5acea4f5f126079b54b35dfcb16bfd2c";
/** 542c235 (v2): 14 one-mark four-option items re-typed as MCQs (13 self-marked, 2023 67/4/1 Q27 a disputed key); same crops. */
const CANDIDATE = "a730d5267310db3a4071c2e7c91a21732afee418ef182d1bf4eea4a85e4931d3";
const PREFIX = "cbse-12-accountancy/releases/full2361-v1-c1256c5ae6e4";
const TOPIC_13 = "Use of Spreadsheet in Business Applications";
const DISPUTED = [
  "cbse12acc-2023-c-2c1-q30-or", "cbse12acc-2023-c-2c2-q27-or", "cbse12acc-2023-m-211-q27", "cbse12acc-2023-m-232-q28", "cbse12acc-2023-m-241-q27", "cbse12acc-2024-m-221-q30",
  "cbse12acc-2024-m-223-q28", "cbse12acc-2024-m-241-q30-or", "cbse12acc-2025-m-211-q27-or", "cbse12acc-2026-m-211-q27-or",
];
const NOTICES = ["cbse12acc-2025-m-151-q27", "cbse12acc-2025-m-151-q27-or", "cbse12acc-2025-m-151-q9"];
type Row = Record<string, unknown> & { id: string; paper: number; year: number; format: string; zone: string; primaryTopic: string; secondaryTopics: string[]; sourceQuestionUrl: string; questionImages: string[]; markschemeImages: string[] };
const runtime = runtimeJson as unknown as { questionCount: number; paperCount: number; years: string; heldQuestionIds: string[]; excludedFromSelfMarkingIds: string[]; paperFacts: Record<string, { totalMarks: number }>; assetVerification: string; runtimeArtifact: { originalCandidateRuntimeSha256: string; sourceCommit: string; sourceRepository: string }; taxonomy: { sha256: string }; questions: Row[] };
const manifest = manifestJson as unknown as { objectPrefix: string; originalCandidateRuntimeSha256: string; assets: { objectKey: string; size: number }[] };
const finalized = runtime.assetVerification === "verified_readback";
const PRODUCTION = { NODE_ENV: "production", PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS: "true", PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED: "true" };
const PREVIEW = { NODE_ENV: "development", PASTPAPERPREP_PREVIEW_PENDING_BANKS: "true" };
const [partA, optionI, optionII] = CBSE_TOPICS[slug].map((unit) => unit.chapters);

describe("CBSE Class 12 Accountancy: live in the private release lane", () => {
  it("is live and sold under the shared release gate (switched on 2026-11-29), with its real counts", () => {
    expect(getCatalogBank(slug)).toMatchObject({ questionCount: 2361, paperCount: 150, years: "2023-2026", productId: "bank_cbse_12_accountancy", subject: "Accountancy" });
    expect(HELD_BANKS).not.toContain(slug);
    expect("pendingStorage" in getCatalogBank(slug)!).toBe(false);
    expect(getCatalogBanksForDisplay(PRODUCTION).some((entry) => entry.slug === slug)).toBe(true);
    expect(getBank(slug, PRODUCTION)).toMatchObject({ slug });
    expect(isPrivateBankIndexEnabled(slug, PRODUCTION)).toBe(true);
    expect(isPendingStoragePreview(slug, PREVIEW)).toBe(false);
    expect(getBillingBanks(PRODUCTION).some((bank) => bank.slug === slug)).toBe(true);
    // Never without the gate.
    expect(getBillingBanks({ NODE_ENV: "production" }).some((bank) => bank.slug === slug)).toBe(false);
  });

  it("rides the shared private-storage lane at 1.5 px/pt", () => {
    expect(isIGCSEReleaseBank(slug)).toBe(true);
    expect(PRIVATE_RUNTIME_OBJECT_PREFIXES[slug]).toBe(`${PREFIX}/`);
    expect((RELEASE_BANKS as Record<string, { prefix: string; originalCandidateRuntimeSha256: string }>)[slug]).toMatchObject({ prefix: PREFIX, originalCandidateRuntimeSha256: CANDIDATE });
    expect(inferredPdfDpiForBank(slug)).toBe(108);
  });
});

describe("CBSE Class 12 Accountancy runtime", () => {
  it("ships 2,361 questions from 150 route papers (75 sets), holding 27", () => {
    expect(runtime.questionCount).toBe(2361);
    expect(runtime.paperCount).toBe(150);
    expect(runtime.years).toBe("2023-2026");
    expect(runtime.heldQuestionIds).toHaveLength(27);
    expect(runtime.paperFacts[1].totalMarks).toBe(80);
    expect(runtime.paperFacts[2].totalMarks).toBe(80);
    const served = new Set(runtime.questions.map((question) => question.id));
    expect(runtime.heldQuestionIds.some((id) => served.has(id))).toBe(false);
    // Both route papers of a set print the same set code.
    expect(runtime.questions.every((question) => /^67\/[0-9A-Z]+\/\d$/.test(question.zone))).toBe(true);
    expect(runtime.questions.every((question) => question.sourceQuestionUrl.startsWith("https://www.cbse.gov.in/"))).toBe(true);
    expect(runtime.questions.filter((question) => question.format === "multiple_choice")).toHaveLength(1182);
  });

  it("is sealed to its pinned, content-derived candidate", () => {
    const candidate = finalized ? reconstructCandidate(runtimeJson) : runtimeJson;
    expect(runtime.runtimeArtifact.originalCandidateRuntimeSha256).toBe(CANDIDATE);
    expect(blankedCandidateSha256(candidate)).toBe(CANDIDATE);
    expect(() => assertContentSealedCandidate(slug, candidate)).not.toThrow();
    expect(runtime.runtimeArtifact).toMatchObject({ sourceRepository: "cbse-12-accountancy-topic-practice", sourceCommit: "542c235" });
    expect(createHash("sha256").update(readFileSync(join(ROOT, "src/data/cbse-12-accountancy-taxonomy.json"))).digest("hex")).toBe(runtime.taxonomy.sha256);
  });

  it.skipIf(!existsSync(sourceRootPath()))("rebuilds byte-identically from the pinned source workspace", async () => {
    const built = await buildRuntime();
    if (finalized) expect(JSON.stringify(reconstructCandidate(runtimeJson))).toBe(JSON.stringify(built.artifact));
    else expect(built.serialized).toBe(readFileSync(join(ROOT, "src/data/production/cbse-12-accountancy.json"), "utf8"));
  });

  it("frees 2023 (main and compartment): 616 questions", () => {
    expect(freeQuestionYears(slug)).toEqual([2023]);
    expect(runtime.questions.filter((question) => isPreviewQuestion(slug, question.id))).toHaveLength(616);
  });

  it("maps every alias, in another set or the set's other route paper, to its canonical question", () => {
    const block = (aliases as { banks: Record<string, Record<string, string>> }).banks[slug];
    expect(Object.keys(block)).toHaveLength(4450);
    const ids = new Set(runtime.questions.map((question) => question.id));
    for (const [alias, canonical] of Object.entries(block)) {
      expect(ids.has(canonical), alias).toBe(true);
      expect(currentQuestionId(slug, alias)).toBe(canonical);
    }
  });
});

describe("CBSE Class 12 Accountancy answers", () => {
  const answers = buildMcqAnswerMap(slug, runtime.questions);
  it("shows CBSE's key with the note on the ten disputed keys, never self-marked", () => {
    for (const id of DISPUTED) {
      const answer = answers.get(id);
      expect(answer?.answers, id).toHaveLength(1);
      expect(answer?.note, id).toMatch(/\S/);
      expect(runtime.excludedFromSelfMarkingIds).toContain(id);
    }
  });

  it("serves no key on the three 'full marks to all' items, and self-marks the bonus-shares questions", () => {
    expect([...runtime.excludedFromSelfMarkingIds].sort()).toEqual([...NOTICES, ...DISPUTED].sort());
    for (const id of NOTICES) expect(answers.has(id)).toBe(false);
    // Fixed in the source (e66da89): "bonus shares" is not a bonus-marks notice.
    for (const id of ["cbse12acc-2024-m-131-q28", "cbse12acc-2024-m-132-q29", "cbse12acc-2024-m-141-q15", "cbse12acc-2026-m-121-q3", "cbse12acc-2026-m-121-q3-or"]) {
      expect(answers.get(id)?.note ?? null, id).toBeNull();
      expect(answers.get(id)?.answers.length, id).toBe(1);
    }
    expect(runtime.questions.filter((question) => isMcqRow(slug, question))).toHaveLength(1182);
    expect(answers.size).toBe(1182 - NOTICES.length);
    // v2 (542c235): the 14 one-mark four-option items re-typed as MCQs self-mark with their key, but 2023 67/4/1 Q27.
    for (const [id, key] of [["cbse12acc-2023-m-141-q16", "D"], ["cbse12acc-2023-m-141-q3", "B"], ["cbse12acc-2023-m-241-q27-or", "C"], ["cbse12acc-2023-m-241-q30", "B"]]) expect(answers.get(id), id).toEqual({ answers: [key], note: null });
    expect(answers.get("cbse12acc-2025-m-151-q29-or")?.answers).toEqual(["A", "B", "D"]);
  });
});

describe("CBSE Class 12 Accountancy route tabs on the real rows", () => {
  const questions = normalizeBankQuestions(slug, runtime.questions);
  const route = (value: string) => questions.filter((question) => matchesCourseRoute(question.syllabusRoute, value));

  it("serves Part A in both routes and each option only in its own", () => {
    const shared = questions.filter((question) => question.syllabusRoute === "both");
    expect(shared).toHaveLength(1437);
    expect(shared.every((question) => question.paper === 1 && partA.includes(question.primaryTopic))).toBe(true);
    expect([route("afs").length, route("ca").length, route("all").length]).toEqual([1904, 1894, 2361]);
    expect(route("afs").filter((question) => isPreviewQuestion(slug, question.id))).toHaveLength(490);
    expect(route("ca").filter((question) => isPreviewQuestion(slug, question.id))).toHaveLength(497);
    expect(route("afs").every((question) => !optionII.includes(question.primaryTopic))).toBe(true);
    expect(route("ca").every((question) => !optionI.includes(question.primaryTopic))).toBe(true);
    // The route survives the public bank index the explorer loads.
    const hydrated = questions.map((question) => publicMetadataToQuestion(toPublicQuestionMetadata(question), slug));
    expect(hydrated.filter((question) => matchesCourseRoute(question.syllabusRoute, "ca"))).toHaveLength(1894);
  });

  it("lists Part A plus the route's own option as its chapters, all fourteen under All", () => {
    expect(getTopicOptions(route("afs"))).toEqual([...partA, ...optionI]);
    expect(getTopicOptions(route("ca"))).toEqual([...partA, ...optionII]);
    expect(getTopicOptions(questions)).toEqual([...cbseChapterOrder(slug)]);
    expect((taxonomyJson as { chapters: { label: string }[] }).chapters.map((chapter) => chapter.label)).toEqual([...cbseChapterOrder(slug)]);
  });

  it("lists topic 13 though no question is mainly on it: its 3 questions partly cover it", () => {
    expect(questions.filter((question) => question.primaryTopic === TOPIC_13)).toHaveLength(0);
    expect(filterQuestions(route("ca"), { topics: [TOPIC_13], mainTopicOnly: true })).toHaveLength(0);
    expect(filterQuestions(route("ca"), { topics: [TOPIC_13], mainTopicOnly: false })).toHaveLength(3);
  });

  it("narrows subtopics to the chosen chapter, in curriculum order", () => {
    const sections = CBSE_SUBTOPICS[slug]!;
    expect(Object.values(sections).flat()).toHaveLength(49);
    for (const question of questions) {
      const own = [question.primaryTopic, ...question.secondaryTopics].flatMap((topic) => sections[topic] ?? []);
      for (const subtopic of question.subtopics) expect(own, `${question.id} ${subtopic}`).toContain(subtopic);
    }
    const ratios = getSubtopicGroups(questions, ["Accounting Ratios"], []);
    expect(ratios.relevant).toEqual(sections["Accounting Ratios"].filter((label) => ratios.relevant.includes(label)));
  });
});

describe("CBSE Class 12 Accountancy storage plan", () => {
  it("plans a create-only upload of exactly the runtime's 5,509 crops under a new prefix", () => {
    const refs = new Set(runtime.questions.flatMap((question) => [...question.questionImages, ...question.markschemeImages]));
    expect(refs.size).toBe(5509);
    expect(manifest.originalCandidateRuntimeSha256).toBe(FIRST_CANDIDATE);
    expect(manifest.objectPrefix).toBe(`${PREFIX}/`);
    expect(manifest.assets.map((asset) => asset.objectKey.slice(manifest.objectPrefix.length)).sort()).toEqual([...refs].sort());
    expect(dryRun).toMatchObject({ r2Writes: 0, objects: 5509, uniqueKeys: 5509, mismatches: 0, localSha256ReHashed: 5509, sha256MatchesSegmentationRecord: 5509, bytes: manifest.assets.reduce((sum, asset) => sum + asset.size, 0) });
  });

  it("exposes a metadata-only private index", () => {
    expect(privateIndex.questions).toHaveLength(2361);
    const serialized = JSON.stringify(privateIndex);
    for (const field of ["accessibleText", "answer", "questionImages", "sourceQuestionUrl"]) expect(serialized).not.toContain(`"${field}"`);
  });
});
