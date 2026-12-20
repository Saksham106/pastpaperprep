#!/usr/bin/env node
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { verified0580RetrievalAdditions } from '../src/lib/igcse-0580-source-retrieval.mjs';
import { project0580Sections, IGCSE_0580_SECTION_OVERLAY } from '../src/lib/igcse-0580-section-retrieval-v3.mjs';
import { project0606ApprovedSections } from "../src/lib/igcse-0606-section-retrieval-v3.mjs";
import { project0606Topics } from "../src/lib/igcse-0606-official.mjs";
import { project0455Sections } from "../src/lib/igcse-0455-official.mjs";
import { project0610Sections } from "../src/lib/igcse-0610-official.mjs";
import { project0654Sections } from "../src/lib/igcse-0654-official.mjs";
import { project0625Sections } from "../src/lib/igcse-0625-official.mjs";
import { project0620Sections } from "../src/lib/igcse-0620-official.mjs";
import { currentLabelTags, legacyAaItems } from "../src/lib/current-syllabus-tags.mjs";
import { applyIbChemistryLabels } from "../src/lib/ib-chemistry-labels.mjs";
import { calculatorAllowed } from "../src/lib/calculator-policy.mjs";
import { publishedIndexBanks } from "../src/lib/held-banks.mjs";
import { cbseAlsoIn } from "../src/lib/cbse-sets.mjs";
import { isMcqRow } from "../src/lib/mcq-papers.mjs";

const root = join(import.meta.dirname, "..");
const outputDirectory = join(root, "public", "bank-index");
const version = 1;
const granularOverlay = JSON.parse(await readFile(join(root, "src", "data", "math-granular-label-overlay.json"), "utf8"));
const aaTaxonomy = JSON.parse(await readFile(join(root, "src", "data", "aa-official-subtopics", "taxonomy.json"), "utf8"));
const aaOverlay = JSON.parse(await readFile(join(root, "src", "data", "aa-official-subtopics", "overlay.json"), "utf8"));
const biologyOfficialTaxonomy = JSON.parse(await readFile(join(root, "src", "data", "ib-biology-official-subtopics", "taxonomy.json"), "utf8"));
const biologyOfficialOverlay = JSON.parse(await readFile(join(root, "src", "data", "ib-biology-official-subtopics", "overlay.json"), "utf8"));
// CBSE alias ids: a canonical question's other printings (src/lib/cbse-sets.mjs).
const questionIdAliases = JSON.parse(await readFile(join(root, "src", "data", "question-id-aliases.json"), "utf8")).banks;
const ibChemistryLabels = JSON.parse(await readFile(join(root, "src", "data", "reviewed-ib-chemistry-extension-labels.json"), "utf8")).banks;

const explanationIds = new Map(Object.entries(JSON.parse(await readFile(join(root, "src", "data", "explanations", "available.json"), "utf8")))
  .map(([bank, ids]) => [bank, new Set(ids)]));
// Local preview only (never set in Vercel): flag questions that have a file in public/dev-explanations/<bank>/.
if (process.env.NEXT_PUBLIC_EXPLANATIONS_DEV === "1") {
  const devRoot = join(root, "public", "dev-explanations");
  for (const bank of await readdir(devRoot).catch(() => [])) {
    const ids = explanationIds.get(bank) ?? new Set();
    for (const file of await readdir(join(devRoot, bank)).catch(() => [])) if (file.endsWith(".json")) ids.add(file.slice(0, -5));
    explanationIds.set(bank, ids);
  }
}
const reviewedBlankPages = JSON.parse(await readFile(join(root, "src", "data", "reviewed-blank-qp.json"), "utf8"));
const scienceAnswerRepairs = JSON.parse(await readFile(join(root, "src", "data", "reviewed-science-mcq-answer-repairs.json"), "utf8"));
const writtenAnswerRepairs = JSON.parse(await readFile(join(root, "src", "data", "reviewed-biology-written-answer-repairs.json"), "utf8"));
const mathsAnswerRepairs = JSON.parse(await readFile(join(root, "src", "data", "reviewed-maths-source-answer-repairs.json"), "utf8"));
const scienceWrittenAnswerRepairs = JSON.parse(await readFile(join(root, "src", "data", "reviewed-science-written-answer-repairs.json"), "utf8"));
const scienceMsRowRepairs = JSON.parse(await readFile(join(root, "src", "data", "reviewed-science-ms-row-repairs.json"), "utf8")).banks;
const scienceCropRepairs0620And0625 = JSON.parse(await readFile(join(root, "src", "data", "reviewed-science-crop-repairs-0620-0625.json"), "utf8")).banks;
const scienceMsContinuationRepairs = JSON.parse(await readFile(join(root, "src", "data", "reviewed-science-ms-continuation-repairs.json"), "utf8")).banks;
const economicsMsRowRepairs = JSON.parse(await readFile(join(root, "src", "data", "reviewed-economics-ms-row-repairs.json"), "utf8"));
const ibMatrixRepairs = JSON.parse(await readFile(join(root, 'src', 'data', 'reviewed-ib-matrix-head-repairs.json'), 'utf8'));
const ibBoundaryRepairs = JSON.parse(await readFile(join(root, 'src', 'data', 'reviewed-ib-boundary-batch-repairs.json'), 'utf8'));
const ibScienceCropRepairs = JSON.parse(await readFile(join(root, 'src', 'data', 'reviewed-ib-science-crop-repairs.json'), 'utf8'));
const ibMathsMsRowRepairs = JSON.parse(await readFile(join(root, 'src', 'data', 'reviewed-ib-maths-ms-row-repairs.json'), 'utf8')).banks;
const ibSharedStimulusRepairs = JSON.parse(await readFile(join(root, 'src', 'data', 'reviewed-ib-shared-stimulus-repairs.json'), 'utf8')).banks;
const ibQuestionBoundaryRepairsV1 = JSON.parse(await readFile(join(root, 'src', 'data', 'reviewed-ib-question-boundary-repairs.json'), 'utf8')).banks;
const ibQuestionBoundaryRepairsV2 = JSON.parse(await readFile(join(root, 'src', 'data', 'reviewed-ib-question-boundary-repairs-v2.json'), 'utf8')).banks;
// Same union as src/lib/reviewed-ib-question-boundaries.ts (v1 Biology, v2 Physics; never the same question).
const ibQuestionBoundaryRepairs = {};
for (const banks of [ibQuestionBoundaryRepairsV1, ibQuestionBoundaryRepairsV2]) for (const [bank, entries] of Object.entries(banks)) {
  for (const id of Object.keys(entries)) if (ibQuestionBoundaryRepairs[bank]?.[id]) throw new Error(`Two reviewed IB question boundaries for ${bank}:${id}`);
  ibQuestionBoundaryRepairs[bank] = { ...(ibQuestionBoundaryRepairs[bank] ?? {}), ...entries };
}
const ibSharedStimulusRepairsV2 = JSON.parse(await readFile(join(root, 'src', 'data', 'reviewed-ib-shared-stimulus-repairs-v2.json'), 'utf8')).banks;
const ibChemistryRotatedMs = JSON.parse(await readFile(join(root, 'src', 'data', 'reviewed-ib-chemistry-rotated-ms-repairs.json'), 'utf8')).banks;
const continuation0606 = JSON.parse(await readFile(join(root, 'src', 'data', 'reviewed-0606-ms-continuation-repairs.json'), 'utf8'));
const rightEdge0606 = JSON.parse(await readFile(join(root, 'src', 'data', 'reviewed-0606-ms-right-edge-repairs.json'), 'utf8'));
const historicalCropRepairs = JSON.parse(await readFile(join(root, 'src', 'data', 'reviewed-biology-historical-crop-repairs.json'), 'utf8'));
const biologyPrintedMarks = JSON.parse(await readFile(join(root, 'src', 'data', 'reviewed-biology-printed-marks.json'), 'utf8'));
const questionSplits0606 = JSON.parse(await readFile(join(root, 'src', 'data', 'reviewed-0606-question-splits.json'), 'utf8'));
const questionSplits0580 = JSON.parse(await readFile(join(root, 'src', 'data', 'reviewed-0580-question-splits.json'), 'utf8'));
const removedPartMarks = JSON.parse(await readFile(join(root, 'src', 'data', 'reviewed-science-removed-part-marks.json'), 'utf8')).entries;
const gapRepairImages = new Map(JSON.parse(await readFile(join(root, 'src', 'data', 'reviewed-2026-gap-repairs.json'), 'utf8')).questionImages.map((entry) => [`${entry.bank}:${entry.id}`, entry]));
// Same projection as src/lib/reviewed-biology-historical-crops.ts (counts and marks only).
function historicalEntry(bank, raw) {
  return bank === historicalCropRepairs.bank && Object.prototype.hasOwnProperty.call(historicalCropRepairs.entries, raw.id)
    ? historicalCropRepairs.entries[raw.id] : null;
}
function historicalCount(bank, raw, role, paths) {
  const list = historicalEntry(bank, raw)?.[role];
  if (!list) return null;
  if (JSON.stringify(paths) !== JSON.stringify(list.oldPaths) || list.newPaths.length < 1) throw new Error(`Reviewed historical crop count disagrees with ${bank}:${raw.id}`);
  return list.newPaths.length;
}
function historicalMarks(bank, raw) {
  const marks = typeof raw.marks === "number" ? raw.marks : null;
  const repair = historicalEntry(bank, raw)?.marks;
  if (!repair) return printedMarks(bank, raw, marks);
  if (marks !== repair.old || !Number.isInteger(repair.new)) throw new Error(`Reviewed historical marks disagree with ${bank}:${raw.id}`);
  return printedMarks(bank, raw, repair.new);
}
// Same projection as src/lib/reviewed-biology-printed-marks.ts.
function printedMarks(bank, raw, marks) {
  // Same projection as src/lib/reviewed-ib-question-boundaries.ts (marks).
  const boundary = ibQuestionBoundaryRepairs[bank]?.[raw.id];
  if (boundary) {
    if (marks !== boundary.marks.old) throw new Error(`Reviewed IB question boundary disagrees with ${bank}:${raw.id}`);
    return boundary.marks.new;
  }
  // Same projection as src/lib/reviewed-science-removed-part-marks.ts.
  const removed = removedPartMarks[bank]?.[raw.id];
  if (removed) {
    // Owner decision 2026-11-19: the marks students can score (printed total minus the removed parts).
    const removedMarks = removed.removedParts.reduce((sum, part) => sum + part.marks, 0);
    if (marks !== removed.old || removed.printedTotal - removedMarks !== removed.assessableMarks || !(removed.assessableMarks > 0)) throw new Error(`Reviewed removed-part marks disagree with ${bank}:${raw.id}`);
    return removed.assessableMarks;
  }
  // Same projection as src/lib/reviewed-0580-question-splits.ts.
  const split0580 = bank === questionSplits0580.bank ? questionSplits0580.entries[raw.id] : undefined;
  if (split0580) {
    if (marks !== split0580.marks.old) throw new Error(`Reviewed 0580 question split disagrees with ${bank}:${raw.id}`);
    return split0580.marks.new;
  }
  const split = bank === questionSplits0606.bank ? questionSplits0606.entries[raw.id] : undefined;
  if (split) {
    // Same projection as src/lib/reviewed-0606-question-splits.ts.
    if (marks !== split.marks.old) throw new Error(`Reviewed 0606 question split disagrees with ${bank}:${raw.id}`);
    return split.marks.new;
  }
  if (bank !== biologyPrintedMarks.bank || !Object.prototype.hasOwnProperty.call(biologyPrintedMarks.entries, raw.id)) return marks;
  const repair = biologyPrintedMarks.entries[raw.id];
  if (marks !== repair.old || !Number.isInteger(repair.new) || repair.new <= 0) throw new Error(`Reviewed printed marks disagree with ${bank}:${raw.id}`);
  return repair.new;
}
function activeMarkschemeImageCount(bank, raw) {
  // Same projection as src/lib/reviewed-0606-ms-continuation-repairs.ts, applied after the source-grid and right-edge overlays.
  const continuation = bank === continuation0606.bank && Object.prototype.hasOwnProperty.call(continuation0606.entries, raw.id) ? continuation0606.entries[raw.id] : null;
  if (continuation) {
    const served = rightEdge0606.entries[raw.id]?.newPaths ?? mathsAnswerRepairs[bank]?.[raw.id]?.newPaths ?? strings(raw.markschemeImages);
    if (JSON.stringify(served) !== JSON.stringify(continuation.oldPaths) || continuation.newPaths.length <= served.length) throw new Error(`Reviewed 0606 continuation count disagrees with ${bank}:${raw.id}`);
    return continuation.newPaths.length;
  }
  // Same projection as src/lib/reviewed-ib-chemistry-rotated-ms.ts.
  const rotated = ibChemistryRotatedMs[bank]?.[raw.id];
  if (rotated) {
    const sourcePaths=Array.from(new Set([...strings(raw.markschemeImages),...strings(raw.officialMarkscheme?.images)]));
    if(JSON.stringify(sourcePaths)!==JSON.stringify(rotated.oldPaths)||rotated.newPaths.length<1||ibScienceCropRepairs.banks[bank]?.[raw.id])throw new Error(`Reviewed IB Chemistry rotated mark-scheme count disagrees with ${bank}:${raw.id}`);
    return rotated.newPaths.length;
  }
  const ibScience = ibScienceCropRepairs.banks[bank]?.[raw.id];
  if (ibScience) {
    // Economics rows repeat the same crops in both lists; the runtime de-duplicates them for private banks.
    const sourcePaths=Array.from(new Set([...strings(raw.markschemeImages),...strings(raw.officialMarkscheme?.images)]));
    if(JSON.stringify(sourcePaths)!==JSON.stringify(ibScience.oldPaths)||ibScience.newPaths.length<1)throw new Error(`Reviewed IB science crop count disagrees with ${bank}:${raw.id}`);
    return ibScience.newPaths.length;
  }
  const economicsRows = bank === economicsMsRowRepairs.bank && Object.prototype.hasOwnProperty.call(economicsMsRowRepairs.entries, raw.id)
    ? economicsMsRowRepairs.entries[raw.id] : null;
  if (economicsRows) {
    // Same projection as src/lib/reviewed-mcq-answer-repairs.ts: private banks de-duplicate the two answer lists.
    const sourcePaths=Array.from(new Set([...strings(raw.markschemeImages),...strings(raw.officialMarkscheme?.images)]));
    if(JSON.stringify(sourcePaths)!==JSON.stringify(economicsRows.oldPaths)||economicsRows.newPaths.length<1)throw new Error(`Reviewed economics mark-scheme row count disagrees with ${bank}:${raw.id}`);
    return economicsRows.newPaths.length;
  }
  const ibMathsRows = Object.prototype.hasOwnProperty.call(ibMathsMsRowRepairs[bank] ?? {}, raw.id) ? ibMathsMsRowRepairs[bank][raw.id] : null;
  if (ibMathsRows) {
    // Same projection as src/lib/reviewed-mcq-answer-repairs.ts, checked before the sealed IB overlays.
    const sourcePaths=[...strings(raw.markschemeImages),...strings(raw.officialMarkscheme?.images)];
    if(JSON.stringify(sourcePaths)!==JSON.stringify(ibMathsRows.oldPaths)||ibMathsRows.newPaths.length<1)throw new Error(`Reviewed IB maths mark-scheme row count disagrees with ${bank}:${raw.id}`);
    return ibMathsRows.newPaths.length;
  }
  const ibBoundary = ibBoundaryRepairs.banks[bank]?.[raw.id];
  if (ibBoundary) {
    const sourcePaths=[...strings(raw.markschemeImages),...strings(raw.officialMarkscheme?.images)];
    if(JSON.stringify(sourcePaths)!==JSON.stringify(ibBoundary.oldPaths)||ibBoundary.newPaths.length<1)throw new Error(`Reviewed IB boundary count disagrees with ${bank}:${raw.id}`);
    return ibBoundary.newPaths.length;
  }
  const ibMatrix = bank === ibMatrixRepairs.bank ? ibMatrixRepairs.entries[raw.id] : null;
  if (ibMatrix) {
    const sourcePaths=[...strings(raw.markschemeImages),...strings(raw.officialMarkscheme?.images)];
    if(JSON.stringify(sourcePaths)!==JSON.stringify(ibMatrix.oldPaths)||ibMatrix.newPaths.length<1)throw new Error(`Reviewed IB answer count disagrees with ${bank}:${raw.id}`);
    return ibMatrix.newPaths.length;
  }
  const historical = historicalCount(bank, raw, 'markscheme', Array.from(new Set([...strings(raw.markschemeImages), ...strings(raw.officialMarkscheme?.images)])));
  if (historical !== null) return historical;
  const written = bank === 'igcse-biology-0610' ? writtenAnswerRepairs[raw.id] : null;
  const maths = mathsAnswerRepairs[bank]?.[raw.id];
  const scienceWritten = scienceMsRowRepairs[bank]?.[raw.id] ?? scienceCropRepairs0620And0625[bank]?.[raw.id] ?? scienceMsContinuationRepairs[bank]?.[raw.id] ?? scienceWrittenAnswerRepairs[bank]?.[raw.id];
  const repair = scienceWritten ?? maths ?? written ?? scienceAnswerRepairs[bank]?.[raw.id];
  if (!repair) return null;
  if (JSON.stringify(strings(raw.markschemeImages)) !== JSON.stringify(repair.oldPaths) ||
      ((written || maths || scienceWritten) ? repair.newPaths.length < 1 : repair.newPaths.length !== 1)) {
    throw new Error(`Reviewed answer count disagrees with ${bank}:${raw.id}`);
  }
  return repair.newPaths.length;
}
const retiredQuestionCrops = JSON.parse(await readFile(join(root, "src", "data", "retired-question-crops.json"), "utf8"));
function activeQuestionImageCount(bank, raw) {
  const paths = strings(raw.questionImages);
  // Same projection as src/lib/reviewed-ib-shared-stimulus.ts (counts only).
  // Same projection as src/lib/reviewed-ib-question-boundaries.ts (counts only).
  const ibBoundary = ibQuestionBoundaryRepairs[bank]?.[raw.id];
  if (ibBoundary) {
    if (JSON.stringify(paths) !== JSON.stringify(ibBoundary.oldPaths)) throw new Error(`Reviewed IB question boundary disagrees with ${bank}:${raw.id}`);
    return ibBoundary.newPaths.length;
  }
  if (ibSharedStimulusRepairs[bank]?.[raw.id] && ibSharedStimulusRepairsV2[bank]?.[raw.id]) throw new Error(`Two reviewed IB shared-stimulus crops for ${bank}:${raw.id}`);
  const ibShared = ibSharedStimulusRepairs[bank]?.[raw.id] ?? ibSharedStimulusRepairsV2[bank]?.[raw.id];
  if (ibShared) {
    if (JSON.stringify(paths) !== JSON.stringify(ibShared.oldPaths)) throw new Error(`Reviewed IB shared-stimulus crop disagrees with ${bank}:${raw.id}`);
    return ibShared.newPaths.length;
  }
  // Same projection as src/lib/reviewed-2026-gap-repairs.ts (counts only): a reference page appended to the exact raw list.
  const gapRepair = gapRepairImages.get(`${bank}:${raw.id}`);
  if (gapRepair) {
    if (JSON.stringify(paths) !== JSON.stringify(gapRepair.oldPaths)) throw new Error(`Reviewed 2026 gap crop repair disagrees with ${bank}:${raw.id}`);
    return paths.length + gapRepair.appendPaths.length;
  }
  const reviewed = reviewedBlankPages.entries[bank]?.[raw.id] ?? [];
  const retired = retiredQuestionCrops[bank]?.[raw.id] ?? [];
  const approved = new Set([...reviewed.map((item) => item.path), ...retired]);
  if (approved.size && (approved.size !== reviewed.length + retired.length || [...approved].some((path) => !paths.includes(path)) ||
    paths.length <= approved.size)) throw new Error(`Reviewed crop list disagrees with ${bank}:${raw.id}`);
  return historicalCount(bank, raw, 'question', paths.filter((path) => !approved.has(path))) ?? paths.length - approved.size;
}
const overlayBankForSlug = (slug) => ({
  "igcse-additional": "0606",
  "ib-hl": "ib-aa-hl",
  "ib-sl": "ib-aa-sl",
}[slug] ?? slug);
const granularByKey = new Map();
for (const row of granularOverlay.labels) {
  const key = `${row.bank}:${row.id}`;
  granularByKey.set(key, [...(granularByKey.get(key) ?? []), row.label]);
}
const aaGroupNames = new Map(aaTaxonomy.groups.map((group) => [group.id, group.studentFacingName]));
const aaRecords = new Map(aaOverlay.records.map((record) => [`${record.level}:${record.id}`, record]));
const biologyGroupNames = new Map(biologyOfficialTaxonomy.curatedGroups.map((group) => [group.id, group.studentFacingName]));
const biologyRecords = new Map(biologyOfficialOverlay.rows.map((record) => [`${record.bank}:${record.id}`, record]));
function currentAaRecord(bank, raw) {
  const level = bank === "ib-sl" && raw.subject?.toLocaleLowerCase() === "mathematics: analysis and approaches sl"
    ? "SL"
    : bank === "ib-hl" && raw.courseEra === "aa-hl" && raw.course?.toLocaleLowerCase() === "mathematics: analysis and approaches hl"
      ? "HL"
      : null;
  return level ? aaRecords.get(`${level}:${raw.id}`) ?? (() => { throw new Error(`Missing official AA classification for ${raw.id}`); })() : null;
}
/** A tagged row's secondary topics plus the bank topics of its reviewed current-syllabus labels (never its primary); untagged rows unchanged, as in questions.ts. */
function withCurrentTopics(secondaryTopics, tags, primaryTopic) {
  if (!tags) return secondaryTopics;
  return [...new Set([...secondaryTopics, ...tags.topics])].filter((topic) => topic !== primaryTopic);
}
function currentBiologyRecord(bank, raw) {
  if (bank !== "ib-biology-hl" && bank !== "ib-biology-sl") return null;
  return biologyRecords.get(`${bank}:${raw.id}`) ?? (() => { throw new Error(`Missing official Biology classification for ${raw.id}`); })();
}
const biologyGroupLabels = (record) => [record.primary, ...record.secondary]
  .filter(Boolean)
  .map((group) => biologyGroupNames.get(group.id) ?? (() => { throw new Error(`Unknown official Biology group ${group.id}`); })());
const biologyPrimaryTopic = (record, raw) => record.primary?.parentTopic ?? raw.primaryTopic ?? "Other";
const bankSources = [
  ...["igcse", "igcse-additional", "ib-hl", "ib-sl", "ib-ai-hl", "ib-ai-sl", "ib-chemistry-hl", "ib-chemistry-sl", "ib-physics-hl", "ib-physics-sl", "ib-biology-hl", "ib-biology-sl"]
    .map((bank) => ({ bank, directory: "raw" })),
  ...["ib-economics-hl", "ib-economics-sl", "igcse-biology-0610", "igcse-economics-0455", "igcse-chemistry-0620", "igcse-physics-0625", "igcse-coordinated-sciences-0654", "igcse-computer-science-0478", "ib-computer-science-hl", "ib-computer-science-sl", "ib-business-management-hl", "ib-business-management-sl", "ib-psychology-hl", "ib-psychology-sl", "ib-history-hl", "ib-history-sl", "ib-ess-hl", "ib-ess-sl", "a-level-maths-9709", "a-level-physics-9702", "a-level-chemistry-9701", "a-level-biology-9700", "a-level-economics-9708", "a-level-computer-science-9618", "a-level-further-maths-9231", "cbse-12-chemistry", "cbse-10-science", "cbse-12-physics", "cbse-12-biology", "cbse-10-maths", "cbse-12-maths", "cbse-12-economics", "cbse-12-accountancy"]
    .map((bank) => ({ bank, directory: "production" })),
];
const banks = bankSources.map(({ bank }) => bank);
/**
 * Held (pendingStorage) banks get no static index outside the dev-only preview, so a production build never
 * publishes a staged bank's metadata; scripts/verify-held-bank-artifacts.mjs asserts it after `npm run build`.
 * Stale files of every known bank, held or not, are still removed below.
 * @param {Record<string, string | undefined>} [environment]
 */
export const publishedBankSources = (environment = process.env) => {
  const published = new Set(publishedIndexBanks(banks, environment));
  return bankSources.filter(({ bank }) => published.has(bank));
};
const forbiddenKeys = [
  "summary", "accessibleText", "searchText", "solution", "sourceQuestionUrl",
  "sourceMarkSchemeUrl", "questionImages", "markschemeImages", "questionAssetPaths",
  "markschemeAssetPaths", "courseEra", "explanationAssetPaths",
];

function strings(value) {
  return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
}

function integer(value) {
  return typeof value === "number" ? value : Number.parseInt(String(value), 10) || 0;
}

/** Same rule as rawAlsoIn in src/lib/questions.ts: keep only complete {year, session, zone, paper} printings. */
function rawAlsoIn(value) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const item = entry && typeof entry === "object" ? entry : {};
    const set = { year: integer(item.year), session: typeof item.session === "string" ? item.session : "", zone: typeof item.zone === "string" ? item.zone : "", paper: integer(item.paper) };
    return set.year && set.session && set.zone && set.paper ? [set] : [];
  });
}

/** @param {any} raw @param {{bank?: string, normalizedProduction?: boolean, localEconomics?: boolean}} options */
export function metadataFromRaw(raw, { bank, normalizedProduction = false, localEconomics = false } = {}) {
  const sourceAddition = bank === 'igcse' ? verified0580RetrievalAdditions(raw) : null;
  const official0580 = bank === 'igcse' ? project0580Sections(raw) : null;
  const officialMarkscheme = raw.officialMarkscheme && typeof raw.officialMarkscheme === "object"
    ? raw.officialMarkscheme
    : {};
  const aa = currentAaRecord(bank, raw);
  const biology = currentBiologyRecord(bank, raw);
  const additional = bank === "igcse-additional" ? project0606Topics(raw) : null;
  const official0606 = bank === "igcse-additional" ? project0606ApprovedSections(raw) : null;
  const economics0455 = bank === "igcse-economics-0455" ? project0455Sections(raw) : null;
  const coordinated = bank === "igcse-coordinated-sciences-0654" && normalizedProduction ? project0654Sections(raw) : null;
  const physics0625 = bank === "igcse-physics-0625" && normalizedProduction ? project0625Sections(raw) : null;
  const chemistry0620 = bank === "igcse-chemistry-0620" && normalizedProduction ? project0620Sections(raw) : null;
  const ibChemistry = applyIbChemistryLabels(ibChemistryLabels, bank, String(raw.id), typeof raw.primaryTopic === "string" ? raw.primaryTopic : "", strings(raw.subtopics), strings(raw.secondaryTopics));
  const official0610 = bank === "igcse-biology-0610" && normalizedProduction;
  const projected0610 = official0610 ? project0610Sections(raw) : null;
  const controlledSkills = official0610 || aa || biology ? [] : strings(raw.skills);
  const studentSubtopics = official0610
    ? projected0610.subtopics
    : coordinated
      ? coordinated.subtopics
    : physics0625
      ? physics0625.subtopics
    : chemistry0620
      ? chemistry0620.subtopics
    : aa
      ? (aa.status === "accepted" ? aa.subtopics.map((id) => aaGroupNames.get(id) ?? (() => { throw new Error(`Unknown official AA group ${id}`); })()) : [])
      : biology
        ? biologyGroupLabels(biology)
        : economics0455?.subtopics ?? ibChemistry?.subtopics ?? strings(raw.subtopics);
  const detailedSubtopics = strings(raw.detailedSubtopics);
  const subtopics = [...new Set(
    studentSubtopics.length
      ? studentSubtopics
      : localEconomics
        ? detailedSubtopics
        : controlledSkills,
  )];
  for (const label of [...(sourceAddition?.subtopics ?? []), ...(official0580?.subtopics ?? []), ...(official0606?.subtopics ?? [])]) if (!subtopics.includes(label)) subtopics.push(label);
  // Reviewed current-syllabus labels for an older-syllabus row (src/lib/current-syllabus-tags.mjs).
  const currentTags = currentLabelTags(bank, String(raw.id));
  for (const label of currentTags?.labels ?? []) if (!subtopics.includes(label)) subtopics.push(label);
  const skillSeed = controlledSkills.length
    ? controlledSkills
    : detailedSubtopics.length
      ? detailedSubtopics
      : subtopics;
  const skills = aa || biology ? [] : localEconomics
    ? [...new Set(controlledSkills)]
    : [...new Set([
      ...skillSeed,
      ...controlledSkills,
      ...detailedSubtopics,
      ...subtopics,
      ...(projected0610?.aliases ?? []),
      ...(coordinated?.aliases ?? []),
      ...(physics0625?.aliases ?? []),
      ...(chemistry0620?.aliases ?? []),
    ])];

  const overlayBank = overlayBankForSlug(bank);
  const officialCodeRefs = biology ? [...biology.officialCodes]
    : chemistry0620 ? chemistry0620.codeRefs
    : physics0625 ? physics0625.codeRefs
    : coordinated ? coordinated.codeRefs
    : official0610 ? projected0610.codeRefs
    : economics0455 ? economics0455.codeRefs
    : [...strings(raw.officialCodeRefs), ...(official0580?.codeRefs ?? []), ...(official0606?.codeRefs ?? [])];
  const metadata = {
    id: typeof raw.id === "string" ? raw.id : "",
    number: integer(raw.number),
    paper: integer(raw.paper),
    year: integer(raw.year),
    session: typeof raw.session === "string" ? raw.session : "",
    primaryTopic: chemistry0620 ? chemistry0620.primaryTopic : physics0625 ? physics0625.primaryTopic : coordinated ? coordinated.primaryTopic : official0610 ? projected0610.primaryTopic : biology ? biologyPrimaryTopic(biology, raw) : aa ? aa.primaryTopic : additional ? additional.primaryTopic : ibChemistry ? ibChemistry.primaryTopic : (typeof raw.primaryTopic === "string" && raw.primaryTopic ? raw.primaryTopic : "Other"),
    secondaryTopics: bank === "igcse" ? [...new Set([...strings(raw.secondaryTopics), ...(sourceAddition?.secondaryTopics ?? []), ...(official0580?.secondaryTopics ?? [])])].filter((topic) => topic !== raw.primaryTopic) : chemistry0620 ? chemistry0620.secondaryTopics : physics0625 ? physics0625.secondaryTopics : coordinated ? coordinated.secondaryTopics : official0610 ? projected0610.secondaryTopics : biology ? [...new Set(biology.secondary.map((group) => group.parentTopic))] : aa ? aa.secondaryTopics : additional ? [...new Set([...additional.secondaryTopics, ...(official0606?.secondaryTopics ?? [])])].filter(topic => topic !== additional.primaryTopic) : ibChemistry ? ibChemistry.secondaryTopics : withCurrentTopics(strings(raw.secondaryTopics), currentTags, raw.primaryTopic),
    skills,
    subtopics,
    granularLabels: aa || biology ? [] : granularByKey.get(`${overlayBank}:${raw.id}`) ?? [],
    ...(officialCodeRefs.length ? { officialCodeRefs } : {}),
    ...(strings(raw.retrievalFacets).length ? { retrievalFacets: strings(raw.retrievalFacets) } : {}),
    ...(aa && strings(aa.officialItems).length ? { officialItems: strings(aa.officialItems) } : legacyAaItems(bank, String(raw.id))?.length ? { officialItems: [...legacyAaItems(bank, String(raw.id))] } : {}),
    subject: (typeof raw.subject === "string" && raw.subject) || (typeof raw.course === "string" ? raw.course : ""),
    option: typeof raw.p3Option === "string" ? raw.p3Option : "",
    zone: (typeof raw.timezone === "string" && raw.timezone) || (typeof raw.zone === "string" ? raw.zone : ""),
    component: typeof raw.component === "string" ? raw.component : "",
    calculator: calculatorAllowed(bank, { paper: integer(raw.paper), year: integer(raw.year) }),
    marks: historicalMarks(bank, raw),
    // Same rule and inputs as src/lib/questions.ts; worksheet PDFs trim these crops' blank tails.
    ...(isMcqRow(bank, { marks: historicalMarks(bank, raw), component: typeof raw.component === "string" ? raw.component : "", format: raw.format }) ? { multipleChoice: true } : {}),
    questionImageCount: activeQuestionImageCount(bank, raw),
    markschemeImageCount: activeMarkschemeImageCount(bank, raw) ?? (normalizedProduction
      ? (strings(officialMarkscheme.images).length || strings(raw.markschemeImages).length)
      : strings(raw.markschemeImages).length + strings(officialMarkscheme.images).length),
    ...(typeof raw.stimulusId === "string" && raw.stimulusId && integer(raw.stimulusImageCount) > 0 ? { stimulusId: raw.stimulusId, stimulusImageCount: integer(raw.stimulusImageCount), ...(typeof raw.stimulusKey === "string" && raw.stimulusKey ? { stimulusKey: raw.stimulusKey } : {}) } : {}),
    ...(explanationIds.get(bank)?.has(raw.id) ? { hasExplanation: true } : {}),
    // A question printed in every route's papers (CBSE Class 10 Maths Standard and Basic); see resolveCourseRoute.
    ...(raw.syllabusRoute === "both" ? { syllabusRoute: "both" } : {}),
  };
  // A question printed in other papers lists them, as src/lib/question-index.ts does for the private index:
  // the runtime's own validated `alsoIn` (IB Psychology, IB History and IB ESS time zones), else the CBSE set aliases.
  const ownAlsoIn = rawAlsoIn(raw.alsoIn);
  const alsoIn = ownAlsoIn.length ? ownAlsoIn : cbseAlsoIn(bank, metadata, questionIdAliases[bank]);
  if (alsoIn.length) metadata.alsoIn = alsoIn;
  return metadata;
}

/** Same rule as rawAlsoIn in src/lib/questions.ts: keep only complete printings (year, session, zone, paper). */
function rawAlsoIn(value) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const item = entry && typeof entry === "object" ? entry : {};
    const set = { year: integer(item.year), session: typeof item.session === "string" ? item.session : "", zone: typeof item.zone === "string" ? item.zone : "", paper: integer(item.paper) };
    return set.year && set.session && set.zone && set.paper ? [set] : [];
  });
}

function sortQuestions(a, b) {
  return b.year - a.year
    || a.paper - b.paper
    || a.number - b.number
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

// Every protected value is at least 12 characters, so any occurrence starts with its first 12.
// One pass over the output with a prefix lookup finds exactly what `serialized.includes(value)`
// per value would, without rescanning the whole bank once per value (that took ~90 s on Vercel).
const PREFIX = 12;
export function assertSafe(serialized, rawQuestions) {
  for (const key of forbiddenKeys) {
    if (serialized.includes(`"${key}"`)) throw new Error(`Public index contains protected key: ${key}`);
  }
  const byPrefix = new Map();
  rawQuestions.forEach((raw, index) => {
    for (const value of protectedValues(raw)) {
      if (typeof value !== "string" || value.trim().length < PREFIX) continue;
      const prefix = value.slice(0, PREFIX);
      if (!byPrefix.has(prefix)) byPrefix.set(prefix, []);
      byPrefix.get(prefix).push({ value, index });
    }
  });
  let first = -1;
  for (let at = 0; at + PREFIX <= serialized.length; at += 1) {
    const candidates = byPrefix.get(serialized.slice(at, at + PREFIX));
    if (!candidates) continue;
    for (const { value, index } of candidates) {
      if ((first === -1 || index < first) && serialized.startsWith(value, at)) first = index;
    }
  }
  // Report the first question in source order, as the per-question scan did.
  if (first !== -1) throw new Error(`Public index contains protected value from ${rawQuestions[first].id}`);
}

function protectedValues(raw) {
  return [
    raw.summary,
    raw.accessibleText,
    raw.solution,
    raw.independentSolution,
    raw.sourceQuestionUrl,
    raw.sourceUrl,
    raw.pdfUrl,
    raw.sourceMarkSchemeUrl,
    raw.markschemeUrl,
    ...strings(raw.questionImages),
    ...strings(raw.markschemeImages),
  ];
}

/** src/data/image-shapes/<bank>.json from scripts/generate-image-sizes.mts; null when the bank has none. */
export async function readQuestionShapes(bank) {
  return readFile(join(root, "src", "data", "image-shapes", `${bank}.json`), "utf8")
    .then((text) => JSON.parse(text), (error) => { if (error.code === "ENOENT") return null; throw error; });
}

const isSize = (value) => Array.isArray(value) && value.length === 2 && value.every((part) => Number.isSafeInteger(part) && part > 0);

/**
 * Each question image's pixel size, so a card's loading placeholder has the image's shape. Same
 * decoding as questionShapes in src/lib/image-sizes.ts; left out unless it covers every image.
 */
/** src/data/question-trims/<bank>.json from scripts/generate-question-trims.mts; null when the bank has none. */
export async function readQuestionTrims(bank) {
  return readFile(join(root, "src", "data", "question-trims", `${bank}.json`), "utf8")
    .then((text) => JSON.parse(text), (error) => { if (error.code === "ENOENT") return null; throw error; });
}

/**
 * The visible height of a multiple-choice question's last image when its blank tail is trimmed on screen. Same rule
 * as questionTrims in src/lib/question-trims.ts: only when the pinned pixel size equals the question's image size.
 */
export function withImageTrims(question, trims) {
  const entry = trims && Object.hasOwn(trims.questions, question.id) ? trims.questions[question.id] : null;
  if (!Array.isArray(entry) || !Array.isArray(question.imageSizes)) return question;
  const [index, width, height, visible] = entry;
  const size = question.imageSizes[index];
  if (!size || size[0] !== width || size[1] !== height || !Number.isSafeInteger(visible) || visible <= 0 || visible >= height) return question;
  return { ...question, imageTrims: question.imageSizes.map((_, i) => (i === index ? visible : null)) };
}

export function withImageSizes(question, shapes) {
  const values = shapes && Object.hasOwn(shapes.questions, question.id) ? shapes.questions[question.id] : null;
  if (!Array.isArray(values) || values.length !== question.questionImageCount) return question;
  const imageSizes = values.map((value) => {
    const size = typeof value === "number" ? [shapes.width, value] : value;
    return isSize(size) ? [size[0], size[1]] : null;
  });
  return imageSizes.some(Boolean) ? { ...question, imageSizes } : question;
}

export async function generateBankIndexes() {
  const source0580 = await readFile(join(root, "src", "data", "raw", "igcse.json"));
  if (createHash("sha256").update(source0580).digest("hex") !== IGCSE_0580_SECTION_OVERLAY.sourceRawSha256 || JSON.parse(source0580).questions.length !== IGCSE_0580_SECTION_OVERLAY.expectedInventoryCount) throw new Error("0580 source bank drift before index generation");
  await mkdir(outputDirectory, { recursive: true });
  const existingFiles = await readdir(outputDirectory);
  await Promise.all(existingFiles
    .filter((file) => banks.some((bank) => file.startsWith(`${bank}.v${version}-`) && file.endsWith(".json")))
    .map((file) => unlink(join(outputDirectory, file))));

  const manifest = {};
  for (const { bank, directory } of publishedBankSources()) {
    const rawBank = JSON.parse(await readFile(join(root, "src", "data", directory, `${bank}.json`), "utf8"));
    const rawQuestions = rawBank.questions;
    const shapes = await readQuestionShapes(bank);
    const trims = await readQuestionTrims(bank);
    const questions = rawQuestions.map((raw) => metadataFromRaw(raw, {
      bank,
      normalizedProduction: directory === "production",
      localEconomics: bank === "ib-economics-hl" || bank === "ib-economics-sl",
    })).sort(sortQuestions).map((question) => withImageTrims(withImageSizes(question, shapes), trims));
    const payload = { version, bank, questions };
    const serialized = `${JSON.stringify(payload)}\n`;
    assertSafe(serialized, rawQuestions);
    const digest = createHash("sha256").update(serialized).digest("hex").slice(0, 12);
    const filename = `${bank}.v${version}-${digest}.json`;
    const outputPath = join(outputDirectory, filename);
    await writeFile(outputPath, serialized, "utf8");
    manifest[bank] = filename;
    const rawBytes = Buffer.byteLength(serialized);
    const gzipBytes = gzipSync(serialized, { level: 9 }).byteLength;
    console.log(`${bank}: ${rawBytes} bytes raw, ${gzipBytes} bytes gzip, sha256=${digest}`);
  }

  const manifestSource = `// Generated by scripts/generate-bank-index.mjs; do not edit.\nexport const PUBLIC_BANK_INDEX_FILES = ${JSON.stringify(manifest, null, 2)} as const;\n`;
  await writeFile(join(root, "src", "lib", "bank-index-manifest.ts"), manifestSource, "utf8");
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  await generateBankIndexes();
}
