#!/usr/bin/env node
// Writes the 0654 2026 addition receipt, the dry-run R2 upload plan and the free whole-paper archive plan.
// Reads only local files: no storage client is created, no credentials are read, nothing is uploaded, and the
// committed storage manifest/receipt are not touched.
// Usage: PASTPAPERPREP_IGCSE_COORDINATED_SOURCE_ROOT=<checkout of feat/2026-acquisition> \
//          node scripts/build-0654-2026-addition-receipt.mjs [--check]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { BANK, sourceRootPath } from './generate-coordinated-sciences-0654-runtime.mjs';
import { BASELINE, RUNTIME_PATH, baselineOf, idsSha256, loadBaseline, readLane, serializeRuntime } from './generate-coordinated-sciences-0654-2026-candidate.mjs';
import { RELEASE_BANKS, createRuntimeReferenceManifest, manifestSha256, runtimeSha256 } from './igcse-release.mjs';

const repo = path.resolve(import.meta.dirname, '..');
const hash = (algorithm, bytes) => createHash(algorithm).update(bytes).digest('hex');
export const ADDITION_PATH = 'docs/igcse-coordinated-sciences-0654-2026-addition.json';
export const PLAN_PATH = 'docs/igcse-coordinated-sciences-0654-2026-r2-upload-plan.json';
export const ARCHIVE_PLAN_PATH = 'docs/igcse-coordinated-sciences-0654-2026-archive-plan.json';
const STORAGE_MANIFEST = 'data/storage/igcse-coordinated-sciences-0654.manifest.json';
const STORAGE_RECEIPT = 'data/storage/igcse-coordinated-sciences-0654.receipt.json';
const MAIN_SOURCE_CHECKOUT = '/Users/sakshamgoel/Documents/ProjectsInternships/igcse-coordinated-sciences-0654-topic-practice';
const SESSION = { march: { label: 'February/March', code: 'm' }, summer: { label: 'May/June', code: 's' } };
const ROUTE = { 1: 'Core', 2: 'Extended', 3: 'Core', 4: 'Extended', 5: 'Shared', 6: 'Shared' };
/** Syllabus 2025-2027 component table (as on the 2025 archive entries). */
const DURATION = { 1: 45, 2: 45, 3: 120, 4: 120, 5: 120, 6: 90 };
const MAX_MARKS = { 1: 40, 2: 40, 3: 120, 4: 120, 5: 60, 6: 60 };

export async function buildAddition({ sourceRoot = sourceRootPath() } = {}) {
  const { runtime: base, text: baseText } = loadBaseline();
  const runtimeText = await readFile(path.join(repo, RUNTIME_PATH), 'utf8');
  const runtime = JSON.parse(runtimeText);
  const config = RELEASE_BANKS[BANK];
  if (runtime.runtimeArtifact.originalCandidateRuntimeSha256 !== config.originalCandidateRuntimeSha256) throw new Error('0654 candidate seal is not the release pin');
  if (runtime.runtimeArtifact.runtimeSha256 !== runtimeSha256(runtime)) throw new Error('0654 runtime self-seal mismatch');
  if (serializeRuntime(baselineOf(runtime)) !== baseText) throw new Error('0654 baseline does not rebuild byte-exactly');
  const pending = runtime.runtimeArtifact.assetVerification === 'pending_upload';
  const addition = runtime.runtimeArtifact.extension2026;
  const added = runtime.questions.slice(BASELINE.questionCount);
  const lane = await readLane(sourceRoot);
  const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: sourceRoot }).toString().trim();

  // Storage: the verified 2020-2025 pair stays; every new reference is a new key.
  const [manifestText, receiptText] = await Promise.all([readFile(path.join(repo, STORAGE_MANIFEST), 'utf8'), readFile(path.join(repo, STORAGE_RECEIPT), 'utf8')]);
  const committedManifest = JSON.parse(manifestText);
  const committedReceipt = JSON.parse(receiptText);
  if (manifestSha256(committedManifest) !== addition.baselineAssetManifestSha256 || hash('sha256', receiptText) !== addition.baselineStorageReceiptSha256
    || committedReceipt.storageState !== 'verified_readback' || committedReceipt.failed.length !== 0 || committedManifest.assets.length !== 15620) {
    throw new Error('committed 0654 manifest/receipt pair is not the verified 2020-2025 release');
  }
  const verified = new Map(committedManifest.assets.map((asset) => [asset.objectKey, asset]));
  const laneRefs = new Map();
  for (const paper of Object.values(lane.manifest.json.papers)) {
    for (const q of paper.questions) {
      for (const [kind, list] of [['questions', q.images], ['markschemes', q.mark_scheme_images]]) {
        for (const ref of list) laneRefs.set(`${kind}/${paper.id}/${ref.path.split('/').pop()}`, { ...ref, kind });
      }
    }
  }
  const newRefs = [...new Set(added.flatMap((q) => [...q.questionImages, ...q.markschemeImages]))].sort();
  const objects = [];
  for (const ref of newRefs) {
    const key = `${config.prefix}/${ref}`;
    if (verified.has(key)) throw new Error(`new 0654 key already verified: ${key}`);
    const source = laneRefs.get(ref);
    if (!source) throw new Error(`reference not in the 2026 lane manifest: ${ref}`);
    const relative = `data/segmentation/full-extension-2026/${source.path}`;
    const bytes = await readFile(path.join(sourceRoot, relative));
    if (hash('sha256', bytes) !== source.sha256) throw new Error(`crop bytes differ from the lane manifest: ${ref}`);
    if (bytes.subarray(8, 12).toString('latin1') !== 'WEBP') throw new Error(`not a WebP: ${ref}`);
    objects.push({ key, sourceRelativePath: relative, sha256: source.sha256, md5: hash('md5', bytes), bytes: bytes.length, contentType: 'image/webp' });
  }
  const runtimeRefs = new Set(runtime.questions.flatMap((q) => [...q.questionImages, ...q.markschemeImages]));
  const covered = new Set([...verified.keys()].map((key) => key.slice(config.prefix.length + 1)).concat(newRefs));
  if (covered.size !== runtimeRefs.size || [...runtimeRefs].some((ref) => !covered.has(ref))) throw new Error('runtime references are not exactly verified + new');
  // The release manifest generate-igcse-release.mjs will write when run from the main source checkout (once this lane lands there).
  const files = new Map(committedManifest.assets.map((a) => [a.objectKey.slice(config.prefix.length + 1), { sourcePath: a.sourcePath, sha256: a.sha256, size: a.size }]));
  for (const o of objects) files.set(o.key.slice(config.prefix.length + 1), { sourcePath: path.join(MAIN_SOURCE_CHECKOUT, o.sourceRelativePath), sha256: o.sha256, size: o.bytes });
  const predicted = createRuntimeReferenceManifest(BANK, runtime, files);

  const papers = Object.values(lane.manifest.json.papers).map((paper) => {
    const rows = added.filter((q) => q.id.startsWith(`${paper.id}-q`));
    const printed = paper.questions.reduce((sum, q) => sum + q.marks, 0);
    return {
      paperId: paper.id, component: paper.component, tier: paper.tier, paperType: paper.paper_type, printedQuestions: paper.questions.length,
      rows: rows.length, marks: rows.reduce((sum, q) => sum + q.marks, 0), printedMaxMarks: printed,
      held: addition.heldQuestionIds.filter((id) => id.startsWith(`${paper.id}-q`)),
      questionPdf: { sha256: paper.question_paper.sha256, sourceUrl: paper.question_paper.source_url },
      markschemePdf: { sha256: paper.mark_scheme.sha256, sourceUrl: paper.mark_scheme.source_url },
    };
  });
  const count = (list) => Object.fromEntries([...list.reduce((m, v) => m.set(v, (m.get(v) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1]));
  const doc = {
    schemaVersion: 1,
    addition: '0654-2026',
    status: pending ? `candidate; ${addition.assetCount.toLocaleString('en-US')} objects not uploaded; bank closed by the release gate until upload + --finalize` : 'finalized',
    method: 'pure insertion: main\'s finalized 4,721-row runtime (taxonomy + printed-marks repairs) is kept byte-identical as a prefix; the 2026 rows follow, built by the bank generator\'s rowToQuestion() from the source assembly',
    baseline: {
      mainGitCommit: BASELINE.gitCommit, runtimeFileSha256: BASELINE.runtimeFileSha256, runtimeSha256: base.runtimeArtifact.runtimeSha256,
      originalCandidateRuntimeSha256: base.runtimeArtifact.originalCandidateRuntimeSha256, finalizedContentSha256: base.runtimeArtifact.finalizedContentSha256,
      assetManifestSha256: addition.baselineAssetManifestSha256, storageReceiptSha256: addition.baselineStorageReceiptSha256,
      questionCount: base.questions.length, paperCount: base.paperCount, assetCount: committedManifest.assets.length,
    },
    merged: {
      questionCount: runtime.questions.length, paperCount: runtime.paperCount, years: runtime.years, fileSha256: hash('sha256', runtimeText),
      runtimeSha256: runtime.runtimeArtifact.runtimeSha256, originalCandidateRuntimeSha256: runtime.runtimeArtifact.originalCandidateRuntimeSha256,
      contentSha256: runtime.runtimeArtifact.contentSha256, predictedReleaseManifestSha256: manifestSha256(predicted), predictedReleaseManifestAssets: predicted.assets.length,
    },
    lane2026: {
      sourceRepository: 'igcse-coordinated-sciences-0654-topic-practice', sourceBranch: 'feat/2026-acquisition', sourceCommitAtBuild: sourceCommit,
      sourceAssemblySha256: addition.sourceAssemblySha256, sourceReceiptSha256: addition.sourceReceiptSha256, sourceManifestSha256: addition.sourceManifestSha256,
      segmentationLane: 'data/segmentation/full-extension-2026', courseEra: 'new_2025', syllabus: '0654 2025-2027',
      printedQuestions: 464, questionCount: added.length, held: addition.heldQuestionIds, paperCount: addition.paperCount,
      mcqCount: added.filter((q) => q.paper <= 2).length, structuredCount: added.filter((q) => q.paper === 3 || q.paper === 4).length,
      practicalCount: added.filter((q) => q.paper >= 5).length,
      mcqWithOfficialKey: added.filter((q) => q.paper <= 2 && /^[A-D]$/.test(q.answer ?? '') && q.answerProvenance?.status === 'official').length,
      practicalSkillsPrimaryRows: added.filter((q) => q.primaryTopicId === 'practical-skills').length,
      secondaryRows: added.filter((q) => q.secondaryTopics.length || q.secondarySubtopics.length).length,
      questionAssetCount: addition.questionAssetCount, markschemeAssetCount: addition.markschemeAssetCount, assetCount: addition.assetCount,
      idsSha256: idsSha256(added), freeYears: 'none (2026 is premium; the free/preview cohort is unchanged)',
      classification: lane.receipt.json.drex_crosscheck && {
        reviewer: 'one source-grounded pass per queue (sub-agents), ids resolved and tier-checked in code',
        drex: { model: lane.receipt.json.drex_crosscheck.model, unique: lane.receipt.json.drex_crosscheck.rows, agree: lane.receipt.json.drex_crosscheck.agree, disagree: lane.receipt.json.drex_crosscheck.disagree },
        adjudicated: lane.receipt.json.adjudication_outcomes,
      },
      papers,
      primaryTopics: count(added.map((q) => q.primaryTopic)),
    },
    rows: added.map((q) => ({ id: q.id, marks: q.marks, primaryTopic: q.primaryTopic, subtopics: q.subtopics, secondaryTopics: q.secondaryTopics, skills: q.skills, answer: q.answer })),
  };
  const plan = {
    schemaVersion: 1,
    addition: '0654-2026',
    mode: 'dry-run-upload-plan',
    status: 'NOT UPLOADED. Owner approval is required before any upload.',
    provider: 'cloudflare-r2',
    bucket: 'pastpaperprep-assets',
    storageClass: 'premium private release objects (2026 is not a 0654 free year). No Supabase objects. No free-bucket objects.',
    method: 'runtime references of the 2026 rows minus the 15,620 objects already verified by data/storage/igcse-coordinated-sciences-0654.receipt.json; bytes read from the source lane and checked against its manifest. No client was created and no credentials were read.',
    objectPrefix: `${config.prefix}/`,
    source: { repository: 'igcse-coordinated-sciences-0654-topic-practice', branch: 'feat/2026-acquisition', commit: sourceCommit, sourceRootEnv: config.sourceRootEnv, lane: 'data/segmentation/full-extension-2026' },
    runtimeOriginalCandidateSha256: runtime.runtimeArtifact.originalCandidateRuntimeSha256,
    fullReleaseManifest: { assetCount: predicted.assets.length, alreadyVerified: committedManifest.assets.length, new: objects.length, manifestSha256IfBuiltFromMainSourceCheckout: manifestSha256(predicted) },
    objectCount: objects.length,
    questionObjects: objects.filter((o) => o.key.includes('/questions/')).length,
    markschemeObjects: objects.filter((o) => o.key.includes('/markschemes/')).length,
    totalBytes: objects.reduce((sum, o) => sum + o.bytes, 0),
    operatorNotes: [
      'Owner approval is required before any upload.',
      'Point PASTPAPERPREP_IGCSE_COORDINATED_SOURCE_ROOT at a checkout holding all three lanes: data/segmentation/repair-ms-closure-v1/build-a/{base,extension-2020} and data/segmentation/full-extension-2026 (main source checkout after feat/2026-acquisition lands, or a full checkout of that branch).',
      `Upload: node scripts/igcse-release.mjs --upload igcse-coordinated-sciences-0654 (R2 keys from the ignored env file). It rewrites data/storage/igcse-coordinated-sciences-0654.manifest.json (${predicted.assets.length.toLocaleString('en-US')} objects), skips the ${committedManifest.assets.length.toLocaleString('en-US')} verified keys, uploads these ${objects.length.toLocaleString('en-US')} create-only, GET-verifies all and rewrites the receipt. Or the R2 upload Worker (scripts/r2-upload-worker), create-only and sha-checked, then the readback.`,
      'Then node scripts/generate-igcse-release.mjs --finalize igcse-coordinated-sciences-0654, copy the printed finalizedContentSha256/assetManifestSha256/storageReceiptSha256 into EXTENSION_0654_2026 in src/lib/igcse-runtime.ts, rerun the gates, and commit manifest, receipt and finalized runtime together. Merge only after that: until finalized, the release gate keeps the whole 0654 bank closed.',
    ],
    objects,
  };
  // Free whole-paper archive (plan only): 0654 is in the library (237 papers, 2020-2025).
  const acquisition = JSON.parse(await readFile(path.join(sourceRoot, 'research/extension-2026/acquisition-report-2026.json'), 'utf8'));
  const cleanGate = JSON.parse(await readFile(path.join(sourceRoot, 'research/extension-2026/clean-gate-2026.json'), 'utf8'));
  const watermark = JSON.parse(await readFile(path.join(sourceRoot, 'research/extension-2026/watermark-scan-2026.json'), 'utf8'));
  if (cleanGate.summary.fail !== 0 || cleanGate.summary.warn !== 0 || watermark.flagged !== 0) throw new Error('source PDFs are not clean');
  const archivePapers = [];
  const documents = [];
  for (const p of papers) {
    const [, , sessionKey] = p.paperId.split('-');
    const session = SESSION[sessionKey];
    const n = Number(p.component[0]);
    const result = acquisition.results[p.paperId];
    for (const [kind, doc, tag] of [['question', result.question_paper, 'qp'], ['markscheme', result.mark_scheme, 'ms']]) {
      if (doc.sha256 !== (kind === 'question' ? p.questionPdf.sha256 : p.markschemePdf.sha256)) throw new Error(`acquisition/manifest hash mismatch ${p.paperId}`);
      documents.push({ bank: BANK, paperId: p.paperId, kind, source: `../igcse-coordinated-sciences-0654-topic-practice/${doc.path}`, sha256: doc.sha256, bytes: doc.bytes, pages: doc.pages,
        sourceUrl: doc.source_url, freeKey: `papers/v1/${doc.sha256}.pdf`, downloadName: `0654_${session.code}26_${tag}_${p.component}.pdf`, cleanGate: 'PASS' });
    }
    const reportAvailable = p.held.length === 0 && p.rows === p.printedQuestions && p.marks === MAX_MARKS[n];
    archivePapers.push({
      id: p.paperId, title: `Co-ordinated Sciences 0654 · ${session.label} 2026 · Paper ${p.component}`, year: 2026, session: session.label, sessionCode: session.code,
      component: p.component, route: ROUTE[n], durationMinutes: DURATION[n], maxMarks: MAX_MARKS[n], questionCount: p.printedQuestions,
      reportAvailable, ...(reportAvailable ? {} : { reportHoldReason: `${p.held.join(', ')} is held (no owning syllabus objective); the runtime has ${p.rows} of ${p.printedQuestions} questions.` }),
    });
  }
  const archivePlan = {
    schemaVersion: 1,
    addition: '0654-2026-archive',
    mode: 'plan-only',
    status: 'NOT PUBLISHED. Owner approval is required before any pastpaperprep-free upload.',
    library: { file: 'src/data/paper-archives/igcse-coordinated-sciences-0654.json', inLibrary: true, existingPapers: 237, existingYears: '2020-2025' },
    template: 'docs/2026-archive-papers-receipt.md (PR #282 follow-up): rebuild with scripts/build-whole-paper-archives.mts after the runtime is finalized, publish only the PDFs the manifests approve that origin/main does not (scripts/publish-added-free-papers.mts: check absent, put, read back), then verify from free.pastpaperprep.com.',
    cleanGate: { tool: '../research/ppp-tools/clean_gate.py --year 2026', summary: cleanGate.summary },
    watermarkScan: { tool: 'scripts/scan-source-watermarks.py', result: watermark.output },
    paperCount: archivePapers.length, reportsAvailable: archivePapers.filter((p) => p.reportAvailable).length,
    documentCount: documents.length, totalBytes: documents.reduce((sum, d) => sum + d.bytes, 0),
    papers: archivePapers,
    documents,
  };
  return { doc, plan, archivePlan };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const built = await buildAddition();
  const outputs = [[ADDITION_PATH, built.doc], [PLAN_PATH, built.plan], [ARCHIVE_PLAN_PATH, built.archivePlan]];
  for (const [file, value] of outputs) {
    const text = `${JSON.stringify(value, null, 1)}\n`;
    if (process.argv.includes('--check')) {
      if ((await readFile(path.join(repo, file), 'utf8')) !== text) throw new Error(`${file} differs from the rebuild`);
    } else await writeFile(path.join(repo, file), text);
  }
  console.log(JSON.stringify({ status: 'PASS', objects: built.plan.objectCount, bytes: built.plan.totalBytes, questionObjects: built.plan.questionObjects,
    markschemeObjects: built.plan.markschemeObjects, predictedManifest: built.plan.fullReleaseManifest, archive: { papers: built.archivePlan.paperCount,
      reports: built.archivePlan.reportsAvailable, documents: built.archivePlan.documentCount, bytes: built.archivePlan.totalBytes }, lane: { ...built.doc.lane2026, papers: undefined, primaryTopics: undefined } }, null, 1));
}
