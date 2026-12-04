#!/usr/bin/env node
/**
 * Co-ordinated Sciences 0654: append the 2026 lane (February/March + May/June) to the finalized 4,721-row
 * release as a pending candidate. Pure insertion: the 4,721 rows stay a byte-identical prefix, in order;
 * the 2026 rows follow (same comparator as the release), as authorized_production_candidate /
 * candidate_not_approved; storage and finalized seals are null until the crops are uploaded, read back and
 * `generate-igcse-release.mjs --finalize` runs. Until then the release gate keeps the whole 0654 bank closed.
 *
 * Inputs (pinned): main's finalized runtime + private index at BASELINE.gitCommit, the source repo's 2026
 * assembly / receipt / segmentation manifest (PASTPAPERPREP_IGCSE_COORDINATED_SOURCE_ROOT, a checkout of
 * feat/2026-acquisition), and the corrected app taxonomy. Rows are built by the bank generator's own
 * rowToQuestion(), exactly as the 2020-2025 rows were.
 *
 * Usage: node scripts/generate-coordinated-sciences-0654-2026-candidate.mjs [--check]
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  BANK, CANDIDATE_PUBLICATION_STATUS, buildTaxonomyIndex, createPrivateIndex, rowToQuestion, seal, sourceRootPath,
} from './generate-coordinated-sciences-0654-runtime.mjs';

const repo = path.resolve(import.meta.dirname, '..');
export const sha256 = (value) => createHash('sha256').update(value).digest('hex');
export const RUNTIME_PATH = `src/data/production/${BANK}.json`;
export const PRIVATE_INDEX_PATH = `src/data/private-index/${BANK}.json`;
export const TAXONOMY_PATH = 'src/data/igcse-coordinated-sciences-0654-taxonomy.json';

/** main's finalized release (taxonomy repair + printed-marks repair), before the 2026 lane. */
export const BASELINE = {
  gitCommit: '29a9797c64d685e8793e40e231ccf9bc21e71a97',
  runtimeFileSha256: 'b0973510a204aed9925ec692d9c59ea85513a2760324a6dd3cc67d3adab5cbcc',
  privateIndexFileSha256: '1b3d5ee2b4d2aac1e73b9c190dc6e0e7d8250854cbecec63da81b07ac0c20122',
  taxonomySha256: '24fdb70e4907faf3e069f9a88e42288b368ae451ee5d4d3bf8809a8b76b15378',
  runtimeSha256: '0d7d23ff20568179159a3c5b5a5bb13590c789ffe7df342b8eb23844e09704be',
  finalizedContentSha256: 'd2e3517d35cc4b0aa10ee6039f53642440728b2088c00b7020cf4d212d27d4f0',
  questionCount: 4721,
  paperCount: 238,
};

/** The source lane (repo igcse-coordinated-sciences-0654-topic-practice, branch feat/2026-acquisition). */
export const LANE_2026 = {
  assembly: 'data/classification/extension-2026/assembly/assembly-2026.json',
  receipt: 'data/classification/extension-2026/assembly/receipt-2026.json',
  manifest: 'data/segmentation/full-extension-2026/full-manifest.json',
  assemblySha256: '18efed202f5aa572c07291c07f592023c3fc83126b3fc4c99120478816f34bd2',
  receiptSha256: '9bf92f49fa7cd4496a3f1cd0e86c6bb80ca0da89f8acb9fe815abb226aa38bb4',
  manifestSha256: '623f5b1fd2f19e8235e568b347a1b71a52e46fe4d7dc3f5fba7d200cc4ca7f2c',
};

/** Header fields the addition changes; their baseline values are recorded so the baseline rebuilds exactly. */
const TOP_FIELDS = ['releaseStatus', 'years', 'paperCount', 'questionCount', 'publicationStatus', 'assetVerification'];
const SEAL_FIELDS = ['sourceCandidateSha256', 'publicationStatus', 'assetVerification', 'assetManifestSha256', 'storageReceiptSha256',
  'contentSha256', 'originalCandidateRuntimeSha256', 'runtimeSha256', 'finalizedContentSha256'];

const comparator = (a, b) => b.year - a.year || a.paper - b.paper || a.number - b.number || a.id.localeCompare(b.id);
const gitText = (ref, file) => execFileSync('git', ['show', `${ref}:${file}`], { cwd: repo, maxBuffer: 300_000_000 }).toString('utf8');
export const serializeRuntime = (runtime) => `${JSON.stringify(runtime)}\n`;
export const idsSha256 = (rows) => sha256(rows.map((q) => q.id).sort().join('\n'));

export function loadBaseline() {
  const text = gitText(BASELINE.gitCommit, RUNTIME_PATH);
  if (sha256(text) !== BASELINE.runtimeFileSha256) throw new Error('0654 baseline runtime file hash mismatch');
  const runtime = JSON.parse(text);
  if (runtime.questions.length !== BASELINE.questionCount || runtime.runtimeArtifact.runtimeSha256 !== BASELINE.runtimeSha256
    || runtime.runtimeArtifact.finalizedContentSha256 !== BASELINE.finalizedContentSha256 || serializeRuntime(runtime) !== text) {
    throw new Error('0654 baseline runtime seals mismatch');
  }
  const indexText = gitText(BASELINE.gitCommit, PRIVATE_INDEX_PATH);
  if (sha256(indexText) !== BASELINE.privateIndexFileSha256) throw new Error('0654 baseline private index hash mismatch');
  return { runtime, text, indexText };
}

/** Rebuilds main's finalized 4,721-row runtime from a runtime carrying the 2026 lane (pending or finalized). */
export function baselineOf(runtime) {
  const addition = runtime.runtimeArtifact?.extension2026;
  if (!addition?.baselineHeader) throw new Error('0654 runtime has no 2026 addition record');
  const copy = JSON.parse(JSON.stringify(runtime));
  copy.questions = copy.questions.slice(0, addition.baselineQuestionCount);
  for (const key of TOP_FIELDS) copy[key] = addition.baselineHeader[key];
  for (const key of SEAL_FIELDS) copy.runtimeArtifact[key] = addition.baselineHeader.runtimeArtifact[key];
  delete copy.runtimeArtifact.extension2026;
  if (!addition.baselineHeader.runtimeArtifact.hasStorageState) delete copy.runtimeArtifact.storageState;
  return copy;
}

export async function readLane(sourceRoot = sourceRootPath()) {
  const read = async (file, pin) => {
    const bytes = await readFile(path.join(sourceRoot, file));
    if (pin && sha256(bytes) !== pin) throw new Error(`0654 2026 lane input hash mismatch: ${file} ${sha256(bytes)}`);
    return { bytes, sha: sha256(bytes), json: JSON.parse(bytes.toString('utf8')) };
  };
  const assembly = await read(LANE_2026.assembly, LANE_2026.assemblySha256);
  const receipt = await read(LANE_2026.receipt, LANE_2026.receiptSha256);
  const manifest = await read(LANE_2026.manifest, LANE_2026.manifestSha256);
  if (receipt.json.result !== 'PASS' || receipt.json.outputs.assembly !== assembly.sha) throw new Error('0654 2026 assembly receipt does not seal the assembly');
  return { assembly, receipt, manifest };
}

export async function buildCandidate({ sourceRoot = sourceRootPath() } = {}) {
  const { runtime: base, indexText } = loadBaseline();
  const lane = await readLane(sourceRoot);
  const taxonomyBytes = await readFile(path.join(repo, TAXONOMY_PATH));
  if (sha256(taxonomyBytes) !== BASELINE.taxonomySha256) throw new Error('0654 taxonomy hash mismatch');
  const taxonomy = JSON.parse(taxonomyBytes.toString('utf8'));
  const index = buildTaxonomyIndex(taxonomy);

  const baseIds = new Set(base.questions.map((q) => q.id));
  const added = lane.assembly.json.rows.map((row) => {
    if (row.year !== 2026 || row.era !== 'new_2025' || row.classification_status !== 'candidate') throw new Error(`0654 2026 lane row out of scope: ${row.question_id}`);
    const question = rowToQuestion(row, taxonomy, index);
    if (baseIds.has(question.id)) throw new Error(`0654 2026 row collides with the baseline: ${question.id}`);
    return {
      ...question,
      classificationProvenance: { ...question.classificationProvenance, selectedSource: 'extension-2026' },
      publicationStatus: CANDIDATE_PUBLICATION_STATUS,
      classificationReviewStatus: 'candidate_not_approved',
    };
  }).sort(comparator);
  const papers = new Set(added.map((q) => q.id.replace(/-q\d+$/, '')));
  const questionRefs = new Set(added.flatMap((q) => q.questionImages));
  const markschemeRefs = new Set(added.flatMap((q) => q.markschemeImages));
  const baseRefs = new Set(base.questions.flatMap((q) => [...q.questionImages, ...q.markschemeImages]));
  if ([...questionRefs, ...markschemeRefs].some((ref) => baseRefs.has(ref))) throw new Error('0654 2026 asset references overlap the baseline');

  const next = JSON.parse(JSON.stringify(base));
  const baselineHeader = Object.fromEntries(TOP_FIELDS.map((key) => [key, base[key]]));
  baselineHeader.runtimeArtifact = Object.fromEntries(SEAL_FIELDS.map((key) => [key, base.runtimeArtifact[key]]));
  baselineHeader.runtimeArtifact.hasStorageState = Object.hasOwn(base.runtimeArtifact, 'storageState');
  next.questions = [...base.questions, ...added];
  next.releaseStatus = CANDIDATE_PUBLICATION_STATUS;
  next.years = `${Math.min(...next.questions.map((q) => q.year))}-${Math.max(...next.questions.map((q) => q.year))}`;
  next.paperCount = base.paperCount + papers.size;
  next.questionCount = next.questions.length;
  next.publicationStatus = CANDIDATE_PUBLICATION_STATUS;
  next.assetVerification = 'pending_upload';
  const ra = next.runtimeArtifact;
  ra.publicationStatus = CANDIDATE_PUBLICATION_STATUS;
  ra.assetVerification = 'pending_upload';
  ra.assetManifestSha256 = null;
  ra.storageReceiptSha256 = null;
  ra.finalizedContentSha256 = null;
  ra.contentSha256 = sha256(JSON.stringify(next.questions));
  ra.extension2026 = {
    scope: '0654 February/March 2026 (12, 22, 32, 42, 52, 62) and May/June 2026 (11-13, 21-23, 31-33, 41-43, 51-53, 61-63)',
    baselineGitCommit: BASELINE.gitCommit,
    baselineRuntimeSha256: base.runtimeArtifact.runtimeSha256,
    baselineOriginalCandidateRuntimeSha256: base.runtimeArtifact.originalCandidateRuntimeSha256,
    baselineFinalizedContentSha256: base.runtimeArtifact.finalizedContentSha256,
    baselineAssetManifestSha256: base.runtimeArtifact.assetManifestSha256,
    baselineStorageReceiptSha256: base.runtimeArtifact.storageReceiptSha256,
    baselineQuestionCount: base.questions.length,
    baselinePaperCount: base.paperCount,
    baselineHeader,
    questionCount: added.length,
    paperCount: papers.size,
    questionAssetCount: questionRefs.size,
    markschemeAssetCount: markschemeRefs.size,
    assetCount: questionRefs.size + markschemeRefs.size,
    idsSha256: idsSha256(added),
    heldQuestionIds: lane.assembly.json.held.map((h) => h.question_id).sort(),
    sourceAssemblySha256: lane.assembly.sha,
    sourceReceiptSha256: lane.receipt.sha,
    sourceManifestSha256: lane.manifest.sha,
  };
  const seals = seal(next);
  const text = serializeRuntime(next);

  // Private index: the baseline entries unchanged and in order, then the 2026 entries.
  const baseIndex = JSON.parse(indexText);
  const fullIndex = createPrivateIndex(next);
  fullIndex.questions.slice(0, base.questions.length).forEach((entry, i) => {
    if (JSON.stringify(entry) !== JSON.stringify(baseIndex.questions[i])) throw new Error(`0654 private index entry ${i} would change`);
  });
  const indexNextText = `${JSON.stringify({ ...baseIndex, questions: fullIndex.questions })}\n`;
  if (!indexNextText.startsWith(indexText.slice(0, -3))) throw new Error('0654 private index is not a pure append');

  if (serializeRuntime(baselineOf(next)) !== serializeRuntime(base)) throw new Error('0654 baseline does not rebuild from the candidate');
  return { runtime: next, text, indexText: indexNextText, added, seals, lane };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const built = await buildCandidate();
  const check = process.argv.includes('--check');
  if (check) {
    const [runtimeText, indexText] = await Promise.all([readFile(path.join(repo, RUNTIME_PATH), 'utf8'), readFile(path.join(repo, PRIVATE_INDEX_PATH), 'utf8')]);
    if (runtimeText !== built.text || indexText !== built.indexText) throw new Error('committed 0654 candidate differs from the rebuild');
  } else {
    await writeFile(path.join(repo, RUNTIME_PATH), built.text);
    await writeFile(path.join(repo, PRIVATE_INDEX_PATH), built.indexText);
  }
  console.log(JSON.stringify({ status: 'PASS', mode: check ? 'check' : 'write', rows: built.runtime.questions.length, added: built.added.length,
    papers: built.runtime.paperCount, seals: built.seals, extension2026: { ...built.runtime.runtimeArtifact.extension2026, baselineHeader: undefined } }, null, 2));
}
