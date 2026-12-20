#!/usr/bin/env node
/**
 * Build the IB History HL and SL candidate runtimes from the pinned source workspace.
 *
 * Inputs (SHA-256 pinned; any drift fails closed), all under the source workspace (ib-history-topic-practice):
 *   data/segmentation/full/questions.json   one record per question, May 2017 to May 2026 (P1 blocks, P2 and P3 essays); time-zone
 *                                           repeats with the same text are one record listing every appearance
 *   data/segmentation/full/stimuli.json     the P1 source booklets, one set per prescribed-subject block
 *   data/segmentation/full/markbands.json   the generic markbands (P1 Q3/Q4 tables, P2 and P3 markbands), one set per paper
 *   data/segmentation/full/papers.json      segmented papers (printed maxima)
 *   data/classification/final-labels.json   one label per question (primary section, secondaries, earlier-syllabus filters)
 *   data/taxonomy/tree.json                 the 2020 guide tree, parsed in official order
 *   data/taxonomy/earlier-syllabus.json     printed 2017-2019 headings whose questions fall outside the current wording
 *   data/acquisition-manifest.json          the kept source files; every source URL must be listed there
 *
 * Writes, per bank (HL holds P1, P2 and P3; SL holds P1 and P2):
 *   src/data/production/<bank>.json           candidate runtime
 *   src/data/private-index/<bank>.json        metadata-only private index
 * and one shared student taxonomy, src/data/ib-history-taxonomy.json. The runtimes stay candidates until the R2 upload
 * receipt exists and `generate-igcse-release.mjs --finalize <bank>` seals them.
 *
 * Shared objects: a P1 source booklet's crops are stored once under stimuli/<stimulus_id>/<file>.webp and a paper's markband
 * crops once under markbands/<markband_id>/<file>.webp; every question that uses them references the same key. A question's
 * images are the source crops then its own crops; its mark scheme is its own crops then the markband crops it points to.
 */
import { createHash } from "node:crypto";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export const BANKS = {
  "ib-history-hl": { level: "HL", rows: 3703, papers: 138, course: "IB History HL" },
  "ib-history-sl": { level: "SL", rows: 931, papers: 49, course: "IB History SL" },
};
export const RIGHTS_STATUS = "user_attested_rights_authorized";
export const CANDIDATE_PUBLICATION_STATUS = "authorized_production_candidate";
export const DEFAULT_SOURCE_ROOT = "/Users/sakshamgoel/Documents/ProjectsInternships/ib-history-topic-practice";
export const SOURCE_COMMIT = "126923e";
export const SOURCE_SHA256 = {
  questions: "04dc8724903c8efa36423c32f9950f84c6bba2157c8aa9e5d6397fd3bc5f460c",
  stimuli: "1685e817785a59639e9e9468cb581078a232c45a5a18b021ea164419b6402b17",
  markbands: "708e54174db5eb71ec324605394927562d9111264c11be932e82bff284108343",
  papers: "d17e080d117e62d166ffffc3fd734949b8395e5892a871fd89bff176853f6fa6",
  labels: "594ba74b07483aef74054516d295666a4f6c970c192d15e8f671b90b60a1b159",
  tree: "942902d9b560594924c401ec441d226db74843f17b6cf6e41a5e7d8269fb397f",
  earlier: "5c7fc30166f21135f57ed937c5c1e91e495e1dc2156f3b715052e1c7ee8b590d",
  acquisitionManifest: "98e85c8f4f8dd75c6a15443199fd6c3c03621dc1976a2d52c0f047ff85f213e5",
};
/**
 * Time-zone dedupe matched on text alone. May 2019 Paper 2 prints the same sentence ("Evaluate the role of women in two
 * societies, each from a different region.") as Q1 (Topic 1) and Q7 (Topic 4) in both time zones, so TZ2 Q7 was merged
 * into TZ1 Q1 instead of TZ1 Q7. This moves that one printing to the question it repeats; every other repeat keeps its
 * printed number, which toQuestion now checks.
 */
export const APPEARANCE_CORRECTIONS = [
  { from: "ibhist-2019-may-p2-tz1-q1", to: "ibhist-2019-may-p2-tz1-q7", paperId: "ibhist-2019-may-p2-tz2", number: 7 },
];

function correctAppearances(questions) {
  const byId = new Map(questions.map((question) => [question.id, question]));
  const moved = new Map();
  for (const fix of APPEARANCE_CORRECTIONS) {
    const from = byId.get(fix.from), to = byId.get(fix.to);
    if (!from || !to) throw new Error(`IB History appearance correction names an unknown question: ${fix.from} -> ${fix.to}`);
    const matches = (entry) => entry.paper_id === fix.paperId && entry.number === fix.number;
    const fromAppearances = moved.get(fix.from) ?? from.appearances, toAppearances = moved.get(fix.to) ?? to.appearances;
    const hit = fromAppearances.filter(matches);
    if (hit.length !== 1 || toAppearances.some(matches) || to.number !== fix.number) throw new Error(`IB History appearance correction ${fix.from} -> ${fix.to} no longer matches the source`);
    moved.set(fix.from, fromAppearances.filter((entry) => !matches(entry)));
    moved.set(fix.to, [...toAppearances, hit[0]]);
  }
  return questions.map((question) => (moved.has(question.id) ? { ...question, appearances: moved.get(question.id) } : question));
}

export const EXPECTED = { sourceQuestions: 3703, papers: 143, stimuli: 90, markbands: 138, years: "2017-2026", sections: { HL: 140, SL: 66 } };
export const TAXONOMY_OUTPUT = "src/data/ib-history-taxonomy.json";

/**
 * Case-study names as the guide prints them, without their dates, so a P1 section reads "Genghis Khan: Campaigns". The bullet
 * groups repeat across the two case studies of a subject ("Leadership", "Impact"), so the case study name is part of the label.
 */
const stripDates = (title) => title.replace(/\s*\(?c?\d{3,4}\s*[–-]\s*\d{3,4}\)?\s*$/u, "").trim();

/**
 * Two P2 content-group titles repeat across topics. Each repeat names its topic so every section label in the bank is unique.
 * Any other repeat fails the build.
 */
export const P2_GROUP_LABELS = {
  "WH2.G3": "Effects of wars (750–1500)",
  "WH6.G3": "Effects of Early Modern wars (1500–1750)",
  "WH9.G3": "Aims and results of policies (democratic states)",
  "WH10.G3": "Aims and results of policies (authoritarian states)",
};

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

export function sourceRootPath(environment = process.env) {
  return environment.PASTPAPERPREP_IB_HISTORY_SOURCE_ROOT?.trim() || DEFAULT_SOURCE_ROOT;
}

async function pinned(sourceRoot, relative, expected) {
  const bytes = await readFile(path.join(sourceRoot, relative));
  const actual = sha256(bytes);
  if (actual !== expected) throw new Error(`IB History source ${relative} SHA-256 ${actual} != pinned ${expected}`);
  return JSON.parse(bytes.toString("utf8"));
}

/**
 * The guide tree as student topics, in the guide's order: Paper 1's five prescribed subjects (each case study's three bullet
 * groups as sections), Paper 2's twelve world history topics (their three prescribed-content groups), Paper 3's four regions
 * (their eighteen sections, HL only). A 2017-2019 question outside the current wording sits in an "(earlier syllabus)" filter at
 * the end of its own topic or region.
 */
export function guideTopics(tree, earlier) {
  const topics = [];
  for (const subject of tree.paper1.subjects) {
    topics.push({
      id: subject.id, label: `P1 · ${subject.title}`, paper: 1, scope: "SL+HL",
      sections: subject.case_studies.flatMap((caseStudy) => caseStudy.groups.map((group) => ({ id: group.id, label: `${stripDates(caseStudy.title)}: ${group.title}`, paper: 1, scope: "SL+HL" }))),
    });
  }
  for (const topic of tree.paper2.topics) {
    topics.push({
      id: topic.id, label: `P2 · ${topic.title}`, paper: 2, scope: "SL+HL",
      sections: topic.groups.map((group) => ({ id: group.id, label: P2_GROUP_LABELS[group.id] ?? group.title, paper: 2, scope: "SL+HL" })),
    });
  }
  for (const region of tree.paper3.regions) {
    topics.push({
      id: region.id, label: `P3 · ${region.title}`, paper: 3, scope: "HL",
      sections: region.sections.map((section) => ({ id: section.id, label: section.title, paper: 3, scope: "HL" })),
    });
  }
  // An earlier-syllabus filter sits at the end of its own topic or region, named by its printed 2017-2019 heading.
  for (const filter of earlier.filters) {
    const parent = topics.find((topic) => topic.id === filter.parent);
    if (!parent || parent.paper !== filter.paper || !filter.id.startsWith("earlier:") || !filter.label.endsWith("(earlier syllabus)")) throw new Error(`IB History earlier-syllabus filter ${filter.id} is malformed`);
    parent.sections.push({ id: filter.id, label: filter.label, paper: filter.paper, scope: parent.scope, earlier: true });
  }
  const labels = topics.flatMap((topic) => topic.sections.map((section) => section.label));
  const repeats = labels.filter((label, index) => labels.indexOf(label) !== index);
  if (repeats.length) throw new Error(`IB History section labels repeat: ${[...new Set(repeats)].join(", ")}`);
  const ids = topics.flatMap((topic) => topic.sections.map((section) => section.id));
  if (new Set(ids).size !== ids.length) throw new Error("IB History section ids repeat");
  for (const key of Object.keys(P2_GROUP_LABELS)) if (!ids.includes(key)) throw new Error(`IB History P2 relabel ${key} is not a section`);
  const sectionCount = { 1: 30, 2: 36, 3: 72 };
  for (const [paper, count] of Object.entries(sectionCount)) {
    const got = topics.filter((topic) => topic.paper === Number(paper)).reduce((sum, topic) => sum + topic.sections.filter((section) => !section.earlier).length, 0);
    if (got !== count) throw new Error(`IB History paper ${paper} has ${got} sections, expected ${count}`);
  }
  return topics;
}

/** The shared student tree. A section's `banks` lists the banks whose questions carry it: a bank's picker shows only those. */
export function studentTaxonomy(source, usedByBank) {
  const banksFor = (id) => Object.keys(usedByBank).filter((bank) => usedByBank[bank].has(id));
  const topics = guideTopics(source.tree, source.earlier).map((topic) => {
    const sections = topic.sections.map((section) => ({ id: section.id, code: section.id, label: section.label, official: !section.earlier, paper: section.paper, scope: section.scope, banks: banksFor(section.id) }));
    return { id: topic.id, code: topic.id, label: topic.label, official: true, paper: topic.paper, scope: topic.scope, banks: Object.keys(usedByBank).filter((bank) => sections.some((entry) => entry.banks.includes(bank))), sections };
  });
  return {
    artifact: "ib_history_student_taxonomy",
    version: "ib_history_source_backed_taxonomy@1",
    boardcode: "IB History",
    note: "The 2020 guide (first assessment 2017) in its own order: Paper 1 prescribed subjects (case study and bullet group), Paper 2 world history topics (prescribed-content group), Paper 3 regions (section, HL only), each topic or region ending with an (earlier syllabus) filter where 2017-2019 questions fall outside the current wording. A bank's picker shows only the sections that carry at least one of its questions.",
    sourceTaxonomyPath: "data/taxonomy/tree.json",
    sourceTaxonomySHA256: SOURCE_SHA256.tree,
    topics,
  };
}

const keyFor = (pattern, prefix, asset, what) => {
  const match = pattern.exec(asset.path);
  if (!match) throw new Error(`Unexpected IB History ${what} asset path: ${asset.path}`);
  return `${prefix}/${match[1]}`;
};
const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const stimulusKey = (stimulusId, asset) => keyFor(new RegExp(`^assets/stimuli/${escape(stimulusId)}/([a-z0-9-]+\\.webp)$`), `stimuli/${stimulusId}`, asset, "stimulus");
const markbandKey = (markbandId, asset) => keyFor(new RegExp(`^assets/${escape(markbandId.replace(/-markbands$/, ""))}/markbands/([a-z0-9-]+\\.webp)$`), `markbands/${markbandId}`, asset, "markband");
const ownKey = (kind, paperId, asset) => keyFor(new RegExp(`^assets/${escape(paperId)}/${kind}/([a-z0-9-]+\\.webp)$`), `${kind}/${paperId}`, asset, kind);

function toQuestion(bank, question, context) {
  const { paper, papers, label, sections, stimulus, markband, provenance } = context;
  const codes = [label.primary, ...label.secondaries, ...label.earlier];
  if (new Set(codes).size !== codes.length) throw new Error(`IB History ${question.id} repeats a label`);
  const resolved = codes.map((code) => {
    const hit = sections.get(code);
    if (!hit) throw new Error(`IB History ${question.id} uses unknown section ${code}`);
    return hit;
  });
  if (resolved.some((hit) => hit.section.paper !== question.paper)) throw new Error(`IB History ${question.id}: a label belongs to another paper`);
  if (label.marks !== question.marks) throw new Error(`IB History ${question.id} label marks ${label.marks} != ${question.marks}`);
  if (!(question.marks > 0)) throw new Error(`IB History ${question.id} has no positive printed marks`);
  const month = { may: "May", nov: "November" }[question.month];
  if (!month) throw new Error(`Unknown IB History session: ${question.month}`);
  // A time-zone repeat is one question; its other printings go in alsoIn so the year/session/zone/paper filters find it
  // under every paper it was printed in (as CBSE does for questions shared between sets).
  if (question.appearances[0]?.paper_id !== question.paper_id) throw new Error(`IB History ${question.id}: its own paper must be its first appearance`);
  const alsoIn = question.appearances.slice(1).map((entry) => {
    const other = papers.get(entry.paper_id);
    if (!other) throw new Error(`IB History ${question.id} appears in unknown paper ${entry.paper_id}`);
    if (entry.number !== question.number) throw new Error(`IB History ${question.id}: its repeat in ${entry.paper_id} is printed as Q${entry.number}, not Q${question.number}`);
    if (other.year !== question.year || other.month !== question.month || other.paper !== question.paper || (other.region ?? null) !== (paper.region ?? null) || other.tz !== entry.tz) {
      throw new Error(`IB History ${question.id}: appearance ${entry.paper_id} is not the same exam in another time zone`);
    }
    return { year: other.year, session: month, zone: `TZ${entry.tz}`, paper: other.paper };
  });
  if (new Set([`TZ${question.tz}`, ...alsoIn.map((set) => set.zone)]).size !== alsoIn.length + 1) throw new Error(`IB History ${question.id} lists a time zone twice`);
  if (![1, 2, 3].includes(question.paper)) throw new Error(`IB History ${question.id} paper ${question.paper}`);
  if (question.paper === 3 && bank !== "ib-history-hl") throw new Error(`IB History ${question.id}: Paper 3 is HL only`);
  if (!(paper.printed_max > 0)) throw new Error(`IB History ${paper.paper_id} has no printed total`);

  const own = question.question_images.map((asset) => ownKey("questions", question.paper_id, asset));
  const ms = question.markscheme_images.map((asset) => ownKey("markschemes", question.paper_id, asset));
  if (!own.length || !ms.length) throw new Error(`IB History ${question.id} is missing crops`);
  if (Boolean(question.stimulus_id) !== Boolean(stimulus)) throw new Error(`IB History ${question.id} stimulus reference drifted`);
  if (Boolean(question.markband_id) !== Boolean(markband)) throw new Error(`IB History ${question.id} markband reference drifted`);
  if (stimulus && !stimulus.used_by.includes(question.id)) throw new Error(`IB History ${question.id} is not listed as a user of ${stimulus.stimulus_id}`);
  if (markband && !markband.used_by.includes(question.id)) throw new Error(`IB History ${question.id} is not listed as a user of ${markband.markband_id}`);
  if (stimulus && (typeof stimulus.accessible_text !== "string" || !stimulus.accessible_text.trim())) throw new Error(`IB History ${stimulus.stimulus_id} has no accessible_text`);
  let keptBand = [];
  if (markband) {
    const positions = question.markband_positions;
    if (!Array.isArray(positions) || !positions.length) throw new Error(`IB History ${question.id} has a markband set but no markband_positions`);
    if (positions.some((position, index) => !Number.isInteger(position) || position < 1 || position > markband.images.length || (index > 0 && position <= positions[index - 1]))) throw new Error(`IB History ${question.id} markband_positions ${JSON.stringify(positions)} are not ascending 1-based positions within ${markband.images.length}`);
    keptBand = positions.map((position) => markband.images[position - 1]);
  } else if (question.markband_positions?.length) {
    throw new Error(`IB History ${question.id} has markband_positions without a markband set`);
  }
  const stimulusImages = stimulus ? stimulus.images.map((asset) => stimulusKey(stimulus.stimulus_id, asset)) : [];
  const stimulusHashes = stimulus ? stimulus.images.map((asset) => asset.sha256) : [];
  const questionImages = [...stimulusImages, ...own];
  const questionImageHashes = [...stimulusHashes, ...question.question_images.map((asset) => asset.sha256)];
  const markschemeImages = [...ms, ...keptBand.map((asset) => markbandKey(markband.markband_id, asset))];
  const markschemeImageHashes = [...question.markscheme_images.map((asset) => asset.sha256), ...keptBand.map((asset) => asset.sha256)];

  const [primary] = resolved;
  const secondaryTopics = [...new Map(resolved.slice(1).map((hit) => hit.topic).filter((topic) => topic.id !== primary.topic.id).map((topic) => [topic.id, topic])).values()];
  const subtopics = [...new Set(resolved.map((hit) => hit.section.label))];
  return {
    id: question.id,
    canonicalId: question.id,
    bankSlug: bank,
    paperId: question.paper_id,
    number: question.number,
    paper: question.paper,
    year: question.year,
    session: month,
    zone: `TZ${question.tz}`,
    timezone: `TZ${question.tz}`,
    ...(alsoIn.length ? { alsoIn } : {}),
    level: BANKS[bank].level,
    component: `P${question.paper}`,
    courseEra: "2017",
    era: "2017",
    subject: "History",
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
    maxMarks: paper.printed_max,
    marksSource: "printed_question_paper",
    summary: question.text.slice(0, 220),
    // A Paper 1 question carries its sources as text after its own text; the summary stays the question alone.
    accessibleText: stimulus ? `${question.text}\n\nSources:\n${stimulus.accessible_text.trim()}` : question.text,
    ...(stimulus ? { searchSourceText: question.text } : {}),
    ...(stimulus ? { stimulusId: stimulus.stimulus_id, stimulusImageCount: stimulusImages.length, stimulusKey: sha256(stimulusHashes.join("\n")).slice(0, 16) } : {}),
    ...(markband ? { markbandId: markband.markband_id } : {}),
    questionImages,
    markschemeImages,
    questionImageHashes,
    markschemeImageHashes,
    officialMarkscheme: { images: markschemeImages, imageHashes: markschemeImageHashes },
    officialCodeRefs: codes,
    sourceQuestionUrl: provenance.question,
    sourceMarkSchemeUrl: provenance.markscheme,
    sourceType: "actual_past_paper",
    sourceId: question.id,
    publicationStatus: CANDIDATE_PUBLICATION_STATUS,
    classificationReviewStatus: "candidate_not_approved",
    classificationProvenance: {
      selectedSource: "final-labels",
      labelSource: label.source,
      primaryCode: label.primary,
      secondaryCodes: label.secondaries,
      earlierCodes: label.earlier,
      appearances: question.appearances.map((entry) => entry.paper_id),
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
  const tree = await pinned(sourceRoot, "data/taxonomy/tree.json", SOURCE_SHA256.tree);
  const earlier = await pinned(sourceRoot, "data/taxonomy/earlier-syllabus.json", SOURCE_SHA256.earlier);
  const acquisition = await pinned(sourceRoot, "data/acquisition-manifest.json", SOURCE_SHA256.acquisitionManifest);
  const source = { tree, earlier };

  const questions = segmentation.questions;
  if (questions.length !== EXPECTED.sourceQuestions || new Set(questions.map((question) => question.id)).size !== EXPECTED.sourceQuestions) throw new Error(`IB History source has ${questions.length} questions`);
  if (papersFile.papers.length !== EXPECTED.papers || papersFile.failures.length) throw new Error("IB History papers drifted");
  const heldPapers = new Set(papersFile.held.map((entry) => entry.paper_id));
  if (questions.some((question) => heldPapers.has(question.paper_id))) throw new Error("A held paper's questions must not appear");
  const labelRows = finalLabels.labels.filter((label) => label.status === "labelled");
  const heldLabels = new Set(finalLabels.labels.filter((label) => label.status === "held").map((label) => label.id));
  if (labelRows.length + heldLabels.size !== finalLabels.labels.length) throw new Error("IB History labels carry an unknown status");
  if (finalLabels.labels.length !== EXPECTED.sourceQuestions || new Set(finalLabels.labels.map((label) => label.id)).size !== EXPECTED.sourceQuestions) throw new Error("IB History labels do not cover the source questions once each");
  const labels = new Map(labelRows.map((label) => [label.id, label]));
  const papers = new Map(papersFile.papers.map((paper) => [paper.paper_id, paper]));
  const stimuli = new Map(stimuliFile.stimuli.map((entry) => [entry.stimulus_id, entry]));
  const markbands = new Map(markbandsFile.markbands.map((entry) => [entry.markband_id, entry]));
  if (stimuli.size !== EXPECTED.stimuli || markbands.size !== EXPECTED.markbands) throw new Error("IB History shared sets drifted");
  for (const entry of markbands.values()) if (entry.markband_id !== `${entry.paper_id}-markbands`) throw new Error(`Markband id ${entry.markband_id} is not its paper's`);

  // Every source URL must be one of the kept, identity-checked files.
  const acquired = new Map(acquisition.papers.filter((paper) => paper.status === "complete").map((paper) => [paper.id, paper]));
  const sourceUrls = (paperId) => {
    const paper = papers.get(paperId);
    const entry = acquired.get(paper?.source_id);
    if (!entry || entry.qp?.identity !== "pass" || entry.ms?.identity !== "pass" || !entry.qp.url || !entry.ms.url) throw new Error(`IB History ${paperId} is not a kept, identity-checked source pair`);
    if (entry.qp.sha256 !== paper.qp_sha256 || entry.ms.sha256 !== paper.ms_sha256) throw new Error(`IB History ${paperId} source hashes disagree with the acquisition manifest`);
    return { question: entry.qp.url, markscheme: entry.ms.url };
  };

  const draft = studentTaxonomy(source, Object.fromEntries(Object.keys(BANKS).map((bank) => [bank, new Set()])));
  const sections = new Map(draft.topics.flatMap((topic) => topic.sections.map((section) => [section.id, { topic, section }])));
  const usedByBank = Object.fromEntries(Object.keys(BANKS).map((bank) => [bank, new Set()]));
  const bankOf = (level) => Object.keys(BANKS).find((slug) => BANKS[slug].level === level);
  const served = correctAppearances(questions).filter((question) => labels.has(question.id));
  for (const question of served) {
    const label = labels.get(question.id);
    const expectedBanks = question.paper === 3 ? ["HL"] : ["HL", "SL"];
    if (JSON.stringify([...question.serves_banks].sort()) !== JSON.stringify(expectedBanks)) throw new Error(`IB History ${question.id} serves ${question.serves_banks}`);
    for (const level of question.serves_banks) for (const code of [label.primary, ...label.secondaries, ...label.earlier]) usedByBank[bankOf(level)].add(code);
  }
  const taxonomy = studentTaxonomy(source, usedByBank);
  const taxonomySerialized = `${JSON.stringify(taxonomy, null, 2)}\n`;
  const taxonomyFileSha = sha256(taxonomySerialized);

  const built = {};
  for (const [bank, config] of Object.entries(BANKS)) {
    const rows = [];
    for (const question of served) {
      if (!question.serves_banks.includes(config.level)) continue;
      const paper = papers.get(question.paper_id);
      if (!paper) throw new Error(`IB History ${question.id} has no paper ${question.paper_id}`);
      rows.push(toQuestion(bank, question, {
        paper,
        papers,
        label: labels.get(question.id),
        sections,
        stimulus: question.stimulus_id ? stimuli.get(question.stimulus_id) : null,
        markband: question.markband_id ? markbands.get(question.markband_id) : null,
        provenance: sourceUrls(question.paper_id),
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
        sourceRepository: "ib-history-topic-practice",
        sourceCommit: SOURCE_COMMIT,
        sourceSha256: SOURCE_SHA256,
        heldQuestions: { count: heldLabels.size, sha256: sha256([...heldLabels].sort().join("\n")) },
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
  return { banks: built, taxonomy, taxonomySerialized, held: [...heldLabels].sort(), sourceRoot };
}

/** Local-only check: every referenced crop exists under the source workspace and has the SHA-256 the segmentation recorded. */
export async function verifyCropFiles(sourceRoot) {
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
      ...(question.alsoIn ? { alsoIn: question.alsoIn.map((set) => ({ ...set })) } : {}),
      component: question.component,
      marks: question.marks,
    })),
  };
}

export async function writeRuntimes({ repo = path.resolve(import.meta.dirname, ".."), sourceRoot = sourceRootPath(), verifyCrops = true } = {}) {
  const built = await buildRuntimes({ sourceRoot });
  const cropsChecked = verifyCrops ? await verifyCropFiles(sourceRoot) : null;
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
    heldQuestions: result.held,
  }, null, 2));
}
