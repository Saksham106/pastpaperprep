#!/usr/bin/env node
// Writes the 0478 February/March 2021 Paper 22 addition receipt and the dry-run R2 upload plan. Reads only local
// files: no storage client is created, no credentials are read, and nothing outside docs/ is written. The live
// finalized 847-row runtime, its storage manifest and its readback receipt are not touched; the candidate (851 rows)
// is rebuilt in memory from the pinned source workspace and written to a scratch folder only.
// Usage: PASTPAPERPREP_IGCSE_COMPUTER_SCIENCE_SOURCE_ROOT=<source checkout on feat/m21-p22> node scripts/build-0478-2021-m22-addition-receipt.mjs [--check]
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { relative, resolve } from "node:path";
import { buildRuntime, sourceRootPath, EXPECTED, EXCLUDED_PRERELEASE } from "./generate-igcse-computer-science-0478-runtime.mjs";
import { buildReleaseManifest, manifestSha256, RELEASE_BANKS } from "./igcse-release.mjs";

const BANK = "igcse-computer-science-0478";
const PAPER = "0478-2021-m-22";
const repo = resolve(import.meta.dirname, "..");
const sourceRoot = sourceRootPath();
const hash = (algorithm, bytes) => createHash(algorithm).update(bytes).digest("hex");
const PLAN_PATH = "docs/igcse-computer-science-0478-2021-m22-r2-upload-plan.json";
const RECEIPT_PATH = "docs/igcse-computer-science-0478-2021-m22-addition.json";
const FREE_YEARS = [2019, 2020, 2021]; // src/lib/access.ts IGCSE_FREE_YEARS for 0478 (docs/free-years-2026-10-24.md)

const liveText = await readFile(resolve(repo, `src/data/production/${BANK}.json`), "utf8");
const live = JSON.parse(liveText);
const committedManifestText = await readFile(resolve(repo, `data/storage/${BANK}.manifest.json`), "utf8");
const committedReceiptText = await readFile(resolve(repo, `data/storage/${BANK}.receipt.json`), "utf8");
const committedManifest = JSON.parse(committedManifestText);
const committedReceipt = JSON.parse(committedReceiptText);
if (live.runtimeArtifact.assetVerification !== "verified_readback" || committedReceipt.storageState !== "verified_readback" || committedReceipt.failed.length !== 0
  || committedReceipt.assetManifestSha256 !== manifestSha256(committedManifest) || live.runtimeArtifact.assetManifestSha256 !== manifestSha256(committedManifest)
  || live.runtimeArtifact.storageReceiptSha256 !== hash("sha256", committedReceiptText)
  || JSON.stringify([...committedReceipt.completed].sort()) !== JSON.stringify(committedManifest.assets.map((asset) => asset.objectKey).sort())) {
  throw new Error("the committed 0478 manifest/receipt pair is not the verified baseline release");
}

const built = await buildRuntime({ sourceRoot });
const candidate = built.artifact;
if (candidate.questions.length !== EXPECTED.rows || candidate.paperCount !== EXPECTED.papers) throw new Error("candidate counts drifted");

// Pure insertion: every live row equals its candidate row apart from the finalize-written states; exactly four rows are new.
const liveById = new Map(live.questions.map((q) => [q.id, q]));
const candidateById = new Map(candidate.questions.map((q) => [q.id, q]));
const added = candidate.questions.filter((q) => !liveById.has(q.id));
for (const [id, row] of liveById) {
  const next = candidateById.get(id);
  if (!next || JSON.stringify({ ...row, publicationStatus: next.publicationStatus, classificationReviewStatus: next.classificationReviewStatus }) !== JSON.stringify(next)) {
    throw new Error(`live row changed: ${id}`);
  }
}
if (live.questions.length + added.length !== candidate.questions.length || !added.every((q) => q.id.startsWith(`${PAPER}-`))) throw new Error("the candidate adds more than the new paper");
if (added.map((q) => q.number).join() !== "2,3,4,5" || added.reduce((sum, q) => sum + q.marks, 0) !== 30) throw new Error("unexpected new rows");
if (candidate.runtimeArtifact.excludedPrerelease.length !== EXCLUDED_PRERELEASE || !candidate.runtimeArtifact.excludedPrerelease.includes(`${PAPER}-q1`)) throw new Error("pre-release exclusion list drifted");
if (JSON.stringify(live.taxonomy) !== JSON.stringify(candidate.taxonomy)) throw new Error("taxonomy changed");

// The candidate seal differs from the pinned live one by design; verify it with the pin set in memory only.
const scratch = await mkdtemp(resolve(tmpdir(), "m21p22-"));
const candidatePath = resolve(scratch, `${BANK}.json`);
await writeFile(candidatePath, built.serialized);
const config = RELEASE_BANKS[BANK];
const pinnedBefore = config.originalCandidateRuntimeSha256;
config.originalCandidateRuntimeSha256 = candidate.runtimeArtifact.originalCandidateRuntimeSha256;
let manifest;
try {
  manifest = await buildReleaseManifest({ bank: BANK, runtimePath: candidatePath, sourceRoot });
} finally {
  config.originalCandidateRuntimeSha256 = pinnedBefore;
  await rm(scratch, { recursive: true, force: true });
}
if (manifest.objectPrefix !== committedManifest.objectPrefix) throw new Error("object prefix changed");
const verified = new Map(committedManifest.assets.map((asset) => [asset.objectKey, asset]));
for (const asset of manifest.assets) {
  const old = verified.get(asset.objectKey);
  if (old && (old.sha256 !== asset.sha256 || old.size !== asset.size)) throw new Error(`verified object would change: ${asset.objectKey}`);
}
if (committedManifest.assets.some((asset) => !manifest.assets.some((next) => next.objectKey === asset.objectKey))) throw new Error("a verified object is no longer referenced");

// New objects: only the paper's own WebP crops from the extension lane, each carrying the segmenter's recorded SHA-256.
const canonicalSource = await realpath(sourceRoot);
const recorded = new Map();
for (const q of added) {
  q.questionImages.forEach((reference, i) => recorded.set(reference, { id: q.id, kind: "question", sha256: q.questionImageHashes[i] }));
  q.markschemeImages.forEach((reference, i) => recorded.set(reference, { id: q.id, kind: "markscheme", sha256: q.markschemeImageHashes[i] }));
}
const objects = [];
for (const asset of manifest.assets.filter((item) => !verified.has(item.objectKey))) {
  const bytes = await readFile(asset.sourcePath);
  const reference = asset.objectKey.slice(manifest.objectPrefix.length);
  const entry = recorded.get(reference);
  const sourceRelative = relative(canonicalSource, asset.sourcePath);
  if (!entry || !sourceRelative.startsWith(`data/segmentation/extension-2019-2022/assets/${PAPER}/`)) throw new Error(`unexpected new object ${asset.objectKey}`);
  if (hash("sha256", bytes) !== asset.sha256 || entry.sha256 !== asset.sha256 || bytes.length !== asset.size || bytes.subarray(0, 4).toString("latin1") !== "RIFF" || bytes.subarray(8, 12).toString("latin1") !== "WEBP") throw new Error(`source bytes mismatch ${asset.objectKey}`);
  objects.push({ key: asset.objectKey, questionId: entry.id, kind: entry.kind, sourcePath: sourceRelative, sha256: asset.sha256, md5: hash("md5", bytes), bytes: bytes.length, contentType: asset.contentType });
}
if (objects.length !== recorded.size || manifest.assets.length !== committedManifest.assets.length + objects.length) throw new Error("new object counts are not exact");
const questionObjects = objects.filter((o) => o.kind === "question").length;
const totalBytes = objects.reduce((sum, o) => sum + o.bytes, 0);

// Whole-paper library: the two PDFs and the draft archive entry (the entry itself is generated by build-whole-paper-archives).
const pinned = JSON.parse(await readFile(resolve(canonicalSource, "data/acquisition-manifest-extension-2019-2022.json"), "utf8")).papers[PAPER];
const pdfs = [];
for (const [role, kind, name] of [["question_paper", "question", "0478_m21_qp_22.pdf"], ["mark_scheme", "markscheme", "0478_m21_ms_22.pdf"]]) {
  const pin = pinned[role];
  const bytes = await readFile(resolve(canonicalSource, pin.path));
  if (hash("sha256", bytes) !== pin.sha256 || bytes.length !== pin.bytes) throw new Error(`${role} bytes differ from the pin`);
  pdfs.push({ kind, name, key: `papers/v1/${pin.sha256}.pdf`, sourcePath: pin.path, sourceUrl: pin.source_url, sha256: pin.sha256, bytes: pin.bytes, pages: pin.pages, contentType: "application/pdf", cacheControl: "public, max-age=604800" });
}
const archiveEntry = {
  summary: {
    id: PAPER, bankSlug: BANK, title: "Computer Science 0478 · February/March 2021 · Paper 22", qualification: "Cambridge IGCSE", subject: "Computer Science", syllabusCode: "0478",
    year: 2021, session: "February/March", sessionCode: "m", component: "22", paper: "2", variant: "2", route: null, durationMinutes: 105, maxMarks: 50,
    questionCount: added.length, reportAvailable: false, reportReason: "Printed and runtime question inventories do not reconcile.", metadataVerified: true,
  },
  documents: { question: { sha256: pdfs[0].sha256, bytes: pdfs[0].bytes, pages: pdfs[0].pages }, markscheme: { sha256: pdfs[1].sha256, bytes: pdfs[1].bytes, pages: pdfs[1].pages } },
  note: "Held (PDFs only), like the 27 other old Paper 2s: Section A (Question 1, 20 marks, pre-release material) is excluded from the runtime, so the runtime inventory has 4 of the 5 printed questions. `version` is derived by the archive builder.",
};

const plan = {
  schemaVersion: 1,
  addition: "0478-2021-m22",
  mode: "dry-run-plan-only",
  status: "NOT UPLOADED",
  provider: "cloudflare-r2",
  bucket: "pastpaperprep-assets",
  method: `buildReleaseManifest() from scripts/igcse-release.mjs over the 851-row candidate, minus the ${committedManifest.assets.length.toLocaleString("en-US")} objects data/storage/${BANK}.receipt.json already verified. No client was created and no credentials were read.`,
  objectPrefix: manifest.objectPrefix,
  source: { repository: "igcse-computer-science-0478-topic-practice", branch: "feat/m21-p22", sourceRootEnv: config.sourceRootEnv, lane: "data/segmentation/extension-2019-2022" },
  runtimeOriginalCandidateSha256: candidate.runtimeArtifact.originalCandidateRuntimeSha256,
  runtimeContentSha256: candidate.runtimeArtifact.contentSha256,
  fullReleaseManifest: { assetCount: manifest.assets.length, alreadyVerified: committedManifest.assets.length, new: objects.length, manifestSha256IfWritten: manifestSha256(manifest) },
  privateCrops: { objectCount: objects.length, questionObjects, markschemeObjects: objects.length - questionObjects, totalBytes, objects },
  freeBucket: {
    bucket: "pastpaperprep-free",
    freeYears: FREE_YEARS,
    reason: "2021 is a free 0478 year, so all four new questions are free questions and their crops must also exist on free.pastpaperprep.com.",
    cropCopies: {
      method: "scripts/free-copy (the one-off Worker copies private to free inside Cloudflare, create-only, SHA-256 verified). The free set is computed from the finalized manifests, so it will list exactly these keys after finalize.",
      objectCount: objects.length, totalBytes, paths: objects.map((o) => o.key),
    },
    paperPdfs: {
      method: "Whole-paper library: add-only put to papers/v1/<sha256>.pdf in pastpaperprep-free (as scripts/publish-added-free-papers.mts did for the other 0478 papers): check absent, put, read back. Needs the new archive entry first.",
      objectCount: pdfs.length, totalBytes: pdfs.reduce((sum, p) => sum + p.bytes, 0), objects: pdfs,
    },
  },
  paperArchiveEntryDraft: archiveEntry,
  operatorNotes: [
    "Owner approval is required before any upload. Nothing here has been uploaded.",
    `Private crops: R2_ACCOUNT_ID/R2_ACCESS_KEY_ID/R2_SECRET_ACCESS_KEY plus ${config.sourceRootEnv} (a checkout on feat/m21-p22, whose extension-2019-2022 lane holds the new crops), then node scripts/igcse-release.mjs --upload ${BANK}. It skips the ${committedManifest.assets.length.toLocaleString("en-US")} keys already in the receipt, uploads these ${objects.length} create-only, GET-verifies all ${manifest.assets.length.toLocaleString("en-US")} and rewrites the receipt.`,
    "Then node scripts/generate-igcse-release.mjs --finalize igcse-computer-science-0478, rerun the gates, and commit the manifest, receipt and finalized runtime together.",
    "Merge only after that. Until the switch-on list in the addition receipt is applied the live 847-row runtime is untouched and nothing about the new paper is served.",
  ],
};

const receipt = {
  schemaVersion: 1,
  addition: "0478-2021-m22",
  status: "authorized_production_candidate; not applied to the live runtime; storage upload, free copy, archive publish and --finalize pending (operator-gated)",
  method: "pure insertion: the 847 live rows are unchanged (apart from the finalize-written states) and four rows are inserted after 0478-2021-m-12-q8. Proof: node scripts/build-0478-2021-m22-addition-receipt.mjs --check and src/lib/igcse-computer-science-0478-m22-addition.test.ts",
  source: {
    repository: "igcse-computer-science-0478-topic-practice", branch: "feat/m21-p22",
    questionPaper: { url: pinned.question_paper.source_url, sha256: pinned.question_paper.sha256, bytes: pinned.question_paper.bytes, pages: pinned.question_paper.pages, producer: pinned.question_paper.producer, hostException: "exact URL, pair-bound; bestexamhelp, xtremepapers, pmt and ustad360 serve the 2-page pre-release booklet under this name" },
    markScheme: { url: pinned.mark_scheme.source_url, sha256: pinned.mark_scheme.sha256, bytes: pinned.mark_scheme.bytes, pages: pinned.mark_scheme.pages, producer: pinned.mark_scheme.producer },
    sourceSha256: candidate.runtimeArtifact.sourceSha256,
  },
  baseline: {
    questionCount: live.questions.length, paperCount: live.paperCount, runtimeFileSha256: hash("sha256", liveText), runtimeSha256: live.runtimeArtifact.runtimeSha256,
    originalCandidateRuntimeSha256: live.runtimeArtifact.originalCandidateRuntimeSha256, finalizedContentSha256: live.runtimeArtifact.finalizedContentSha256,
    assetManifestSha256: live.runtimeArtifact.assetManifestSha256, storageReceiptSha256: live.runtimeArtifact.storageReceiptSha256, assetCount: committedManifest.assets.length,
  },
  candidate: {
    questionCount: candidate.questions.length, paperCount: candidate.paperCount, years: candidate.years,
    runtimeSha256: candidate.runtimeArtifact.runtimeSha256, originalCandidateRuntimeSha256: candidate.runtimeArtifact.originalCandidateRuntimeSha256, contentSha256: candidate.runtimeArtifact.contentSha256,
    taxonomySha256: candidate.taxonomy.sha256, excludedPrerelease: candidate.runtimeArtifact.excludedPrerelease.length, assetCount: manifest.assets.length, newAssets: objects.length,
  },
  paper: {
    id: PAPER, printedTotal: 50, questionsPrinted: 5, practiceQuestions: added.length, practiceMarks: added.reduce((sum, q) => sum + q.marks, 0),
    excluded: "Q1 is the pre-release Section A (20 marks), excluded like the other 27 old Paper 2s",
    year: 2021, free: FREE_YEARS.includes(2021),
  },
  switchOn: [
    "node scripts/generate-igcse-computer-science-0478-runtime.mjs (overwrites the live runtime with the pending 851-row candidate; the bank is closed until finalize)",
    "node scripts/igcse-release.mjs --upload igcse-computer-science-0478 (owner approval), then node scripts/generate-igcse-release.mjs --finalize igcse-computer-science-0478",
    `scripts/igcse-release.mjs RELEASE_BANKS['${BANK}'].originalCandidateRuntimeSha256: ${pinnedBefore} -> ${candidate.runtimeArtifact.originalCandidateRuntimeSha256}`,
    `src/lib/igcse-runtime.ts: EXPECTED_CANDIDATE_SHA256 and EXPECTED_SOURCE_SHA256 for ${BANK} (same value) and IGCSE_RUNTIME_COUNTS [847, 105] -> [${candidate.questions.length}, ${candidate.paperCount}]`,
    "src/lib/catalog.ts questionCount 847 -> 851 and paperCount 105 -> 106; src/lib/updates.ts is dated history and stays",
    "npm run generate:bank-index (new src/lib/bank-index-manifest.ts filename), scripts/generate-image-sizes.mts for src/data/image-sizes and image-shapes",
    "private-index and taxonomy regenerate with the generator (taxonomy unchanged)",
    "free copy of the 10 crops (scripts/free-copy), then the whole-paper library: new archive entry (build-whole-paper-archives), publish the 2 PDFs, regenerate src/data/paper-archives and paper-archive-readback.json",
    "tests: 847 -> 851, 105 -> 106, prerelease 27 -> 28 in igcse-computer-science-0478-release.test.ts and ib-computer-science-release.test.ts; private-bank-free-funnel.test.ts total 847 -> 851 and free 286 -> 290",
  ],
  rows: added.map((q) => ({
    id: q.id, marks: q.marks, primaryTopic: q.primaryTopic, subtopics: q.subtopics, labelSource: q.classificationProvenance.labelSource,
    questionImages: q.questionImages.map((reference, i) => ({ reference, sha256: q.questionImageHashes[i] })),
    markschemeImages: q.markschemeImages.map((reference, i) => ({ reference, sha256: q.markschemeImageHashes[i] })),
  })),
};

const outputs = [[resolve(repo, PLAN_PATH), `${JSON.stringify(plan, null, 2)}\n`], [resolve(repo, RECEIPT_PATH), `${JSON.stringify(receipt, null, 2)}\n`]];
for (const [file, text] of outputs) {
  if (process.argv.includes("--check")) {
    if (await readFile(file, "utf8").catch(() => null) !== text) throw new Error(`${file} is stale`);
  } else {
    await mkdir(resolve(file, ".."), { recursive: true });
    await writeFile(file, text);
  }
}
console.log(JSON.stringify({ fullManifest: manifest.assets.length, newObjects: objects.length, questionObjects, markschemeObjects: objects.length - questionObjects, totalBytes, pdfs: pdfs.length, rows: added.length, candidate: candidate.runtimeArtifact.originalCandidateRuntimeSha256 }));
