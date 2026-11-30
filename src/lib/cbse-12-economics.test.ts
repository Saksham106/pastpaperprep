import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import runtimeJson from "@/data/production/cbse-12-economics.json";
import taxonomyJson from "@/data/cbse-12-economics-taxonomy.json";
import privateIndex from "@/data/private-index/cbse-12-economics.json";
import aliases from "@/data/question-id-aliases.json";
import manifestJson from "../../data/storage/cbse-12-economics.manifest.json";
import dryRun from "../../data/storage/cbse-12-economics.dry-run.json";
import { assertContentSealedCandidate, blankedCandidateSha256, RELEASE_BANKS } from "../../scripts/igcse-release.mjs";
import { buildRuntime, reconstructCandidate, sourceRootPath } from "../../scripts/generate-cbse-12-economics-runtime.mjs";
import { freeQuestionYears, isPreviewQuestion } from "@/lib/access";
import { getBank, getBillingBanks, isIGCSEReleaseBank, isPrivateBankIndexEnabled } from "@/lib/banks";
import { getCatalogBank, getCatalogBanksForDisplay, isPendingStoragePreview } from "@/lib/catalog";
import { CBSE_12_ECONOMICS_PARTS, CBSE_SUBTOPICS, cbseChapterOrder } from "@/lib/cbse";
import { defaultRouteSelection, matchesCourseRoute, routeConfigFor } from "@/lib/course-route";
import { HELD_BANKS } from "@/lib/held-banks.mjs";
import { buildMcqAnswerMap, isMcqRow } from "@/lib/mcq-answer-letters";
import { inferredPdfDpiForBank } from "@/lib/pdf-export";
import { PRIVATE_RUNTIME_OBJECT_PREFIXES } from "@/lib/private-runtime-mapping";
import { publicMetadataToQuestion, toPublicQuestionMetadata } from "@/lib/question-index";
import { currentQuestionId } from "@/lib/question-id-aliases";
import { normalizeBankQuestions } from "@/lib/questions";
import { getSubtopicGroups, getTopicOptions } from "@/lib/taxonomy-router";
import { assessmentGuideFor } from "@/lib/assessment-guides";

const ROOT = process.cwd();
const slug = "cbse-12-economics";
const CANDIDATE = "c507a7c5c2505bfe56eac8f2db7f7601823b2d261c66288c4250b331fbaf3935";
const PREFIX = "cbse-12-economics/releases/full1438-v1-c507a7c5c250";
type Row = Record<string, unknown> & { id: string; year: number; format: string; zone: string; primaryTopic: string; accessibleText: string; sourceQuestionUrl: string; questionImages: string[]; markschemeImages: string[] };
const runtime = runtimeJson as unknown as { questionCount: number; paperCount: number; years: string; heldQuestionIds: string[]; excludedFromSelfMarkingIds: string[]; paperFacts: Record<string, { totalMarks: number }>; assetVerification: string; runtimeArtifact: { originalCandidateRuntimeSha256: string; sourceCommit: string; sourceRepository: string }; taxonomy: { sha256: string }; questions: Row[] };
const manifest = manifestJson as unknown as { objectPrefix: string; originalCandidateRuntimeSha256: string; assets: { objectKey: string; size: number }[] };
const finalized = runtime.assetVerification === "verified_readback";
const PRODUCTION = { NODE_ENV: "production", PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS: "true", PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED: "true" };
const PREVIEW = { NODE_ENV: "development", PASTPAPERPREP_PREVIEW_PENDING_BANKS: "true" };

describe("CBSE Class 12 Economics: live in the private release lane", () => {
  it("is live and sold under the shared release gate (switched on 2026-11-29), with its real counts", () => {
    expect(getCatalogBank(slug)).toMatchObject({ questionCount: 1438, paperCount: 75, years: "2023-2026", productId: "bank_cbse_12_economics", subject: "Economics" });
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

describe("CBSE Class 12 Economics runtime", () => {
  it("ships 1,438 questions from all 75 sets, holding 6, never a visually-impaired replacement", () => {
    expect(runtime.questionCount).toBe(1438);
    expect(runtime.paperCount).toBe(75);
    expect(runtime.years).toBe("2023-2026");
    expect(runtime.heldQuestionIds).toHaveLength(6);
    expect(runtime.paperFacts[1].totalMarks).toBe(80);
    const served = new Set(runtime.questions.map((question) => question.id));
    expect(runtime.heldQuestionIds.some((id) => served.has(id))).toBe(false);
    expect(runtime.questions.every((question) => /^58\/[0-9A-Z]+\/\d$/.test(question.zone))).toBe(true);
    expect(runtime.questions.every((question) => question.sourceQuestionUrl.startsWith("https://www.cbse.gov.in/"))).toBe(true);
    expect(runtime.questions.filter((question) => /visually impaired/i.test(question.accessibleText))).toEqual([]);
    expect(runtime.questions.filter((question) => question.format === "multiple_choice")).toHaveLength(571);
  });

  it("is sealed to its pinned, content-derived candidate", () => {
    const candidate = finalized ? reconstructCandidate(runtimeJson) : runtimeJson;
    expect(runtime.runtimeArtifact.originalCandidateRuntimeSha256).toBe(CANDIDATE);
    expect(blankedCandidateSha256(candidate)).toBe(CANDIDATE);
    expect(() => assertContentSealedCandidate(slug, candidate)).not.toThrow();
    expect(runtime.runtimeArtifact).toMatchObject({ sourceRepository: "cbse-12-economics-topic-practice", sourceCommit: "edef432" });
    expect(createHash("sha256").update(readFileSync(join(ROOT, "src/data/cbse-12-economics-taxonomy.json"))).digest("hex")).toBe(runtime.taxonomy.sha256);
  });

  it.skipIf(!existsSync(sourceRootPath()))("rebuilds byte-identically from the pinned source workspace", async () => {
    const built = await buildRuntime();
    if (finalized) expect(JSON.stringify(reconstructCandidate(runtimeJson))).toBe(JSON.stringify(built.artifact));
    else expect(built.serialized).toBe(readFileSync(join(ROOT, "src/data/production/cbse-12-economics.json"), "utf8"));
  });

  it("frees 2023 (main and compartment): 391 questions", () => {
    expect(freeQuestionYears(slug)).toEqual([2023]);
    expect(runtime.questions.filter((question) => isPreviewQuestion(slug, question.id))).toHaveLength(391);
  });

  it("maps every alias set's question to its canonical question", () => {
    const block = (aliases as { banks: Record<string, Record<string, string>> }).banks[slug];
    expect(Object.keys(block)).toHaveLength(1647);
    const ids = new Set(runtime.questions.map((question) => question.id));
    for (const [alias, canonical] of Object.entries(block)) {
      expect(ids.has(canonical), alias).toBe(true);
      expect(currentQuestionId(slug, alias)).toBe(canonical);
    }
  });

  it("serves CBSE's key on every MCQ but the one scheme-notice item, with any listed letter on multi-letter keys", () => {
    const answers = buildMcqAnswerMap(slug, runtime.questions);
    expect(runtime.questions.filter((question) => isMcqRow(slug, question))).toHaveLength(571);
    expect(runtime.excludedFromSelfMarkingIds).toEqual(["cbse12e-2024-m-131-q19"]);
    expect(answers.has("cbse12e-2024-m-131-q19")).toBe(false);
    expect(answers.size).toBe(570);
    expect(answers.get("cbse12e-2023-m-141-q7")).toEqual({ answers: ["C", "D"], note: null });
    expect(answers.get("cbse12e-2025-m-171-q18")).toEqual({ answers: ["B", "C", "D"], note: null });
  });
});

describe("CBSE Class 12 Economics part tabs on the real rows", () => {
  const questions = normalizeBankQuestions(slug, runtime.questions);
  it("offers Macroeconomics, Indian Economic Development and All, opening on All", () => {
    expect(routeConfigFor(slug)!.options.map((option) => [option.id, option.label])).toEqual([["macro", "Macroeconomics"], ["ied", "Indian Economic Development"]]);
    expect(defaultRouteSelection(slug)).toBe("all");
    expect(CBSE_12_ECONOMICS_PARTS.map((part) => part.chapters.length)).toEqual([5, 8]);
  });

  it("puts each question under its chapter's part, and each part lists only its own chapters", () => {
    const macro = questions.filter((question) => matchesCourseRoute(question.syllabusRoute, "macro"));
    const ied = questions.filter((question) => matchesCourseRoute(question.syllabusRoute, "ied"));
    expect([macro.length, ied.length]).toEqual([742, 696]);
    expect(macro.length + ied.length).toBe(1438);
    expect(macro.every((question) => CBSE_12_ECONOMICS_PARTS[0].chapters.includes(question.primaryTopic))).toBe(true);
    expect(ied.every((question) => CBSE_12_ECONOMICS_PARTS[1].chapters.includes(question.primaryTopic))).toBe(true);
    // One question crosses parts (a national-income question that also counts green GDP); the tab still lists only its
    // own chapters (QuestionExplorer filters the picker by the tab, tested in cbse-routes.test.tsx).
    expect(getTopicOptions(macro).filter((topic) => !CBSE_12_ECONOMICS_PARTS[0].chapters.includes(topic))).toEqual(["Environment and Sustainable Development"]);
    // The part survives the public bank index the explorer loads.
    const hydrated = questions.map((question) => publicMetadataToQuestion(toPublicQuestionMetadata(question), slug));
    expect(hydrated.filter((question) => matchesCourseRoute(question.syllabusRoute, "ied"))).toHaveLength(696);
  });

  it("routes by chapter, not printed section: an IED question printed in Section A lists under Indian Economic Development", () => {
    // 2025 Set 58/7/1 Q17 (MSMEs): every mark is for IED content (confirmed by the Economics session, 2026-11-29).
    const q17 = questions.find((question) => question.id === "cbse12e-2025-m-171-q17")!;
    expect(q17.primaryTopic).toBe("Indian Economy 1950–1990");
    expect(matchesCourseRoute(q17.syllabusRoute, "ied")).toBe(true);
    expect(matchesCourseRoute(q17.syllabusRoute, "macro")).toBe(false);
  });

  it("presents the tabs and the paper guide as curriculum parts, never as Section A / Section B", () => {
    const config = routeConfigFor(slug)!;
    expect(JSON.stringify([config.name, config.allLabel, config.allDetail, config.options])).not.toMatch(/section/i);
    expect(JSON.stringify(assessmentGuideFor(getCatalogBank(slug)!))).not.toMatch(/section [ab]\b/i);
  });

  it("lists the thirteen chapters in curriculum order and narrows subtopics to the chosen chapter", () => {
    expect(getTopicOptions(questions)).toEqual([...cbseChapterOrder(slug)]);
    expect((taxonomyJson as { chapters: { label: string }[] }).chapters.map((chapter) => chapter.label)).toEqual([...cbseChapterOrder(slug)]);
    const sections = CBSE_SUBTOPICS[slug]!;
    expect(Object.values(sections).flat()).toHaveLength(41);
    for (const question of questions) {
      const own = [question.primaryTopic, ...question.secondaryTopics].flatMap((topic) => sections[topic] ?? []);
      for (const subtopic of question.subtopics) expect(own, `${question.id} ${subtopic}`).toContain(subtopic);
    }
    const money = getSubtopicGroups(questions, ["Money and Banking"], []);
    expect(money.relevant).toEqual(sections["Money and Banking"].filter((label) => money.relevant.includes(label)));
  });
});

describe("CBSE Class 12 Economics storage plan", () => {
  it("plans a create-only upload of exactly the runtime's 3,218 crops under a new prefix", () => {
    const refs = new Set(runtime.questions.flatMap((question) => [...question.questionImages, ...question.markschemeImages]));
    expect(refs.size).toBe(3218);
    expect(manifest.originalCandidateRuntimeSha256).toBe(CANDIDATE);
    expect(manifest.objectPrefix).toBe(`${PREFIX}/`);
    expect(manifest.assets.map((asset) => asset.objectKey.slice(manifest.objectPrefix.length)).sort()).toEqual([...refs].sort());
    expect(dryRun).toMatchObject({ r2Writes: 0, objects: 3218, uniqueKeys: 3218, mismatches: 0, localSha256ReHashed: 3218, sha256MatchesSegmentationRecord: 3218, bytes: manifest.assets.reduce((sum, asset) => sum + asset.size, 0) });
  });

  it("exposes a metadata-only private index", () => {
    expect(privateIndex.questions).toHaveLength(1438);
    const serialized = JSON.stringify(privateIndex);
    for (const field of ["accessibleText", "answer", "questionImages", "sourceQuestionUrl"]) expect(serialized).not.toContain(`"${field}"`);
  });
});
