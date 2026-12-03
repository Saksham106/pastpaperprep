#!/usr/bin/env node
// Proves the 0654 2026 addition is a pure insertion against main's finalized 4,721-row release: every baseline
// row is byte-identical and in order (serialized text is a byte prefix of the new question array), every
// baseline private-index entry is unchanged, the only header changes are the listed release-state fields, and
// exactly the pinned 463 rows follow as pending candidates. Reads git and local files only.
// Usage: node scripts/verify-0654-2026-addition.mjs [--json]
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { BASELINE, PRIVATE_INDEX_PATH, RUNTIME_PATH, loadBaseline } from './generate-coordinated-sciences-0654-2026-candidate.mjs';

const sha = (b) => createHash('sha256').update(b).digest('hex');
const fail = (message) => { throw new Error(`0654 2026 addition proof: ${message}`); };
const IDS_SHA256 = '4f3110c24cc9f78c7f1b5160b7daaba1d26fdaef5db22059cc820cf92d89fa08';
const ADDED = 463;
const ASSETS = 1269;

const { runtime: base, text: baseText, indexText: baseIndexText } = loadBaseline();
const nextText = readFileSync(RUNTIME_PATH, 'utf8');
const next = JSON.parse(nextText);

// 1. Rows: same serialized bytes, same order, then exactly the pinned rows.
const baseRows = base.questions.map((q) => JSON.stringify(q));
baseRows.forEach((row, i) => { if (JSON.stringify(next.questions[i]) !== row) fail(`baseline row ${i} (${base.questions[i].id}) changed or moved`); });
const open = baseText.indexOf('"questions":[') + '"questions":['.length;
const baseArray = baseText.slice(open, baseText.indexOf(']}],"publicationStatus"', open) + 2);
if (!nextText.includes(`"questions":[${baseArray},{`)) fail('baseline question array is not a byte prefix of the new question array');
const added = next.questions.slice(base.questions.length);
if (added.length !== ADDED || sha(added.map((q) => q.id).sort().join('\n')) !== IDS_SHA256) fail('appended rows are not the pinned 2026 set');
const pending = next.runtimeArtifact.assetVerification === 'pending_upload';
if (added.some((q) => q.year !== 2026 || q.courseEra !== 'new_2025' || q.classificationProvenance?.selectedSource !== 'extension-2026'
  || (pending ? q.publicationStatus !== 'authorized_production_candidate' || q.classificationReviewStatus !== 'candidate_not_approved'
    : q.publicationStatus !== 'production' || q.classificationReviewStatus !== 'classified'))) fail('appended rows are not 2026 rows in the release state');
const baseRefs = new Set(base.questions.flatMap((q) => [...q.questionImages, ...q.markschemeImages]));
const addedRefs = new Set(added.flatMap((q) => [...q.questionImages, ...q.markschemeImages]));
if ([...addedRefs].some((ref) => baseRefs.has(ref)) || addedRefs.size !== ASSETS) fail(`new asset references overlap the baseline or are not exactly ${ASSETS}`);

// 2. Header: everything except the listed release-state fields is unchanged, in the same key order.
const ALLOWED_TOP = new Set(['releaseStatus', 'years', 'paperCount', 'questionCount', 'publicationStatus', 'assetVerification', 'questions', 'runtimeArtifact']);
const ALLOWED_RA = new Set(['publicationStatus', 'assetVerification', 'storageState', 'storageReceiptSha256', 'assetManifestSha256', 'finalizedContentSha256',
  'contentSha256', 'sourceCandidateSha256', 'originalCandidateRuntimeSha256', 'runtimeSha256', 'extension2026']);
const changed = (a, b, allowed, scope) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((key) => {
  if (JSON.stringify(a[key]) === JSON.stringify(b[key])) return false;
  if (!allowed.has(key)) fail(`${scope}.${key} changed outside the allowed release-state fields`);
  return true;
});
const topChanged = changed(base, next, ALLOWED_TOP, 'header').filter((k) => k !== 'questions' && k !== 'runtimeArtifact');
const raChanged = changed(base.runtimeArtifact, next.runtimeArtifact, ALLOWED_RA, 'runtimeArtifact');
if (JSON.stringify(Object.keys(base)) !== JSON.stringify(Object.keys(next))) fail('header key order changed');
const kept = Object.keys(next.runtimeArtifact).filter((k) => k !== 'extension2026' && k !== 'storageState');
if (JSON.stringify(Object.keys(base.runtimeArtifact)) !== JSON.stringify(kept)) fail('runtimeArtifact key order changed');
const addition = next.runtimeArtifact.extension2026;
for (const [key, value] of Object.entries({ baselineRuntimeSha256: base.runtimeArtifact.runtimeSha256, baselineFinalizedContentSha256: base.runtimeArtifact.finalizedContentSha256,
  baselineAssetManifestSha256: base.runtimeArtifact.assetManifestSha256, baselineStorageReceiptSha256: base.runtimeArtifact.storageReceiptSha256,
  baselineOriginalCandidateRuntimeSha256: base.runtimeArtifact.originalCandidateRuntimeSha256, baselineGitCommit: BASELINE.gitCommit })) {
  if (addition?.[key] !== value) fail(`extension2026.${key} does not record the baseline value`);
}

// 3. Private index: every baseline entry unchanged and in order, then exactly the new entries.
const indexNextText = readFileSync(PRIVATE_INDEX_PATH, 'utf8');
if (!indexNextText.startsWith(`${baseIndexText.slice(0, -3)},`)) fail('private index is not a pure append');
const indexBase = JSON.parse(baseIndexText).questions;
const indexNext = JSON.parse(indexNextText).questions;
indexBase.forEach((entry, i) => { if (JSON.stringify(indexNext[i]) !== JSON.stringify(entry)) fail(`private index entry ${i} changed`); });
if (indexNext.length !== indexBase.length + ADDED || indexNext.slice(indexBase.length).some((e, i) => e.id !== added[i].id)) fail('private index additions');

const result = {
  baselineRows: baseRows.length, unchangedInOrder: baseRows.length, addedRows: added.length, totalRows: next.questions.length,
  baselineContentSha256: sha(JSON.stringify(base.questions)), prefixContentSha256: sha(JSON.stringify(next.questions.slice(0, baseRows.length))),
  addedAssetReferences: addedRefs.size, headerFieldsChanged: topChanged, runtimeArtifactFieldsChanged: raChanged,
  privateIndex: { baselineEntries: indexBase.length, unchanged: indexBase.length, added: indexNext.length - indexBase.length },
};
if (result.prefixContentSha256 !== BASELINE.finalizedContentSha256) fail('prefix content seal mismatch');
console.log(process.argv.includes('--json') ? JSON.stringify(result, null, 2) : `PASS ${JSON.stringify(result)}`);
