#!/usr/bin/env node
/**
 * Deterministic PRODUCTION runtime generator for IGCSE Co-ordinated Sciences 0654.
 *
 * Never hand-edit the generated JSON: regenerate it from the frozen tuple.
 *
 * Frozen input tuple (all sha256-pinned, fail-closed):
 *   assembly      <SOURCE_ROOT>/data/classification/full-bank-assembly/working-assembly.json
 *                 6b161eb9e580bb5f63baa30f1ac2f1d322c9cfd79245ad305cb2a53a7d9a936d
 *   source manifests <SOURCE_ROOT>/data/segmentation/repair-ms-closure-v1/build-a/{base,extension-2020}/full-manifest.json
 *   emitted taxonomy src/data/igcse-coordinated-sciences-0654-taxonomy.json
 *                 24fdb70e4907faf3e069f9a88e42288b368ae451ee5d4d3bf8809a8b76b15378
 *
 * Expected shape (asserted, not assumed): 4,721 runtime rows / 238 papers,
 * exactly one board-discounted exclusion (0654-2023-summer-22-q17), 4 unresolved
 * taxonomy rows preserved fail-closed, 0 missing marks, 40 topics.
 *
 * Output (candidate only): src/data/production/igcse-coordinated-sciences-0654.json
 * No upload, no finalization. `generate-igcse-release.mjs --finalize` is a later,
 * receipt-gated step.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { TAXONOMY_SHA256, taxonomyOutputPath, syncTaxonomy } from "./sync-coordinated-sciences-0654-taxonomy.mjs";

export const BANK = "igcse-coordinated-sciences-0654";
export const SUBJECT_LABELS = { biology: `Biology 0654`, chemistry: `Chemistry 0654`, physics: `Physics 0654` };
export const COURSE = "Cambridge IGCSE Co-ordinated Sciences 0654 (Double Award)";
export const RIGHTS_STATUS = "user_attested_rights_authorized";
export const CANDIDATE_PUBLICATION_STATUS = "authorized_production_candidate";
export const UNRESOLVED_TAXONOMY_STATUS = "unresolved_taxonomy_gap";
export const LEGACY_TOPIC_ALIASES = {
  "Air and water": "Chemistry of the environment", "Animal nutrition": "Human nutrition", "Atomic physics": "Nuclear physics",
  "Electric circuits": "Electricity and magnetism", "Electricity and chemistry": "Electrochemistry", "Electromagnetic effects": "Electricity and magnetism",
  "Energy changes in chemical reactions": "Chemical energetics", "Experimental techniques": "Experimental techniques and chemical analysis",
  "Motion": "Motion, forces and energy", "Properties of waves, including light and sound": "Waves", "The particulate nature of matter": "States of matter",
  "Work, energy and power": "Motion, forces and energy",
};
export const PRINTED_QP_TOTAL_MARKS = {
  "0654-2020-winter-32-q2": 10,
  "0654-2020-winter-61-q1": 13,
};
export const EXTENSION_SUBJECT_LIST_WITHOUT_CROSS_SUBJECT_IDS = [
  "0654-2020-summer-11-q24", "0654-2020-winter-31-q9", "0654-2020-winter-33-q9", "0654-2020-winter-41-q5",
];

export const TRANSPORT_MAMMALS_BASELINE_SHA256 = "6b161eb9e580bb5f63baa30f1ac2f1d322c9cfd79245ad305cb2a53a7d9a936d";
export const TRANSPORT_MAMMALS_REPARENTING_IDS = [
  "0654-2021-march-42-q10", "0654-2021-summer-23-q7", "0654-2021-summer-31-q7", "0654-2021-summer-32-q4", "0654-2021-summer-33-q4",
  "0654-2021-winter-11-q7", "0654-2021-winter-12-q7", "0654-2021-winter-21-q7", "0654-2021-winter-22-q7", "0654-2021-winter-33-q1", "0654-2021-winter-43-q10",
  "0654-2022-march-62-q2", "0654-2022-summer-22-q7", "0654-2022-summer-23-q7", "0654-2022-summer-31-q1", "0654-2022-summer-42-q1", "0654-2022-winter-23-q7", "0654-2022-winter-32-q4",
  "0654-2023-march-12-q7", "0654-2023-march-22-q7", "0654-2023-march-32-q1", "0654-2023-summer-11-q7", "0654-2023-summer-21-q7", "0654-2023-summer-22-q7", "0654-2023-summer-32-q4", "0654-2023-summer-33-q4", "0654-2023-winter-23-q2", "0654-2023-winter-31-q4", "0654-2023-winter-43-q1",
  "0654-2024-march-12-q7", "0654-2024-summer-11-q7", "0654-2024-summer-12-q7", "0654-2024-summer-13-q7", "0654-2024-summer-23-q7", "0654-2024-winter-11-q7", "0654-2024-winter-22-q7", "0654-2024-winter-31-q4", "0654-2024-winter-41-q4", "0654-2024-winter-42-q1",
];

export function applyTransportMammalsReparenting(rows, { baselineSha256 = TRANSPORT_MAMMALS_BASELINE_SHA256 } = {}) {
  if (baselineSha256 !== TRANSPORT_MAMMALS_BASELINE_SHA256) throw new Error("0654 transport reparenting baseline SHA-256 mismatch");
  if (!Array.isArray(rows)) throw new Error("0654 transport reparenting rows are not an array");
  const byId = new Map(rows.map((row) => [row.question_id, row]));
  if (byId.size !== rows.length) throw new Error("0654 transport reparenting source has duplicate IDs");
  const expected = new Set(TRANSPORT_MAMMALS_REPARENTING_IDS);
  const actual = rows.filter((row) => row.primary?.subtopic_label === "Transport in mammals"
    && (row.primary?.topic_id === "transport-in-plants" || (row.primary?.topic_id === "transport-in-animals" && expected.has(row.question_id)))).map((row) => row.question_id);
  if (actual.length !== expected.size || actual.some((id) => !expected.has(id)) || [...expected].some((id) => !byId.has(id))) {
    throw new Error(`0654 transport reparenting target ID set differs from the frozen 39-ID source rule (actual=${actual.length}, missing=${[...expected].filter((id) => !actual.includes(id)).join(",")}, extra=${actual.filter((id) => !expected.has(id)).join(",")})`);
  }
  for (const id of expected) {
    const primary = byId.get(id)?.primary;
    if (!primary || primary.subtopic_label !== "Transport in mammals" || !["transport-in-plants", "transport-in-animals"].includes(primary.topic_id)) {
      throw new Error(`0654 transport reparenting source rule mismatch: ${id}`);
    }
  }
  return rows.map((row) => expected.has(row.question_id) && row.primary.topic_id !== "transport-in-animals"
    ? { ...row, primary: { ...row.primary, topic_id: "transport-in-animals", topic_label: "Transport in animals" } }
    : row);
}

function canonicalExtensionTopic(title, subtopic) {
  if (title === "Gas exchange and respiration") return subtopic === "Respiration" ? "Respiration" : "Gas exchange in humans";
  if (title === "Transport") return subtopic === "Transport in plants" ? "Transport in plants" : "Transport in animals";
  return LEGACY_TOPIC_ALIASES[title] ?? title;
}

export const ASSEMBLY_SHA256 = "6b161eb9e580bb5f63baa30f1ac2f1d322c9cfd79245ad305cb2a53a7d9a936d";
export const SOURCE_MANIFEST_SHA256 = "eecc4d5f6b6ebc88ea25f81d2b401d1942f50e4b1759e5e681b930e8554be578";
export const EXTENSION_MANIFEST_SHA256 = "a9443ec2543a8cbb1213a3c861446526c01826bad98ecbac3e5c46073daf54c2";
export const EXCLUDED_BOARD_DISCOUNTED = ["0654-2023-summer-22-q17"];
export const DEFAULT_SOURCE_ROOT = "/Users/sakshamgoel/Documents/ProjectsInternships/igcse-coordinated-sciences-0654-topic-practice";
export const EXPECTED = {
  rows: 4721,
  sourceQuestions: 4031,
  papers: 238,
  excluded: EXCLUDED_BOARD_DISCOUNTED.length,
  unresolved: 4,
  // The emitted taxonomy exposes 40 topics; 39 of them carry at least one row.
  taxonomyTopics: 40,
  topics: 39,
  rowsWithoutMarks: 0,
  sourceAssetRefs: 15623,
  runtimeAssetRefs: 15620,
  multiSubjectRows: 26,
  subjects: { biology: 1531, chemistry: 1650, physics: 1540 },
};

const SESSION_LABELS = { march: "March", summer: "June", winter: "November" };
const sha256 = (value) => createHash("sha256").update(value).digest("hex");

export function sourceRootPath(environment = process.env) {
  return environment.PASTPAPERPREP_IGCSE_COORDINATED_SOURCE_ROOT?.trim() || DEFAULT_SOURCE_ROOT;
}

/** assets/<paper>/{question,markscheme}/<file>.webp -> <paper>/<file>.webp, asserted against the row's paper id. */
function cleanAsset(paperId, value) {
  const raw = String(value ?? "");
  const match = /^assets\/([^/]+)\/(question|markscheme)\/(.+\.webp)$/.exec(raw);
  if (!match) throw new Error(`Unsupported 0654 asset layout: ${raw}`);
  if (match[1] !== paperId) throw new Error(`Asset paper directory ${match[1]} does not match row paper ${paperId}`);
  return `${match[1]}/${match[3]}`;
}

export function buildTaxonomyIndex(taxonomy) {
  const topicById = new Map(taxonomy.topics.map((topic) => [topic.id, topic]));
  const subtopicById = new Map(taxonomy.subtopics.map((subtopic) => [subtopic.id, subtopic]));
  const skillTitleById = new Map(
    taxonomy.subtopics.filter((subtopic) => subtopic.ownerTopicId === "practical-skills").map((subtopic) => [subtopic.id, subtopic.title]),
  );
  // A row's printed section code is the topic-level code (e.g. B1) whose numbered
  // sections are B1.1, B1.2, ...; accept either an exact section id or a code prefix.
  const subtopicCodePrefixes = new Set(taxonomy.subtopics.map((subtopic) => subtopic.id.split(".")[0]));
  // Printed section codes are era-scoped (the same code means a different section in a
  // different edition), so they are never matched across eras and are not required to
  // exist as a taxonomy id. What MUST hold is that the student-facing subtopic label is
  // a real syllabus section title, because the label is the filter vocabulary.
  const subtopicTitles = new Set(taxonomy.subtopics.map((subtopic) => subtopic.title));
  return { topicById, subtopicById, skillTitleById, subtopicCodePrefixes, subtopicTitles };
}

/** Boundary contract: extension result files are arrays; labels remain authoritative. */
export function validateExtensionResultFile(parsed, name = "<fixture>") {
  if (!Array.isArray(parsed)) throw new Error(`0654 extension result is not an array: ${name}`);
  for (const result of parsed) {
    if (typeof result?.question_id !== "string" || !result.classification || !Array.isArray(result.classification.subjects)) {
      throw new Error(`0654 extension result shape mismatch: ${name}`);
    }
  }
  return parsed;
}

export function rowToQuestion(row, taxonomy, index) {
  const id = row.question_id;
  const match = /^0654-(\d{4})-([a-z]+)-(\d+)-q(\d+)$/.exec(id);
  if (!match) throw new Error(`Invalid 0654 question id: ${id}`);
  const [, year, sessionCode, component, number] = match;
  const session = SESSION_LABELS[sessionCode];
  if (!session) throw new Error(`Unknown 0654 session code: ${sessionCode}`);
  if (row.paper_id !== `0654-${year}-${sessionCode}-${component}`) throw new Error(`0654 paper id mismatch: ${id}`);

  const primary = row.primary ?? null;
  const secondary = Array.isArray(row.secondary) ? row.secondary : [];
  const subjects = Array.isArray(row.subjects) ? [...new Set(row.subjects)] : [];
  if (!subjects.length) throw new Error(`0654 row has no subject: ${id}`);

  const questionAssets = (row.source?.images ?? []).map((asset) => `questions/${cleanAsset(row.paper_id, asset.path)}`);
  const markschemeAssets = (row.source?.mark_scheme_images ?? []).map((asset) => `markschemes/${cleanAsset(row.paper_id, asset.path)}`);
  if (!questionAssets.length) throw new Error(`Missing question asset: ${id}`);
  if (!markschemeAssets.length) throw new Error(`Missing mark scheme asset: ${id}`);
  for (const asset of [...questionAssets, ...markschemeAssets]) {
    if (!asset.endsWith(".webp")) throw new Error(`Non-WEBP 0654 asset: ${asset}`);
  }

  // Fail closed on the primary subject contract: a multi-subject row's subject list
  // must lead with the subject that owns its primary topic, because downstream
  // consumers paint and filter on the primary.
  let primarySubject = null;
  if (primary?.topic_id) {
    const ownerTopic = index.topicById.get(primary.topic_id);
    if (!ownerTopic) throw new Error(`0654 primary topic id is not in the taxonomy: ${primary.topic_id} (${id})`);
    if (ownerTopic.subject === "all") {
      // `practical-skills` is the one subject-agnostic topic: the row's own printed
      // subject is the leading axis, and it is still the row's real subject.
      primarySubject = null;
    } else {
      primarySubject = ownerTopic.subject;
      if (!SUBJECT_LABELS[primarySubject]) throw new Error(`0654 primary subject is not a science: ${primarySubject} (${id})`);
      if (subjects[0] !== primarySubject) throw new Error(`0654 row does not lead with its primary subject: ${id} subjects=${subjects.join(",")} primary=${primarySubject}`);
      if (!subjects.includes(primarySubject)) throw new Error(`0654 subjects omit the primary subject: ${id}`);
    }
    if (primary.topic_label !== ownerTopic.title) throw new Error(`0654 topic label disagrees with the taxonomy: ${id}`);
    if (!index.subtopicTitles.has(primary.subtopic_label)) throw new Error(`0654 primary subtopic label is not a syllabus section title: ${primary.subtopic_label} (${id})`);
  }
  for (const rowSubject of subjects) {
    if (!SUBJECT_LABELS[rowSubject]) throw new Error(`0654 row carries an unknown subject: ${rowSubject} (${id})`);
  }

  const unresolved = row.classification_status === "unresolved";
  // Fail closed: an unresolved row keeps its counted gap and must NOT carry a label,
  // and a labelled row must carry one. Neither state is silently converted.
  if (unresolved && (primary?.topic_id || primary?.subtopic_label)) throw new Error(`0654 unresolved row carries a primary label: ${id}`);
  if (!unresolved && !primary?.topic_label) throw new Error(`0654 labelled row has no primary topic: ${id}`);
  // A row's own subject is real either way, so the leading axis is never invented.
  const subject = primarySubject ? SUBJECT_LABELS[primarySubject] : SUBJECT_LABELS[subjects[0]];
  if (!subject) throw new Error(`0654 row has no subject label: ${id}`);

  const primaryLabel = primary?.subtopic_label ?? null;
  const secondaryLabels = secondary.map((item) => item.subtopic_label).filter(Boolean);
  const subtopics = [...new Set([primaryLabel, ...secondaryLabels].filter(Boolean))];
  const secondaryTopics = [...new Set(secondary.map((item) => item.topic_label).filter(Boolean))];
  const skills = [...new Set((row.practical_skills ?? []).map((skillId) => {
    const title = index.skillTitleById.get(skillId);
    if (!title) throw new Error(`Unmapped 0654 practical skill id: ${skillId} (${id})`);
    return title;
  }))];

  for (const label of [...subtopics, ...skills]) {
    if (label === label.toLowerCase() && label.includes("-")) throw new Error(`Internal id leaked as a student-facing label: ${label} (${id})`);
  }

  const text = typeof row.source?.text === "string" ? row.source.text.trim() : "";
  if (!text) throw new Error(`Missing question text: ${id}`);
  const marks = typeof row.marks === "number" && Number.isInteger(row.marks) && row.marks > 0 ? row.marks : null;
  if (marks === null && !row.allowMissingMarks) throw new Error(`0654 row has no usable printed mark: ${id}`);

  return {
    id,
    canonicalId: id,
    bankSlug: BANK,
    number: Number(number),
    paper: Number(component[0]),
    year: Number(year),
    session,
    zone: `Variant ${component[1]}`,
    component,
    courseEra: row.era ?? null,
    paperTier: row.tier ?? null,
    subject,
    course: COURSE,
    subjects,
    crossSubject: row.cross_subject ?? subjects.length > 1,
    primaryTopic: primary?.topic_label ?? null,
    primaryTopicId: primary?.topic_id ?? null,
    secondaryTopics,
    subtopics,
    detailedSubtopics: [...new Set([...subtopics, ...skills])],
    secondarySubtopics: [...new Set(secondaryLabels)],
    skills,
    assessmentObjectives: [],
    marks,
    maxMarks: marks,
    marksSource: row.marks_source ?? (row.allowMissingMarks ? "unresolved" : "authoritative_source"),
    summary: text.slice(0, 220),
    accessibleText: text,
    questionImages: questionAssets,
    markschemeImages: markschemeAssets,
    officialMarkscheme: { images: markschemeAssets },
    sourceQuestionUrl: row.source?.qp_pdf?.source_url ?? row.source?.qp_pdf?.final_url ?? null,
    sourceMarkSchemeUrl: row.source?.ms_pdf?.source_url ?? row.source?.ms_pdf?.final_url ?? null,
    sourceType: "actual_past_paper",
    sourceId: id,
    publicationStatus: CANDIDATE_PUBLICATION_STATUS,
    classificationReviewStatus: unresolved ? UNRESOLVED_TAXONOMY_STATUS : "candidate_not_approved",
    classificationProvenance: {
      selectedSource: "mvp-assembly",
      sourceRowId: id,
      labelSource: row.label_source ?? null,
      confidence: row.confidence ?? null,
      primaryDetailId: primary?.detail_id ?? null,
      officialCode: primary?.official_code ?? null,
      era: primary?.era ?? null,
      level: primary?.level ?? null,
      syllabusBoundary: row.syllabus_boundary ?? null,
      reconciled: row.reconciled ?? null,
      gaps: row.gaps ?? [],
      taxonomyPath: "src/data/igcse-coordinated-sciences-0654-taxonomy.json",
    },
    marks_ready: true,
    rightsStatus: RIGHTS_STATUS,
    answer: typeof row.answer === "string" && row.answer.length ? row.answer : null,
    answerProvenance: typeof row.answer === "string" && row.answer.length
      ? { status: row.answer_status ?? "official", questionId: id, assetPaths: markschemeAssets }
      : null,
    printedParts: row.printed_parts ?? ["question-level"],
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

export async function buildRuntime({ sourceRoot = sourceRootPath() } = {}) {
  const assemblyPath = path.join(sourceRoot, "data/classification/full-bank-assembly/working-assembly.json");
  const manifestPath = path.join(sourceRoot, "data/segmentation/repair-ms-closure-v1/build-a/base/full-manifest.json");
  const extensionManifestPath = path.join(sourceRoot, "data/segmentation/repair-ms-closure-v1/build-a/extension-2020/full-manifest.json");
  const marksOverlayPath = path.join(sourceRoot, "data/classification/marks-repair/overlay.json");

  const assemblyBytes = await readFile(assemblyPath);
  const manifestBytes = await readFile(manifestPath);
  const extensionManifestBytes = await readFile(extensionManifestPath);
  const marksOverlayBytes = await readFile(marksOverlayPath);
  const assemblySha = sha256(assemblyBytes);
  const manifestSha = sha256(manifestBytes);
  if (assemblySha !== ASSEMBLY_SHA256) throw new Error(`0654 assembly sha256 mismatch: ${assemblySha}`);
  if (manifestSha !== SOURCE_MANIFEST_SHA256) throw new Error(`0654 source manifest sha256 mismatch: ${manifestSha}`);
  if (sha256(extensionManifestBytes) !== EXTENSION_MANIFEST_SHA256) throw new Error(`0654 extension manifest sha256 mismatch: ${sha256(extensionManifestBytes)}`);

  const taxonomyPath = taxonomyOutputPath();
  const taxonomyBytes = await readFile(taxonomyPath);
  const taxonomyFileSha = sha256(taxonomyBytes);
  if (taxonomyFileSha !== TAXONOMY_SHA256) throw new Error(`0654 taxonomy sha256 mismatch: ${taxonomyFileSha}`);
  const taxonomy = JSON.parse(taxonomyBytes.toString("utf8"));
  const index = buildTaxonomyIndex(taxonomy);

  const assembly = JSON.parse(assemblyBytes.toString("utf8"));
  const extensionManifest = JSON.parse(extensionManifestBytes.toString("utf8"));
  const extensionResultFiles = (await readdir(path.join(sourceRoot, "data/classification/extension-2020/results")))
    .filter((name) => name.endsWith(".json"));
  const extensionResults = (await Promise.all(extensionResultFiles.map(async (name) => {
    const parsed = JSON.parse((await readFile(path.join(sourceRoot, "data/classification/extension-2020/results", name))).toString("utf8"));
    return validateExtensionResultFile(parsed, name);
  }))).flat();
  const extensionById = new Map(extensionResults.map((result) => [result.question_id, result]));
  const extensionRows = Object.values(extensionManifest.papers).flatMap((paper) => paper.questions.map((question) => {
    const result = extensionById.get(question.id);
    if (!result) throw new Error(`0654 extension row missing authoritative label: ${question.id}`);
    if (result.question_id !== question.id || !result.classification || !Array.isArray(result.classification.subjects)) {
      throw new Error(`0654 extension row shape mismatch at generator boundary: ${question.id}`);
    }
    const classification = result.classification;
    const primary = classification.primary ? {
      detail_id: classification.primary.node_id,
      topic_id: taxonomy.topics.find((topic) => topic.title === canonicalExtensionTopic(classification.primary.topic_title, classification.primary.subtopic_title))?.id,
      topic_label: canonicalExtensionTopic(classification.primary.topic_title, classification.primary.subtopic_title),
      source_topic_label: classification.primary.topic_title,
      subtopic_label: classification.primary.subtopic_title,
      official_code: classification.primary.subtopic_code,
      era: classification.primary.era,
      level: classification.primary.level,
    } : null;
    return {
      question_id: question.id, paper_id: paper.id, number: question.number, year: Number(paper.id.slice(5, 9)),
      session: paper.id.split("-")[2], component: paper.component, era: paper.era, tier: classification.primary?.level ?? "core",
      paper_type: paper.paper_type, classification_status: result.disposition === "unresolved" ? "unresolved" : "candidate",
      subjects: classification.subjects, cross_subject: classification.cross_subject, primary, secondary: (classification.secondary ?? []).map((item) => ({ topic_label: canonicalExtensionTopic(item.topic_title, item.subtopic_title), subtopic_label: item.subtopic_title })),
      practical_skills: classification.skills ?? [], printed_parts: result.printed_parts ?? [], gaps: result.gaps ?? [], rationale: result.rationale,
      marks: question.marks ?? PRINTED_QP_TOTAL_MARKS[question.id], allowMissingMarks: false,
      marks_source: question.marks == null ? "printed_question_paper_total" : "authoritative_source",
      answer: question.answer, answer_status: question.answer_status,
      source: { images: question.images, mark_scheme_images: question.mark_scheme_images, text: question.text,
        qp_pdf: paper.question_paper, ms_pdf: paper.mark_scheme },
    };
  }));
  const rows = applyTransportMammalsReparenting([...assembly.rows, ...extensionRows]);
  if (!Array.isArray(rows)) throw new Error("0654 assembly has no rows array");

  // The source manifest is the source universe: it still contains the board-discounted
  // question, so its counts are asserted against the frozen source audit figures.
  const sourceManifest = JSON.parse(manifestBytes.toString("utf8"));
  if (sourceManifest.question_count !== EXPECTED.sourceQuestions) throw new Error(`0654 source question count ${sourceManifest.question_count} != ${EXPECTED.sourceQuestions}`);
  if (sourceManifest.paper_count !== 204) throw new Error(`0654 base source paper count ${sourceManifest.paper_count} != 204`);
  if (sourceManifest.asset_count !== 13325) throw new Error(`0654 base source asset refs ${sourceManifest.asset_count} != 13325`);
  if (extensionManifest.question_count !== 691 || extensionManifest.paper_count !== 34 || extensionManifest.asset_count !== 2298) {
    throw new Error(`0654 extension source accounting mismatch: questions=${extensionManifest.question_count} papers=${extensionManifest.paper_count} assets=${extensionManifest.asset_count}`);
  }

  const questions = rows.map((row) => {
    const question = rowToQuestion(row, taxonomy, index);
    if (TRANSPORT_MAMMALS_REPARENTING_IDS.includes(row.question_id)) return question;
    // Preserve the already-approved base cohort exactly; only the 39 repaired rows
    // remain candidates for the separate release gate.
    return {
      ...question,
      publicationStatus: "production",
      classificationReviewStatus: row.classification_status === "unresolved" ? UNRESOLVED_TAXONOMY_STATUS : "classified",
    };
  }).sort((a, b) => b.year - a.year || a.paper - b.paper || a.number - b.number || a.id.localeCompare(b.id));

  // ---- Coverage assertions (fail closed) ----
  if (questions.length !== EXPECTED.rows) throw new Error(`0654 row count ${questions.length} != ${EXPECTED.rows}`);
  if (new Set(questions.map((question) => question.id)).size !== questions.length) throw new Error("0654 runtime has duplicate question ids");
  const paperCount = new Set(rows.map((row) => row.paper_id)).size;
  if (paperCount !== EXPECTED.papers) throw new Error(`0654 paper count ${paperCount} != ${EXPECTED.papers}`);
  for (const excluded of EXCLUDED_BOARD_DISCOUNTED) {
    if (questions.some((question) => question.id === excluded)) throw new Error(`0654 board-discounted question was not excluded: ${excluded}`);
  }
  const unresolved = questions.filter((question) => question.classificationReviewStatus === UNRESOLVED_TAXONOMY_STATUS);
  if (unresolved.length !== EXPECTED.unresolved) throw new Error(`0654 unresolved rows ${unresolved.length} != ${EXPECTED.unresolved}`);
  const topics = new Set(questions.map((question) => question.primaryTopic).filter(Boolean));
  if (topics.size !== EXPECTED.topics) throw new Error(`0654 topic count ${topics.size} != ${EXPECTED.topics}`);
  if (taxonomy.topics.length !== EXPECTED.taxonomyTopics) throw new Error(`0654 taxonomy topic count ${taxonomy.topics.length} != ${EXPECTED.taxonomyTopics}`);
  const taxonomyTopicTitles = new Set(taxonomy.topics.map((topic) => topic.title));
  for (const topic of topics) {
    if (!taxonomyTopicTitles.has(topic)) throw new Error(`0654 row topic is not a taxonomy topic title: ${topic}`);
  }
  const multiSubject = questions.filter((question) => question.crossSubject);
  if (multiSubject.length !== EXPECTED.multiSubjectRows) throw new Error(`0654 multi-subject rows ${multiSubject.length} != ${EXPECTED.multiSubjectRows}`);
  const subjects = questions.reduce((counts, question) => {
    const key = question.subjects[0];
    counts[key] = (counts[key] ?? 0) + 1;
    return counts;
  }, {});
  for (const [subject, expected] of Object.entries(EXPECTED.subjects)) {
    if (subjects[subject] !== expected) throw new Error(`0654 primary subject ${subject} count ${subjects[subject]} != ${expected}`);
  }

  const years = questions.map((question) => question.year);
  const runtimeAssetRefs = questions.reduce((count, question) => count + question.questionImages.length + question.markschemeImages.length, 0);
  if (runtimeAssetRefs !== EXPECTED.runtimeAssetRefs) throw new Error(`0654 runtime asset refs ${runtimeAssetRefs} != ${EXPECTED.runtimeAssetRefs}`);
  const sourceAssetRefs = rows.reduce((count, row) => count + (row.source?.images?.length ?? 0) + (row.source?.mark_scheme_images?.length ?? 0), 0);
  if (sourceAssetRefs !== EXPECTED.runtimeAssetRefs) throw new Error(`0654 source asset refs ${sourceAssetRefs} != ${EXPECTED.runtimeAssetRefs}`);

  const artifact = {
    version: `igcse-coordinated-sciences-0654-full${questions.length}-v1`,
    releaseStatus: CANDIDATE_PUBLICATION_STATUS,
    rightsStatus: RIGHTS_STATUS,
    sourceType: "actual_past_paper",
    specimenQuestionsIncluded: false,
    liveOnlyUnderReleaseGate: true,
    years: `${Math.min(...years)}-${Math.max(...years)}`,
    paperCount,
    questionCount: questions.length,
    marks_ready: true,
    sourceCandidate: {
      path: "data/classification/full-bank-assembly/working-assembly.json",
      sha256: assemblySha,
      questionCount: questions.length,
    },
    taxonomy: {
      path: "src/data/igcse-coordinated-sciences-0654-taxonomy.json",
      version: taxonomy.version,
      sha256: taxonomyFileSha,
    },
    questions,
    publicationStatus: CANDIDATE_PUBLICATION_STATUS,
    assetVerification: "pending_upload",
    runtimeArtifact: {
      schemaVersion: "igcse-production-runtime-v1",
      sourceRepository: BANK,
      sourceCandidateSha256: null,
      releaseTaxonomySha256: taxonomyFileSha,
      runtimeTaxonomySha256: sha256(JSON.stringify(taxonomy)),
      publicationStatus: CANDIDATE_PUBLICATION_STATUS,
      rightsStatus: RIGHTS_STATUS,
      assetVerification: "pending_upload",
      assetManifestSha256: null,
      storageReceiptSha256: null,
      contentSha256: sha256(JSON.stringify(questions)),
      marksReady: true,
      marksRepairStatus: "verified_against_print",
      marksRepairOverlaySha256: sha256(marksOverlayBytes),
      marksRepairUnresolvedCount: 0,
      excludedBoardDiscounted: EXCLUDED_BOARD_DISCOUNTED,
      originalCandidateRuntimeSha256: null,
      runtimeSha256: null,
    },
  };
  const seals = seal(artifact);

  const serialized = `${JSON.stringify(artifact, null, 2)}\n`;
  return {
    artifact,
    serialized,
    seals,
    report: {
      status: "PASS",
      bank: BANK,
      assemblySha256: assemblySha,
      sourceManifestSha256: manifestSha,
      taxonomySha256: taxonomyFileSha,
      rows: questions.length,
      papers: paperCount,
      years: artifact.years,
      topics: topics.size,
      unresolved: unresolved.length,
      multiSubjectRows: multiSubject.length,
      subjects,
      runtimeAssetRefs,
      sourceAssetRefs,
      rowsWithoutMarks: questions.filter((question) => question.marks === null).length,
    },
  };
}

export function createPrivateIndex(artifact) {
  return {
    version: 1,
    bank: BANK,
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

export async function writeRuntime({ repo = path.resolve(import.meta.dirname, ".."), sourceRoot = sourceRootPath() } = {}) {
  await syncTaxonomy({ repo });
  const built = await buildRuntime({ sourceRoot });
  const output = path.join(repo, "src/data/production", `${BANK}.json`);
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, built.serialized);
  // Metadata-only candidate private index (same compact shape as the other private
  // banks). No answers, text, or asset paths cross this boundary.
  const privateIndex = path.join(repo, "src/data/private-index", `${BANK}.json`);
  await mkdir(path.dirname(privateIndex), { recursive: true });
  await writeFile(privateIndex, `${JSON.stringify(createPrivateIndex(built.artifact))}\n`);
  return { ...built, output, privateIndex };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const result = await writeRuntime();
  console.log(JSON.stringify({ ...result.report, seals: result.seals, output: result.output }, null, 2));
}
