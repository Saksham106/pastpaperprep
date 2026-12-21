#!/usr/bin/env node
/**
 * Build the IB Environmental Systems and Societies (ESS) HL and SL candidate runtimes from the pinned source workspace.
 *
 * Inputs (SHA-256 pinned; any drift fails closed), all under the source workspace (ib-ess-topic-practice):
 *   data/segmentation/full/questions.json   380 records, May 2019 to May 2026: Paper 1 (case study + resource booklet) and
 *                                           Paper 2 (Section A data questions, Section B essays). Before 2026 ESS was an SL-only
 *                                           subject (2017 guide); May 2026 is the first session on the 2024 guide, with HL papers.
 *                                           A question printed identically in two time zones of one session is one record;
 *                                           `appearances` lists every printing.
 *   data/segmentation/full/stimuli.json     resource-booklet pages (one stored crop per page), shared by the Paper 1 questions
 *                                           that cite their figures
 *   data/segmentation/full/markbands.json   Section B part (c) markbands, shared by every Section B question of a paper
 *   data/segmentation/full/papers.json      50 segmented papers (printed maxima)
 *   data/classification/final-labels.json   380 labels (primary, secondaries, mark allocation)
 *   data/taxonomy/labels.json               self-reviewed tree: the 2024 guide's topics (first assessment 2026), then the
 *                                           2017 guide's topics as earlier-syllabus topics
 *   data/taxonomy/paper-filters.json        Paper 1 / Paper 2 Section A / Paper 2 Section B
 *   data/acquisition-manifest.json          the kept source files; every source URL must be listed there
 *
 * Writes, per bank (SL holds every record printed in an SL paper; HL holds every record, because an HL student is assessed
 * on all SL content and the pre-2026 SL-only papers are the whole back catalogue):
 *   src/data/production/<bank>.json           candidate runtime
 *   src/data/private-index/<bank>.json        metadata-only private index
 * and one shared student taxonomy, src/data/ib-ess-taxonomy.json. The runtimes stay candidates until the R2 upload receipt
 * exists and `generate-igcse-release.mjs --finalize <bank>` seals them.
 *
 * A record's home paper in a bank is its first printing at that bank's level (time zones in order). The HL bank serves
 * SL-printed records from their SL printing. Other printings are `alsoIn`, so the time-zone filter finds the record under each.
 *
 * Shared objects: a booklet page is stored once under stimuli/<booklet_id>/<file>.webp and a markband set once under
 * markbands/<markband_id>/<file>.webp. A Paper 1 question's images are the booklet pages it cites (in page order), then its
 * own crops; a Section B question's mark scheme is its own crops, then the markband crops.
 */
import { createHash } from "node:crypto";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export const BANKS = {
  "ib-ess-hl": { level: "HL", rows: 380, papers: 50, course: "IB Environmental Systems and Societies HL" },
  "ib-ess-sl": { level: "SL", rows: 326, papers: 44, course: "IB Environmental Systems and Societies SL" },
};
export const RIGHTS_STATUS = "user_attested_rights_authorized";
export const CANDIDATE_PUBLICATION_STATUS = "authorized_production_candidate";
export const DEFAULT_SOURCE_ROOT = "/Users/sakshamgoel/Documents/ProjectsInternships/ib-ess-topic-practice";
export const SOURCE_COMMIT = "bef5f69";
export const SOURCE_SHA256 = {
  questions: "938248e333462fc28ca73fce1b335438ea30e67486f6e58c9e391c5b608edee9",
  stimuli: "00f9bdb39353c9d276448cc450c6d28ab9d5d18260f4c5e37517b6bc9e38d228",
  markbands: "4fbd9debc9f3989b0bbca7ad1601a83831a90ca5edcaa19f6dea0908f3ff87e3",
  papers: "2b5d08cf8064fcca36ab702bcca24c1604d16a657bb555867ec9a3384687b885",
  labels: "c2b08fd330d6b78b23e850e841798111c81a019dc6e3969a017dccd5a6ef25db",
  taxonomy: "b8060bf4b240b61981d9011c816b1c08cfbfad9e58a77c6ea418e9405496414e",
  paperFilters: "1097b059eda0e8b64dcda240cfe742158b2f6ed3ef703220cb669fa77d5f648b",
  acquisitionManifest: "d7f553b242a64bd3e80cccbbbb38cca059ee8e6cb7279ae966082ee6f144fbba",
};
export const EXPECTED = { sourceQuestions: 380, papers: 50, markbands: 3, years: "2019-2026", sections: { HL: 34, SL: 31 } };
export const TAXONOMY_OUTPUT = "src/data/ib-ess-taxonomy.json";
const MONTHS = { May: "May", November: "November" };
const EARLIER_ERA = "2017";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

export function sourceRootPath(environment = process.env) {
  return environment.PASTPAPERPREP_IB_ESS_SOURCE_ROOT?.trim() || DEFAULT_SOURCE_ROOT;
}

async function pinned(sourceRoot, relative, expected) {
  const bytes = await readFile(path.join(sourceRoot, relative));
  const actual = sha256(bytes);
  if (process.env.IB_ESS_PRINT_PINS === "1") console.error(`${relative} ${actual}`);
  else if (actual !== expected) throw new Error(`IB ESS source ${relative} SHA-256 ${actual} != pinned ${expected}`);
  return JSON.parse(bytes.toString("utf8"));
}

/**
 * Student-facing tree, shared by both banks: the 2024 guide's topics in guide order (foundation, ecology, biodiversity,
 * water, land, atmosphere, natural resources, human populations, then the HL lenses), then the 2017 guide's topics as
 * "(earlier syllabus)" topics, holding only old-guide content the new guide does not cover cleanly. A section's `banks`
 * lists the banks whose questions carry it: a bank's picker shows only those.
 */
export function studentTaxonomy(source, usedByBank) {
  const labels = source.labels;
  for (let i = 1; i < labels.length; i += 1) if (!(labels[i].order > labels[i - 1].order)) throw new Error("IB ESS taxonomy labels are not in order");
  const banksFor = (id) => Object.keys(usedByBank).filter((bank) => usedByBank[bank].has(id));
  const section = (label) => ({ id: label.id, code: label.code, label: label.label, official: true, era: label.era, scope: label.scope, banks: banksFor(label.id) });
  const heads = labels.filter((label) => label.level === "topic");
  const earlierStart = heads.findIndex((head) => head.era === EARLIER_ERA);
  if (earlierStart < 1 || heads.slice(earlierStart).some((head) => head.era !== EARLIER_ERA)) throw new Error("IB ESS earlier-syllabus topics must come last");
  const topics = heads.map((head) => {
    const sections = labels.filter((label) => label.level === "subtopic" && label.parent_id === head.id).map(section);
    if (!sections.length) throw new Error(`IB ESS topic ${head.id} has no sections`);
    return {
      id: head.id, code: head.code, label: head.label, official: true, era: head.era, scope: head.scope ?? "SL+HL",
      banks: Object.keys(usedByBank).filter((bank) => sections.some((entry) => entry.banks.includes(bank))), sections,
    };
  });
  if (topics.reduce((sum, entry) => sum + entry.sections.length, 0) !== labels.filter((label) => label.level === "subtopic").length) throw new Error("IB ESS taxonomy lost a section");
  return {
    artifact: "ib_ess_student_taxonomy",
    version: "ib_ess_source_backed_taxonomy@1",
    boardcode: "IB Environmental Systems and Societies",
    note: "The current guide's topics come first (first assessment 2026), then the HL lenses. Questions from 2019-2025 papers sit under a current topic where they map cleanly; the rest keep their earlier-syllabus topic, listed last. A bank's picker shows only the sections that carry at least one of its questions.",
    sourceTaxonomyPath: "data/taxonomy/labels.json",
    sourceTaxonomySHA256: SOURCE_SHA256.taxonomy,
    topics,
  };
}

const ownKey = (kind, questionId, asset) => {
  const prefix = kind === "questions" ? "q" : "ms";
  const match = new RegExp(`^assets/${questionId}/(${prefix}-p\\d+-\\d+\\.webp)$`).exec(asset.path);
  if (!match) throw new Error(`Unexpected IB ESS ${kind} asset path: ${asset.path}`);
  return `${kind}/${questionId}/${match[1]}`;
};
const sharedKey = (kind, folder, asset) => {
  const prefix = kind === "stimuli" ? "stim" : "mb";
  const match = new RegExp(`^assets/${kind}/${folder}/(${prefix}-p\\d+-\\d+\\.webp)$`).exec(asset.path);
  if (!match) throw new Error(`Unexpected IB ESS ${kind} asset path: ${asset.path}`);
  return `${kind}/${folder}/${match[1]}`;
};

/** The printings of a record at one level, time zones in order: the first is its home paper in that bank. */
export function printingsAt(question, level) {
  const tzOrder = (tz) => Number(String(tz).replace(/^TZ/, ""));
  return question.appearances.filter((entry) => entry.level === level).sort((a, b) => tzOrder(a.tz) - tzOrder(b.tz) || a.paper_id.localeCompare(b.paper_id));
}

/** The printings a bank serves a record from: its own level, or (HL bank only) the SL printing of an SL-printed record. */
export function bankPrintings(question, level) {
  const own = printingsAt(question, level);
  return own.length || level !== "HL" ? own : printingsAt(question, "SL");
}

function toQuestion(bank, question, context) {
  const { papers, label, sections, stimuli, markband, provenance } = context;
  const level = BANKS[bank].level;
  const printings = bankPrintings(question, level);
  if (!printings.length) throw new Error(`IB ESS ${question.id} has no printing for ${bank}`);
  const [home, ...others] = printings;
  const paper = papers.get(home.paper_id);
  if (!paper) throw new Error(`IB ESS ${question.id} has no paper ${home.paper_id}`);
  // HL-only labels (the HL lenses) never reach the SL bank; an SL-serving primary is SL+HL by construction.
  const codes = [label.primary, ...label.secondaries].filter((code) => level === "HL" || !label.hl_only_codes.includes(code));
  if (codes[0] !== label.primary) throw new Error(`IB ESS ${question.id}: an SL row has an HL-only primary`);
  if (new Set(codes).size !== codes.length) throw new Error(`IB ESS ${question.id} repeats a label`);
  const resolved = codes.map((code) => {
    const hit = sections.get(code);
    if (!hit) throw new Error(`IB ESS ${question.id} uses unknown section ${code}`);
    return hit;
  });
  if (label.marks !== question.marks || !(question.marks > 0)) throw new Error(`IB ESS ${question.id} label marks ${label.marks} != ${question.marks}`);
  if (JSON.stringify([...label.banks].sort()) !== JSON.stringify([...question.serves_banks].sort())) throw new Error(`IB ESS ${question.id} label banks disagree with the segmentation`);
  const month = MONTHS[question.month];
  if (!month) throw new Error(`Unknown IB ESS session: ${question.month}`);
  if (![1, 2].includes(question.paper)) throw new Error(`IB ESS ${question.id} paper ${question.paper}`);
  if (!(paper.printed_max > 0)) throw new Error(`IB ESS ${paper.paper_id} has no printed total`);
  for (const entry of printings) {
    const printed = papers.get(entry.paper_id);
    if (!printed || printed.level !== home.level || printed.year !== question.year || printed.month !== question.month || printed.paper !== question.paper) throw new Error(`IB ESS ${question.id} printing ${entry.paper_id} is not in its session and paper`);
  }

  const own = question.question_images.map((asset) => ownKey("questions", question.id, asset));
  const ownHashes = question.question_images.map((asset) => asset.sha256);
  const ms = question.markscheme_images.map((asset) => ownKey("markschemes", question.id, asset));
  const msHashes = question.markscheme_images.map((asset) => asset.sha256);
  if (!own.length || !ms.length) throw new Error(`IB ESS ${question.id} is missing crops`);
  if ((question.paper === 1) !== Boolean(question.booklet_id)) throw new Error(`IB ESS ${question.id}: only Paper 1 has a resource booklet`);
  if (question.paper === 1 && !stimuli.length) throw new Error(`IB ESS ${question.id} links no booklet page`);
  for (const page of stimuli) {
    if (page.booklet_id !== question.booklet_id || !page.used_by.includes(question.id)) throw new Error(`IB ESS ${question.id} is not listed as a user of ${page.stimulus_id}`);
    if (!page.images.length) throw new Error(`IB ESS ${page.stimulus_id} has no crop`);
  }
  if (Boolean(question.markband_id) !== Boolean(markband)) throw new Error(`IB ESS ${question.id} markband reference drifted`);
  if (Boolean(markband) !== (question.paper === 2 && question.section === "B")) throw new Error(`IB ESS ${question.id}: markbands belong to Section B`);
  if (markband && !markband.used_by.includes(question.id)) throw new Error(`IB ESS ${question.id} is not listed as a user of ${markband.markband_id}`);
  const stimulusImages = stimuli.flatMap((page) => page.images.map((asset) => sharedKey("stimuli", page.booklet_id, asset)));
  const stimulusHashes = stimuli.flatMap((page) => page.images.map((asset) => asset.sha256));
  const bandImages = markband ? markband.images.map((asset) => sharedKey("markbands", markband.markband_id, asset)) : [];
  const bandHashes = markband ? markband.images.map((asset) => asset.sha256) : [];

  const questionImages = [...stimulusImages, ...own];
  const markschemeImages = [...ms, ...bandImages];
  const questionImageHashes = [...stimulusHashes, ...ownHashes];
  const markschemeImageHashes = [...msHashes, ...bandHashes];
  const stimulusText = stimuli.map((page) => page.text.trim()).filter(Boolean).join("\n\n");

  const [primary] = resolved;
  const secondaryTopics = [...new Map(resolved.slice(1).map((hit) => hit.topic).filter((topic) => topic.id !== primary.topic.id).map((topic) => [topic.id, topic])).values()];
  const subtopics = [...new Set(resolved.map((hit) => hit.section.label))];
  const alsoIn = others.filter((entry) => entry.paper_id !== home.paper_id).map((entry) => ({ year: question.year, session: month, zone: entry.tz, paper: question.paper }));
  const era = question.year >= 2026 ? "2026" : EARLIER_ERA;
  return {
    id: question.id,
    canonicalId: question.id,
    bankSlug: bank,
    paperId: home.paper_id,
    number: home.number,
    paper: question.paper,
    ...(question.section ? { section: question.section } : {}),
    year: question.year,
    session: month,
    zone: home.tz,
    timezone: home.tz,
    ...(alsoIn.length ? { alsoIn } : {}),
    level,
    component: `P${question.paper}`,
    courseEra: era,
    era,
    subject: "Environmental Systems and Societies",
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
    syllabusScope: question.serves_banks.includes("SL") ? null : "HL",
    marks: question.marks,
    maxMarks: paper.printed_max,
    marksSource: "printed_question_paper",
    summary: question.text.slice(0, 220),
    // A Paper 1 question carries its booklet pages as text after its own text; the summary and search stay the question alone.
    accessibleText: stimulusText ? `${question.text}\n\nResource booklet:\n${stimulusText}` : question.text,
    ...(stimulusText ? { searchSourceText: question.text } : {}),
    ...(stimuli.length ? { stimulusId: question.booklet_id, stimulusImageCount: stimulusImages.length, stimulusKey: sha256(stimulusHashes.join("\n")).slice(0, 16) } : {}),
    ...(markband ? { markbandId: markband.markband_id, markbandKind: markband.kind } : {}),
    questionImages,
    markschemeImages,
    questionImageHashes,
    markschemeImageHashes,
    officialMarkscheme: { images: markschemeImages, imageHashes: markschemeImageHashes },
    officialCodeRefs: codes,
    sourceQuestionUrl: provenance(home.paper_id).question,
    sourceMarkSchemeUrl: provenance(home.paper_id).markscheme,
    ...(provenance(home.paper_id).booklet ? { sourceResourceBookletUrl: provenance(home.paper_id).booklet } : {}),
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
  if (questions.length !== EXPECTED.sourceQuestions || new Set(questions.map((question) => question.id)).size !== EXPECTED.sourceQuestions) throw new Error(`IB ESS source has ${questions.length} questions`);
  if (papersFile.papers.length !== EXPECTED.papers || papersFile.papers.some((paper) => paper.issues.length)) throw new Error("IB ESS papers drifted");
  if (finalLabels.labels.length !== EXPECTED.sourceQuestions || new Set(finalLabels.labels.map((label) => label.id)).size !== EXPECTED.sourceQuestions) throw new Error("IB ESS labels do not cover the source questions once each");
  const labels = new Map(finalLabels.labels.map((label) => [label.id, label]));
  const papers = new Map(papersFile.papers.map((paper) => [paper.paper_id, paper]));
  const stimuli = new Map(stimuliFile.stimuli.map((entry) => [entry.stimulus_id, entry]));
  const markbands = new Map(markbandsFile.markbands.map((entry) => [entry.markband_id, entry]));
  if (markbands.size !== EXPECTED.markbands) throw new Error("IB ESS markband sets drifted");

  // Every source URL must be one of the kept files, with the bytes the segmentation read.
  const acquired = new Map(acquisition.papers.map((paper) => [paper.id, paper]));
  const provenance = (paperId) => {
    const paper = papers.get(paperId);
    const entry = acquired.get(paper?.manifest_id);
    if (!entry || !entry.qp?.url || !entry.ms?.url) throw new Error(`IB ESS ${paperId} is not a kept source pair`);
    if (entry.qp.sha256 !== paper.qp_sha256 || entry.ms.sha256 !== paper.ms_sha256) throw new Error(`IB ESS ${paperId} source hashes disagree with the acquisition manifest`);
    if (Boolean(paper.rb_sha256) !== Boolean(entry.rb?.url) || (paper.rb_sha256 && entry.rb.sha256 !== paper.rb_sha256)) throw new Error(`IB ESS ${paperId} resource booklet disagrees with the acquisition manifest`);
    return { question: entry.qp.url, markscheme: entry.ms.url, booklet: entry.rb?.url ?? null };
  };

  const draft = studentTaxonomy(sourceTaxonomy, Object.fromEntries(Object.keys(BANKS).map((bank) => [bank, new Set()])));
  const sections = new Map(draft.topics.flatMap((topic) => topic.sections.map((section) => [section.code, { topic, section }])));
  const usedByBank = Object.fromEntries(Object.keys(BANKS).map((bank) => [bank, new Set()]));
  const bankOf = (level) => Object.keys(BANKS).find((slug) => BANKS[slug].level === level);
  for (const question of questions) {
    const label = labels.get(question.id);
    if (!label) throw new Error(`IB ESS ${question.id} has no final label`);
    if (!question.serves_banks.length || question.serves_banks.some((level) => !bankOf(level))) throw new Error(`IB ESS ${question.id} serves ${question.serves_banks}`);
    for (const level of question.serves_banks) {
      for (const code of [label.primary, ...label.secondaries]) {
        if (level === "HL" || !label.hl_only_codes.includes(code)) usedByBank[bankOf(level)].add(sections.get(code)?.section.id ?? `missing:${code}`);
      }
    }
  }
  const taxonomy = studentTaxonomy(sourceTaxonomy, usedByBank);
  const taxonomySerialized = `${JSON.stringify(taxonomy, null, 2)}\n`;
  const taxonomyFileSha = sha256(taxonomySerialized);
  const finalSections = new Map(taxonomy.topics.flatMap((topic) => topic.sections.map((section) => [section.code, { topic, section }])));

  const built = {};
  for (const [bank, config] of Object.entries(BANKS)) {
    const rows = [];
    for (const question of questions) {
      if (!question.serves_banks.includes(config.level)) continue;
      const pages = question.stimulus_ids.map((id) => {
        const page = stimuli.get(id);
        if (!page) throw new Error(`IB ESS ${question.id} links unknown booklet page ${id}`);
        return page;
      });
      rows.push(toQuestion(bank, question, {
        papers,
        label: labels.get(question.id),
        sections: finalSections,
        stimuli: pages,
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
    if (EXPECTED.sections[config.level] && shown.size !== EXPECTED.sections[config.level]) throw new Error(`${bank} shows ${shown.size} sections`);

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
        sourceRepository: "ib-ess-topic-practice",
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
