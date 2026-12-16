#!/usr/bin/env node
/**
 * Build the IB Psychology HL and SL candidate runtimes from the pinned source workspace.
 *
 * Inputs (SHA-256 pinned; any drift fails closed), all under the source workspace (ib-psychology-topic-practice):
 *   data/segmentation/full/questions.json   431 records, May 2019 to May 2026 (old guide, first assessment 2019): P1 SAQs and
 *                                           ERQs, P2 option ERQs, HL P3. Identical prompts printed in several papers (HL and SL,
 *                                           or two time zones) are one record; `appearances` lists every printing.
 *   data/segmentation/full/stimuli.json     10 Paper 3 stimulus sets
 *   data/segmentation/full/markbands.json   23 shared markband sets (9-mark SAQ, 22-mark ERQ criteria, Paper 3)
 *   data/segmentation/full/papers.json      96 segmented papers (printed maxima)
 *   data/classification/final-labels.json   431 labels (primary, secondaries, mark allocation)
 *   data/taxonomy/labels.json               self-reviewed tree (2026-12-16): the 2027 guide's topics, then 5 earlier-syllabus topics
 *   data/taxonomy/paper-filters.json        Paper 1 / Paper 2 / Paper 3 (HL only)
 *   data/acquisition-manifest.json          the kept source files; every source URL must be listed there
 *
 * Writes, per bank (HL holds every record printed in an HL paper, SL every record printed in an SL paper):
 *   src/data/production/<bank>.json           candidate runtime
 *   src/data/private-index/<bank>.json        metadata-only private index
 * and one shared student taxonomy, src/data/ib-psychology-taxonomy.json. The runtimes stay candidates until the R2 upload
 * receipt exists and `generate-igcse-release.mjs --finalize <bank>` seals them.
 *
 * A record's home paper in a bank is its first printing at that level (time zones in order); its other printings at that
 * level are `alsoIn`, so the year, session and time-zone filters find it under each one.
 *
 * Shared objects: a Paper 3 stimulus is stored once under stimuli/<stimulus_id>/<file>.webp and a markband set once under
 * markbands/<markband_id>/<file>.webp. A question's images are the stimulus crops then its own crops; its mark scheme is its
 * own crops then the markband crops (the SAQ markbands, or the ERQ criteria A to E).
 */
import { createHash } from "node:crypto";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export const BANKS = {
  "ib-psychology-hl": { level: "HL", rows: 402, papers: 55, course: "IB Psychology HL" },
  "ib-psychology-sl": { level: "SL", rows: 372, papers: 45, course: "IB Psychology SL" },
};
export const RIGHTS_STATUS = "user_attested_rights_authorized";
export const CANDIDATE_PUBLICATION_STATUS = "authorized_production_candidate";
export const DEFAULT_SOURCE_ROOT = "/Users/sakshamgoel/Documents/ProjectsInternships/ib-psychology-topic-practice";
export const SOURCE_COMMIT = "68f41ae";
export const SOURCE_SHA256 = {
  questions: "61e2097a0708104b0093b86d557e279713cbc851cd38aec02ffe17a8d8321067",
  stimuli: "89bb6b8d9342e1e3e858a40a2d27486956d3ca9cd5c580bbea8c4c6132646fa7",
  markbands: "4079d9c082f2c3d68bbe091f8c9e8b57b2aaa93cf9ad198b6fc41572afeec87e",
  papers: "7325b89c2d242d236cbc8cbe01aa87fcafd813da1876b8979839b9f0c197ff7d",
  labels: "cf69f5af37b5c56a798f504007b3102961bbe6ac4e79fb9281b07fa0d25c8a37",
  taxonomy: "57713c196061b61a9f7269cc556d43fa5a0711021004cced15a2bd6de20083eb",
  paperFilters: "52af115cea613b8525a3a9d175c650222e8d6a06c2cfaa148b85f55a97ab5734",
  acquisitionManifest: "52c022ab3c4302994249dfbc9a2c37ce737dfbfd370d063c1bf05674e38493b9",
};
export const EXPECTED = { sourceQuestions: 431, papers: 96, stimuli: 10, markbands: 23, years: "2019-2026", sections: { HL: 40, SL: 35 } };
export const TAXONOMY_OUTPUT = "src/data/ib-psychology-taxonomy.json";
const MONTHS = { May: "May", November: "November" };
/** Sessions whose SL Paper 2 question paper no host has (see toQuestion). */
export const SL_PAPER_2_GAP_SESSIONS = new Set(["2021-May", "2021-November", "2022-May", "2022-November"]);
const SL_PAPER_2_MAX = 22;

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

export function sourceRootPath(environment = process.env) {
  return environment.PASTPAPERPREP_IB_PSYCHOLOGY_SOURCE_ROOT?.trim() || DEFAULT_SOURCE_ROOT;
}

async function pinned(sourceRoot, relative, expected) {
  const bytes = await readFile(path.join(sourceRoot, relative));
  const actual = sha256(bytes);
  if (actual !== expected && process.env.IB_PSYCHOLOGY_PRINT_PINS !== "1") throw new Error(`IB Psychology source ${relative} SHA-256 ${actual} != pinned ${expected}`);
  if (process.env.IB_PSYCHOLOGY_PRINT_PINS === "1") console.error(`${relative} ${actual}`);
  return JSON.parse(bytes.toString("utf8"));
}

/**
 * Student-facing tree, shared by both banks: the 2027 guide's topics in guide order (approaches, research methodology, the
 * four contexts, the HL extensions), then the five earlier-syllabus topics, each holding the old-guide content the 2027
 * guide does not cover cleanly. A section's `banks` lists the banks whose questions carry it: a bank's picker shows only those.
 */
export function studentTaxonomy(source, usedByBank) {
  const labels = source.labels;
  for (let i = 1; i < labels.length; i += 1) if (!(labels[i].order > labels[i - 1].order)) throw new Error("IB Psychology taxonomy labels are not in order");
  const banksFor = (id) => Object.keys(usedByBank).filter((bank) => usedByBank[bank].has(id));
  const section = (label) => ({ id: label.id, code: label.code, label: label.label, official: true, era: label.era, scope: label.scope, banks: banksFor(label.id) });
  const heads = labels.filter((label) => label.level === "topic");
  const earlierStart = heads.findIndex((head) => head.era === "2019");
  if (earlierStart < 1 || heads.slice(earlierStart).some((head) => head.era !== "2019")) throw new Error("IB Psychology earlier-syllabus topics must come last");
  const topics = heads.map((head) => {
    const sections = labels.filter((label) => label.level === "subtopic" && label.parent_id === head.id).map(section);
    if (!sections.length) throw new Error(`IB Psychology topic ${head.id} has no sections`);
    return {
      id: head.id, code: head.code, label: head.label, official: true, era: head.era, scope: head.scope ?? "SL+HL",
      banks: Object.keys(usedByBank).filter((bank) => sections.some((entry) => entry.banks.includes(bank))), sections,
    };
  });
  if (topics.reduce((sum, entry) => sum + entry.sections.length, 0) !== labels.filter((label) => label.level === "subtopic").length) throw new Error("IB Psychology taxonomy lost a section");
  return {
    artifact: "ib_psychology_student_taxonomy",
    version: "ib_psychology_source_backed_taxonomy@1",
    boardcode: "IB Psychology",
    note: "The 2027 guide's topics come first (approaches, research methodology, contexts, HL extensions). Questions from 2019-2026 papers sit under a 2027 topic only where they map cleanly; the rest keep their earlier-syllabus topic, listed last. A bank's picker shows only the sections that carry at least one of its questions.",
    sourceTaxonomyPath: "data/taxonomy/labels.json",
    sourceTaxonomySHA256: SOURCE_SHA256.taxonomy,
    topics,
  };
}

const ownKey = (kind, questionId, asset) => {
  const prefix = kind === "questions" ? "q" : "ms";
  const match = new RegExp(`^assets/${questionId}/(${prefix}-p\\d+-\\d+\\.webp)$`).exec(asset.path);
  if (!match) throw new Error(`Unexpected IB Psychology ${kind} asset path: ${asset.path}`);
  return `${kind}/${questionId}/${match[1]}`;
};
const sharedKey = (kind, id, asset) => {
  const prefix = kind === "stimuli" ? "stim" : "mb";
  const match = new RegExp(`^assets/${kind}/${id}/(${prefix}-p\\d+-\\d+\\.webp)$`).exec(asset.path);
  if (!match) throw new Error(`Unexpected IB Psychology ${kind} asset path: ${asset.path}`);
  return `${kind}/${id}/${match[1]}`;
};

/** The printings of a record at one level, time zones in order: the first is its home paper in that bank. */
export function printingsAt(question, level) {
  const tzOrder = (tz) => Number(String(tz).replace(/^TZ/, ""));
  return question.appearances.filter((entry) => entry.level === level).sort((a, b) => tzOrder(a.tz) - tzOrder(b.tz) || a.paper_id.localeCompare(b.paper_id));
}

function toQuestion(bank, question, context) {
  const { papers, label, sections, stimulus, markband, provenance } = context;
  const level = BANKS[bank].level;
  // No host has the SL Paper 2 question papers for May/Nov 2021 and May/Nov 2022. SL sat the same option questions as
  // HL (one essay instead of two), so those records serve SL from the HL printing, with the SL paper's 22-mark maximum.
  const fromHlPrinting = level === "SL" && question.paper === 2 && !printingsAt(question, "SL").length && SL_PAPER_2_GAP_SESSIONS.has(`${question.year}-${question.month}`);
  const printings = printingsAt(question, fromHlPrinting ? "HL" : level);
  if (!printings.length) throw new Error(`IB Psychology ${question.id} has no ${level} printing`);
  const [home, ...others] = printings;
  const paper = papers.get(home.paper_id);
  if (!paper) throw new Error(`IB Psychology ${question.id} has no paper ${home.paper_id}`);
  // HL-only labels (the HL extensions, HL data analysis) never reach the SL bank; an SL-serving primary is SL+HL by construction.
  const codes = [label.primary, ...label.secondaries].filter((code) => level === "HL" || !label.hl_only_codes.includes(code));
  if (codes[0] !== label.primary) throw new Error(`IB Psychology ${question.id}: an SL row has an HL-only primary`);
  if (new Set(codes).size !== codes.length) throw new Error(`IB Psychology ${question.id} repeats a label`);
  const resolved = codes.map((code) => {
    const hit = sections.get(code);
    if (!hit) throw new Error(`IB Psychology ${question.id} uses unknown section ${code}`);
    return hit;
  });
  if (label.marks !== question.marks || !(question.marks > 0)) throw new Error(`IB Psychology ${question.id} label marks ${label.marks} != ${question.marks}`);
  if (JSON.stringify([...label.banks].sort()) !== JSON.stringify([...question.serves_banks].sort())) throw new Error(`IB Psychology ${question.id} label banks disagree with the segmentation`);
  const month = MONTHS[question.month];
  if (!month) throw new Error(`Unknown IB Psychology session: ${question.month}`);
  if (![1, 2, 3].includes(question.paper)) throw new Error(`IB Psychology ${question.id} paper ${question.paper}`);
  if (question.paper === 3 && bank !== "ib-psychology-hl") throw new Error(`IB Psychology ${question.id}: Paper 3 is HL only`);
  if (fromHlPrinting && paper.printed_max !== 44) throw new Error(`IB Psychology ${paper.paper_id}: expected the 44-mark HL Paper 2`);
  if (!(paper.printed_max > 0)) throw new Error(`IB Psychology ${paper.paper_id} has no printed total`);
  for (const entry of printings) {
    const printed = papers.get(entry.paper_id);
    if (!printed || printed.level !== (fromHlPrinting ? "HL" : level) || printed.year !== question.year || printed.month !== question.month || printed.paper !== question.paper) throw new Error(`IB Psychology ${question.id} printing ${entry.paper_id} is not in its session and paper`);
  }

  const own = question.question_images.map((asset) => ownKey("questions", question.id, asset));
  const ownHashes = question.question_images.map((asset) => asset.sha256);
  const ms = question.markscheme_images.map((asset) => ownKey("markschemes", question.id, asset));
  const msHashes = question.markscheme_images.map((asset) => asset.sha256);
  if (!own.length || !ms.length) throw new Error(`IB Psychology ${question.id} is missing crops`);
  if (Boolean(question.stimulus_id) !== Boolean(stimulus)) throw new Error(`IB Psychology ${question.id} stimulus reference drifted`);
  if (stimulus && !stimulus.used_by.includes(question.id)) throw new Error(`IB Psychology ${question.id} is not listed as a user of ${stimulus.stimulus_id}`);
  if (Boolean(question.markband_id) !== Boolean(markband)) throw new Error(`IB Psychology ${question.id} markband reference drifted`);
  if (markband && !markband.used_by.includes(question.id)) throw new Error(`IB Psychology ${question.id} is not listed as a user of ${markband.markband_id}`);
  if (stimulus && !stimulus.text?.trim()) throw new Error(`IB Psychology ${stimulus.stimulus_id} has no text`);
  const stimulusImages = stimulus ? stimulus.images.map((asset) => sharedKey("stimuli", stimulus.stimulus_id, asset)) : [];
  const stimulusHashes = stimulus ? stimulus.images.map((asset) => asset.sha256) : [];
  const bandImages = markband ? markband.images.map((asset) => sharedKey("markbands", markband.markband_id, asset)) : [];
  const bandHashes = markband ? markband.images.map((asset) => asset.sha256) : [];

  const questionImages = [...stimulusImages, ...own];
  const markschemeImages = [...ms, ...bandImages];
  const questionImageHashes = [...stimulusHashes, ...ownHashes];
  const markschemeImageHashes = [...msHashes, ...bandHashes];

  const [primary] = resolved;
  const secondaryTopics = [...new Map(resolved.slice(1).map((hit) => hit.topic).filter((topic) => topic.id !== primary.topic.id).map((topic) => [topic.id, topic])).values()];
  const subtopics = [...new Set(resolved.map((hit) => hit.section.label))];
  const alsoIn = others.filter((entry) => entry.paper_id !== home.paper_id).map((entry) => ({ year: question.year, session: month, zone: entry.tz, paper: question.paper }));
  return {
    id: question.id,
    canonicalId: question.id,
    bankSlug: bank,
    paperId: home.paper_id,
    number: home.number,
    paper: question.paper,
    year: question.year,
    session: month,
    zone: home.tz,
    timezone: home.tz,
    ...(alsoIn.length ? { alsoIn } : {}),
    level,
    component: `P${question.paper}`,
    courseEra: "2019",
    era: "2019",
    subject: "Psychology",
    course: BANKS[bank].course,
    primaryTopic: primary.topic.label,
    primaryTopicId: primary.topic.id,
    secondaryTopics: secondaryTopics.map((topic) => topic.label),
    secondaryTopicIds: secondaryTopics.map((topic) => topic.id),
    subtopics,
    detailedSubtopics: subtopics,
    secondarySubtopics: subtopics.slice(1),
    skills: [],
    assessmentObjectives: [],
    syllabusScope: question.paper === 3 ? "HL" : null,
    marks: question.marks,
    maxMarks: fromHlPrinting ? SL_PAPER_2_MAX : paper.printed_max,
    marksSource: "printed_question_paper",
    summary: question.text.slice(0, 220),
    // A Paper 3 question carries its stimulus as text, after its own text; the summary and search stay the question alone.
    accessibleText: stimulus ? `${question.text}\n\nStimulus:\n${stimulus.text.trim()}` : question.text,
    ...(stimulus ? { searchSourceText: question.text } : {}),
    ...(stimulus ? { stimulusId: stimulus.stimulus_id, stimulusImageCount: stimulusImages.length, stimulusKey: sha256(stimulusHashes.join("\n")).slice(0, 16) } : {}),
    ...(markband ? { markbandId: markband.markband_id, markbandKind: markband.kind } : {}),
    questionImages,
    markschemeImages,
    questionImageHashes,
    markschemeImageHashes,
    officialMarkscheme: { images: markschemeImages, imageHashes: markschemeImageHashes },
    officialCodeRefs: codes,
    sourceQuestionUrl: provenance(home.paper_id).question,
    sourceMarkSchemeUrl: provenance(home.paper_id).markscheme,
    sourceType: "actual_past_paper",
    sourceId: question.id,
    publicationStatus: CANDIDATE_PUBLICATION_STATUS,
    classificationReviewStatus: "candidate_not_approved",
    classificationProvenance: {
      selectedSource: "final-labels",
      labelSource: label.source,
      primaryCode: label.primary,
      secondaryCodes: codes.slice(1),
      markAllocation: label.mark_allocation,
      taxonomyPath: TAXONOMY_OUTPUT,
    },
    marks_ready: true,
    rightsStatus: RIGHTS_STATUS,
  };
}

/** Deterministic self-seal: candidate hash over the artifact with the seal fields blanked, then the runtime self-hash. */
export function seal(artifact) {
  const blanked = (fields) => JSON.stringify({
    ...artifact,
    runtimeArtifact: {
      ...artifact.runtimeArtifact,
      sourceCandidateSha256: fields.includes("candidate") ? null : artifact.runtimeArtifact.sourceCandidateSha256,
      originalCandidateRuntimeSha256: fields.includes("candidate") ? null : artifact.runtimeArtifact.originalCandidateRuntimeSha256,
      runtimeSha256: fields.includes("runtime") ? null : artifact.runtimeArtifact.runtimeSha256,
    },
  });
  const candidate = sha256(blanked(["candidate", "runtime"]));
  artifact.runtimeArtifact.sourceCandidateSha256 = candidate;
  artifact.runtimeArtifact.originalCandidateRuntimeSha256 = candidate;
  artifact.runtimeArtifact.runtimeSha256 = sha256(blanked(["runtime"]));
  return { candidate, runtime: artifact.runtimeArtifact.runtimeSha256 };
}

export async function buildRuntimes({ sourceRoot = sourceRootPath() } = {}) {
  const segmentation = await pinned(sourceRoot, "data/segmentation/full/questions.json", SOURCE_SHA256.questions);
  const stimuliFile = await pinned(sourceRoot, "data/segmentation/full/stimuli.json", SOURCE_SHA256.stimuli);
  const markbandsFile = await pinned(sourceRoot, "data/segmentation/full/markbands.json", SOURCE_SHA256.markbands);
  const papersFile = await pinned(sourceRoot, "data/segmentation/full/papers.json", SOURCE_SHA256.papers);
  const finalLabels = await pinned(sourceRoot, "data/classification/final-labels.json", SOURCE_SHA256.labels);
  const sourceTaxonomy = { labels: await pinned(sourceRoot, "data/taxonomy/labels.json", SOURCE_SHA256.taxonomy) };
  await pinned(sourceRoot, "data/taxonomy/paper-filters.json", SOURCE_SHA256.paperFilters);
  const acquisition = await pinned(sourceRoot, "data/acquisition-manifest.json", SOURCE_SHA256.acquisitionManifest);

  const questions = segmentation.questions;
  if (questions.length !== EXPECTED.sourceQuestions || new Set(questions.map((question) => question.id)).size !== EXPECTED.sourceQuestions) throw new Error(`IB Psychology source has ${questions.length} questions`);
  if (papersFile.papers.length !== EXPECTED.papers || papersFile.papers.some((paper) => paper.issues.length)) throw new Error("IB Psychology papers drifted");
  if (finalLabels.labels.length !== EXPECTED.sourceQuestions || new Set(finalLabels.labels.map((label) => label.id)).size !== EXPECTED.sourceQuestions) throw new Error("IB Psychology labels do not cover the source questions once each");
  const labels = new Map(finalLabels.labels.map((label) => [label.id, label]));
  const papers = new Map(papersFile.papers.map((paper) => [paper.paper_id, paper]));
  const stimuli = new Map(stimuliFile.stimuli.map((entry) => [entry.stimulus_id, entry]));
  const markbands = new Map(markbandsFile.markbands.map((entry) => [entry.markband_id, entry]));
  if (stimuli.size !== EXPECTED.stimuli || markbands.size !== EXPECTED.markbands) throw new Error("IB Psychology shared sets drifted");

  // Every source URL must be one of the kept files, with the bytes the segmentation read.
  const acquired = new Map(acquisition.papers.map((paper) => [paper.id, paper]));
  const provenance = (paperId) => {
    const paper = papers.get(paperId);
    const entry = acquired.get(paper?.manifest_id);
    if (!entry || !entry.qp?.url || !entry.ms?.url) throw new Error(`IB Psychology ${paperId} is not a kept source pair`);
    if (entry.qp.sha256 !== paper.qp_sha256 || entry.ms.sha256 !== paper.ms_sha256) throw new Error(`IB Psychology ${paperId} source hashes disagree with the acquisition manifest`);
    return { question: entry.qp.url, markscheme: entry.ms.url };
  };

  const draft = studentTaxonomy(sourceTaxonomy, Object.fromEntries(Object.keys(BANKS).map((bank) => [bank, new Set()])));
  const sections = new Map(draft.topics.flatMap((topic) => topic.sections.map((section) => [section.id, { topic, section }])));
  const usedByBank = Object.fromEntries(Object.keys(BANKS).map((bank) => [bank, new Set()]));
  const bankOf = (level) => Object.keys(BANKS).find((slug) => BANKS[slug].level === level);
  for (const question of questions) {
    const label = labels.get(question.id);
    if (!label) throw new Error(`IB Psychology ${question.id} has no final label`);
    if (!question.serves_banks.length || question.serves_banks.some((level) => !bankOf(level))) throw new Error(`IB Psychology ${question.id} serves ${question.serves_banks}`);
    for (const level of question.serves_banks) {
      for (const code of [label.primary, ...label.secondaries]) if (level === "HL" || !label.hl_only_codes.includes(code)) usedByBank[bankOf(level)].add(code);
    }
  }
  const taxonomy = studentTaxonomy(sourceTaxonomy, usedByBank);
  const taxonomySerialized = `${JSON.stringify(taxonomy, null, 2)}\n`;
  const taxonomyFileSha = sha256(taxonomySerialized);

  const built = {};
  for (const [bank, config] of Object.entries(BANKS)) {
    const rows = [];
    for (const question of questions) {
      if (!question.serves_banks.includes(config.level)) continue;
      rows.push(toQuestion(bank, question, {
        papers,
        label: labels.get(question.id),
        sections,
        stimulus: question.stimulus_id ? stimuli.get(question.stimulus_id) : null,
        markband: question.markband_id ? markbands.get(question.markband_id) : null,
        provenance,
      }));
    }
    if (rows.length !== config.rows) throw new Error(`${bank} rows ${rows.length} != ${config.rows}`);
    if (new Set(rows.map((row) => row.id)).size !== rows.length) throw new Error(`${bank} question ids are not unique`);
    const paperIds = new Set(rows.map((row) => row.paperId));
    if (paperIds.size !== config.papers) throw new Error(`${bank} papers ${paperIds.size} != ${config.papers}`);
    const years = rows.map((row) => row.year);
    const yearRange = `${Math.min(...years)}-${Math.max(...years)}`;
    if (yearRange !== EXPECTED.years) throw new Error(`${bank} years ${yearRange}`);
    const shown = new Set(rows.flatMap((row) => row.officialCodeRefs));
    if (shown.size !== EXPECTED.sections[config.level]) throw new Error(`${bank} shows ${shown.size} sections`);

    const artifact = {
      version: `${bank}-full${rows.length}-v1`,
      releaseStatus: CANDIDATE_PUBLICATION_STATUS,
      rightsStatus: RIGHTS_STATUS,
      sourceType: "actual_past_paper",
      specimenQuestionsIncluded: false,
      liveOnlyUnderReleaseGate: true,
      years: yearRange,
      paperCount: paperIds.size,
      questionCount: rows.length,
      marks_ready: true,
      sourceCandidate: {
        paths: ["data/classification/final-labels.json"],
        sha256: [SOURCE_SHA256.labels],
        questionCount: rows.length,
      },
      taxonomy: { path: TAXONOMY_OUTPUT, version: taxonomy.version, sha256: taxonomyFileSha },
      questions: rows,
      publicationStatus: CANDIDATE_PUBLICATION_STATUS,
      assetVerification: "pending_upload",
      runtimeArtifact: {
        schemaVersion: "igcse-production-runtime-v1",
        sourceRepository: "ib-psychology-topic-practice",
        sourceCommit: SOURCE_COMMIT,
        sourceSha256: SOURCE_SHA256,
        sourceCandidateSha256: null,
        releaseTaxonomySha256: taxonomyFileSha,
        runtimeTaxonomySha256: sha256(JSON.stringify(taxonomy)),
        publicationStatus: CANDIDATE_PUBLICATION_STATUS,
        rightsStatus: RIGHTS_STATUS,
        assetVerification: "pending_upload",
        assetManifestSha256: null,
        storageReceiptSha256: null,
        contentSha256: sha256(JSON.stringify(rows)),
        marksReady: true,
        marksRepairStatus: "verified_against_print",
        marksRepairUnresolvedCount: 0,
        originalCandidateRuntimeSha256: null,
        runtimeSha256: null,
      },
    };
    const seals = seal(artifact);
    built[bank] = {
      artifact,
      serialized: `${JSON.stringify(artifact, null, 2)}\n`,
      seals,
      report: {
        status: "PASS", bank, rows: rows.length, papers: paperIds.size, years: yearRange, sectionsShown: shown.size,
        runtimeAssetRefs: new Set(rows.flatMap((row) => [...row.questionImages, ...row.markschemeImages])).size,
      },
    };
  }
  return { banks: built, taxonomy, taxonomySerialized, sourceRoot };
}

/** Local-only check: every referenced crop exists under the source workspace and has the SHA-256 the segmentation recorded. */
export async function verifyCropFiles(built, sourceRoot) {
  const segmentation = JSON.parse(await readFile(path.join(sourceRoot, "data/segmentation/full/questions.json"), "utf8"));
  const stimuli = JSON.parse(await readFile(path.join(sourceRoot, "data/segmentation/full/stimuli.json"), "utf8"));
  const markbands = JSON.parse(await readFile(path.join(sourceRoot, "data/segmentation/full/markbands.json"), "utf8"));
  const assets = [
    ...segmentation.questions.flatMap((question) => [...question.question_images, ...question.markscheme_images]),
    ...stimuli.stimuli.flatMap((entry) => entry.images),
    ...markbands.markbands.flatMap((entry) => entry.images),
  ];
  const seen = new Set();
  let checked = 0;
  for (const asset of assets) {
    if (seen.has(asset.path)) continue;
    seen.add(asset.path);
    const file = path.join(sourceRoot, "data/segmentation/full", asset.path);
    await access(file);
    if (sha256(await readFile(file)) !== asset.sha256) throw new Error(`Crop ${asset.path} does not match its recorded SHA-256`);
    checked += 1;
  }
  return checked;
}

export function createPrivateIndex(artifact) {
  return {
    version: 1,
    bank: artifact.questions[0].bankSlug,
    questions: artifact.questions.map((question) => ({
      id: question.id,
      number: question.number,
      paper: question.paper,
      year: question.year,
      session: question.session,
      primaryTopic: question.primaryTopic,
      secondaryTopics: [...question.secondaryTopics],
      skills: [...question.skills],
      subtopics: [...question.subtopics],
      subject: question.subject,
      zone: question.zone,
      component: question.component,
      marks: question.marks,
    })),
  };
}

export async function writeRuntimes({ repo = path.resolve(import.meta.dirname, ".."), sourceRoot = sourceRootPath(), verifyCrops = true } = {}) {
  const built = await buildRuntimes({ sourceRoot });
  const cropsChecked = verifyCrops ? await verifyCropFiles(built, sourceRoot) : null;
  await writeFile(path.join(repo, TAXONOMY_OUTPUT), built.taxonomySerialized);
  const results = {};
  for (const [bank, result] of Object.entries(built.banks)) {
    const output = path.join(repo, "src/data/production", `${bank}.json`);
    await mkdir(path.dirname(output), { recursive: true });
    await writeFile(output, result.serialized);
    // Metadata-only candidate private index: no answers, text or asset paths cross this boundary.
    const privateIndex = path.join(repo, "src/data/private-index", `${bank}.json`);
    await mkdir(path.dirname(privateIndex), { recursive: true });
    await writeFile(privateIndex, `${JSON.stringify(createPrivateIndex(result.artifact))}\n`);
    results[bank] = { ...result, output, privateIndex };
  }
  return { ...built, banks: results, cropsChecked };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const result = await writeRuntimes({ verifyCrops: !process.argv.includes("--skip-crop-files") });
  console.log(JSON.stringify({
    banks: Object.values(result.banks).map((bank) => ({ ...bank.report, seals: bank.seals, output: bank.output })),
    cropFilesVerified: result.cropsChecked,
  }, null, 2));
}
