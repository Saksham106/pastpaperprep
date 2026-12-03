#!/usr/bin/env node
/**
 * Chemistry 0620 Oct/Nov 2019 and 2020 Paper 53: staged addition (docs/igcse-chemistry-0620-w53-addition.json)
 * and dry-run R2 upload plan (docs/igcse-chemistry-0620-w53-r2-upload-plan.json).
 *
 *   node scripts/build-0620-w53-addition.mjs [--check]
 *
 * Inputs (all hash-pinned):
 *   - the source workspace branch feat/w53-labels (igcse-chemistry-0620-topic-practice):
 *       data/classification-extension/w53/w53-labels.json   labels, identity proof, printed marks
 *       data/classification-extension/w53/clean-source-receipt.json   clean PDFs + scanner results
 *       full-w53-clean/                                      crops cut from the clean PDFs
 *   - the served bank (src/data/production/igcse-chemistry-0620.json): the w-51 identity-group representatives.
 * Nothing is uploaded and the served bank is not changed: the six rows are staged until the 26 crops exist in
 * storage (docs/igcse-chemistry-0620-w53-r2-upload-plan.json), then docs/igcse-chemistry-0620-w53-addition.json "switchOn" lists the flip.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHEMISTRY_0620_PRACTICAL_TOPIC, CHEMISTRY_0620_TOPICS, project0620Sections } from "../src/lib/igcse-0620-official.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = process.env.PASTPAPERPREP_IGCSE_CHEMISTRY_SOURCE_ROOT ?? "/Users/sakshamgoel/Documents/ProjectsInternships/igcse-chemistry-0620-topic-practice";
const SOURCE_BRANCH = "feat/w53-labels";
const BANK = "igcse-chemistry-0620";
const PAPERS = ["0620-2019-w-53", "0620-2020-w-53"];
const REPAIR_NAMESPACE = "repairs/w53-ms-rows-v1";
const ADDITION = path.join(ROOT, "docs/igcse-chemistry-0620-w53-addition.json");
const PLAN = path.join(ROOT, "docs/igcse-chemistry-0620-w53-r2-upload-plan.json");
const FREE_YEARS = [2019, 2020, 2021]; // src/lib/private-bank-free-funnel.test.ts IGCSE_FREE_YEARS

const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const fail = (message) => { throw new Error(`0620 w53 addition: ${message}`); };
const assert = (condition, message) => { if (!condition) fail(message); };
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const src = (...parts) => path.join(SOURCE, ...parts);

/** Strip the clean PDFs' text-layer artefacts (bell and backspace characters, nbsp, running code). */
const cleanText = (raw) => raw.replace(/[\u0007\u0008]/g, "").replace(/ /g, " ").replace(/0620\/\d{2}\/O\/N\/\d{2}\s*(?:©|\(c\))?\s*UCLES\s*\d{4}/gi, " ").replace(/\s+/g, " ").trim();

function build() {
  // ---- source pins ----
  const labelsPath = src("data/classification-extension/w53/w53-labels.json");
  const receiptPath = src("data/classification-extension/w53/clean-source-receipt.json");
  const labels = readJson(labelsPath);
  const receipt = readJson(receiptPath);
  assert(labels.rows.length === 6 && labels.printed_paper_maximum === 40, "labels file shape");
  assert(receipt.clean.length === 4 && receipt.clean.every((entry) => entry.scanner.endsWith("0 of 1 flagged")), "clean source receipt: every PDF must scan clean");

  // ---- served bank, storage ----
  const bankFile = path.join(ROOT, `src/data/production/${BANK}.json`);
  const bank = readJson(bankFile);
  assert(bank.questions.length === 5129 && bank.questions.every((q) => !PAPERS.some((p) => q.id.startsWith(p + "-q"))), "the served bank must be the 5,129-row bank without any w-53 row");
  const byId = new Map(bank.questions.map((q) => [q.id, q]));
  const manifest = readJson(path.join(ROOT, `data/storage/${BANK}.manifest.json`));
  const prefix = manifest.assets[0].objectKey.split("/releases/")[0] + "/releases/" + manifest.assets[0].objectKey.split("/releases/")[1].split("/")[0] + "/";
  assert(prefix === "igcse-chemistry-0620/releases/candidate-v2-6eeb3fccddb4/", "object prefix drift");
  const storedKeys = new Set(manifest.assets.map((a) => a.objectKey));
  const msAudit = readJson(src("full-w53-clean/ms-row-audit.json"));

  const objects = new Map();
  const addObject = (relativePath, sourcePath, expectedSha) => {
    const bytes = readFileSync(sourcePath);
    const digest = sha256(bytes);
    assert(!expectedSha || expectedSha === digest, `${sourcePath}: sha256 differs from the segmentation record`);
    const objectKey = prefix + relativePath;
    assert(!storedKeys.has(objectKey), `${objectKey} already exists in the storage manifest`);
    assert(!objects.has(objectKey), `${objectKey} planned twice`);
    objects.set(objectKey, { objectKey, relativePath, sourcePath: path.relative(SOURCE, sourcePath), sha256: digest, bytes: bytes.length, contentType: "image/webp" });
    return objectKey;
  };
  const dims = new Map(); // relative path -> [w, h]
  const rows = [];
  const privateRows = [];
  const archivePatches = {};

  for (const label of labels.rows) {
    const id = label.question_id;
    const paperId = id.replace(/-q\d+$/, "");
    const number = Number(id.split("-q")[1]);
    const rep = byId.get(label.identity_representative);
    assert(rep, `${id}: representative ${label.identity_representative} is not served`);
    const batch = readJson(src("full-w53-clean/batches", `${paperId}.json`));
    const sq = batch.questions.find((q) => q.number === number);
    assert(sq && batch.question_paper.sha256 === receipt.clean.find((e) => e.paper === paperId && e.role === "question").sha256 && batch.mark_scheme.sha256 === receipt.clean.find((e) => e.paper === paperId && e.role === "markscheme").sha256, `${id}: segmentation is not bound to the clean PDFs`);
    assert(JSON.stringify(sq.parts.map((p) => p.label)) === JSON.stringify(rep.printedParts) && JSON.stringify(sq.parts.map((p) => p.marks)) === JSON.stringify(rep.parts.map((p) => p.marks)), `${id}: printed parts differ from the representative`);
    assert(label.printed_total_marks === rep.marks && rep.marks === rep.maxMarks, `${id}: printed total ${label.printed_total_marks} differs from the representative's ${rep.marks}`);

    const questionImages = sq.images.map((image) => {
      const name = path.basename(image.path);
      const relative = `questions/${paperId}/${name}`;
      addObject(relative, src("full-w53-clean", image.path), image.sha256);
      dims.set(relative, [image.width, image.height]);
      return relative;
    });
    const audit = msAudit.papers[paperId].questions[String(number)];
    assert(audit, `${id}: no mark-scheme audit`);
    let markschemeImages;
    if (audit.state === "complete") {
      markschemeImages = sq.mark_scheme_images.map((image) => {
        const relative = `markschemes/${paperId}/${path.basename(image.path)}`;
        addObject(relative, src("full-w53-clean", image.path), image.sha256);
        dims.set(relative, [image.width, image.height]);
        return relative;
      });
    } else {
      markschemeImages = audit.replacement.map((crop) => {
        const relative = `${REPAIR_NAMESPACE}/${crop.sha256}.webp`;
        addObject(relative, src("full-w53-clean/ms-repairs/images", `${crop.sha256}.webp`), crop.sha256);
        dims.set(relative, crop.dimensions);
        return relative;
      });
    }
    const text = cleanText(sq.text);
    const row = structuredClone(rep);
    Object.assign(row, {
      id, canonicalId: id, sourceId: id, component: "53", marks: label.printed_total_marks, maxMarks: label.printed_total_marks,
      summary: text, accessibleText: text, questionImages, markschemeImages, officialMarkscheme: { images: markschemeImages },
      sourceQuestionUrl: null, sourceMarkSchemeUrl: null,
      answerProvenance: { status: "official", questionId: id, assetPaths: markschemeImages, ...(audit.state === "complete" ? {} : { repair: `${audit.state}: crop rebuilt from the question's own mark-scheme rows` }) },
      printedParts: sq.parts.map((p) => p.label), parts: structuredClone(sq.parts),
    });
    row.classificationProvenance = { ...rep.classificationProvenance, sourceRowId: id, identityRepresentative: rep.id, identityGroupKey: label.identity_group_key };
    row.validatedExtension = { ...rep.validatedExtension, identityRepresentative: rep.id, rationale: `Identity-group member of ${rep.id}: normalized printed question text and mark-scheme row text are identical (checked on the clean PDFs).` };
    rows.push(row);
    privateRows.push(Object.fromEntries(["id", "number", "paper", "year", "session", "primaryTopic", "secondaryTopics", "skills", "subtopics", "subject", "zone", "component", "marks"].map((key) => [key, row[key]])));
  }

  // ---- Full past papers manifest patch (applied at switch-on) ----
  const archive = readJson(path.join(ROOT, `src/data/paper-archives/${BANK}.json`));
  for (const paperId of PAPERS) {
    const entry = archive.papers.find((p) => p.summary.id === paperId);
    assert(entry && entry.summary.reportAvailable === false && entry.questions.length === 0, `${paperId}: archive entry is not the held paper`);
    const paperRows = rows.filter((r) => r.id.startsWith(`${paperId}-q`));
    const questions = paperRows.map((row) => {
      const projected = project0620Sections(row);
      const topics = [...new Set([projected.primaryTopic, ...projected.secondaryTopics])].filter((topic) => CHEMISTRY_0620_TOPICS.includes(topic) || topic === CHEMISTRY_0620_PRACTICAL_TOPIC);
      if (!topics.includes(CHEMISTRY_0620_PRACTICAL_TOPIC)) topics.unshift(CHEMISTRY_0620_PRACTICAL_TOPIC);
      return { id: row.id, number: row.number, maxMarks: row.maxMarks, topics, questionPage: sq(paperId, row.number).images[0].source_page };
    });
    assert(questions.reduce((sum, q) => sum + q.maxMarks, 0) === entry.summary.maxMarks && questions.length === entry.summary.questionCount, `${paperId}: question marks do not reconcile with the printed maximum ${entry.summary.maxMarks}`);
    archivePatches[paperId] = {
      version: createHash("sha256").update(JSON.stringify([entry.version, "w53-label-addition-v1", questions])).digest("hex").slice(0, 20),
      oldVersion: entry.version,
      summary: { reportAvailable: true, removed: ["reportReason"], oldReportReason: entry.summary.reportReason },
      questions,
    };
  }
  function sq(paperId, number) { return readJson(src("full-w53-clean/batches", `${paperId}.json`)).questions.find((q) => q.number === number); }

  // ---- image sizes and shapes (merged by generate-image-sizes at switch-on) ----
  const imageSizes = Object.fromEntries([...dims].sort(([a], [b]) => a.localeCompare(b)));
  const imageShapes = Object.fromEntries(rows.map((row) => [row.id, row.questionImages.map((p) => dims.get(p))]));

  const objectList = [...objects.values()].sort((a, b) => a.objectKey.localeCompare(b.objectKey));
  const totalBytes = objectList.reduce((sum, o) => sum + o.bytes, 0);
  const freeYear = (year) => FREE_YEARS.includes(year);
  const repairYear = new Map();
  for (const row of rows) for (const p of row.markschemeImages) if (p.startsWith("repairs/")) repairYear.set(p, row.year);
  const freeKeys = objectList.filter((o) => (o.relativePath.startsWith("repairs/") ? freeYear(repairYear.get(o.relativePath)) : freeYear(Number(/0620-(\d{4})-/.exec(o.relativePath)[1])))).map((o) => ({ publicKey: `images/${o.objectKey}`, objectKey: o.objectKey, sha256: o.sha256, bytes: o.bytes, publicUrl: `https://free.pastpaperprep.com/images/${o.objectKey}` }));

  const sourceCommit = "24d64ffa2a9451b3c2d0e39680680723647e029d";
  const addition = {
    schemaVersion: 1,
    addition: "igcse-chemistry-0620-w53",
    status: "STAGED, NOT SERVED: crops are not in storage; nothing is uploaded",
    bank: BANK,
    source: {
      repository: "igcse-chemistry-0620-topic-practice",
      branch: SOURCE_BRANCH,
      commit: sourceCommit,
      labelsSha256: sha256(readFileSync(labelsPath)),
      cleanSourceReceiptSha256: sha256(readFileSync(receiptPath)),
      msRowAuditSha256: sha256(readFileSync(src("full-w53-clean/ms-row-audit.json"))),
      method: labels.method,
    },
    base: { questionCount: 5129, runtimeFileSha256: sha256(readFileSync(bankFile)), runtimeSealSha256: bank.runtimeArtifact.runtimeSha256, objectPrefix: prefix, papersAlreadyInFullPastPapers: PAPERS },
    cleanSources: receipt.clean.map(({ paper, role, file, sha256: digest, bytes, pages, producer, internalCode, scanner }) => ({ paper, role, file, sha256: digest, bytes, pages, producer, internalCode, scanner })),
    marks: { printedPaperMaximum: 40, perPaper: labels.paper_totals, perQuestion: Object.fromEntries(rows.map((r) => [r.id, r.maxMarks])), method: "printed [Total: N] / planning [6] on the clean question paper; equals the w-51 representative's served marks" },
    msOwnership: Object.fromEntries(PAPERS.map((paperId) => [paperId, Object.fromEntries(Object.entries(msAudit.papers[paperId].questions).map(([n, v]) => [`q${n}`, v.state === "complete" ? "complete" : `${v.state}: ${v.missing.map((m) => m.label).join(", ")} (rebuilt from own rows)`]))])),
    counts: { papers: 2, questions: rows.length, objects: objectList.length, bytes: totalBytes, freeObjects: freeKeys.length, labelled: rows.length, held: 0 },
    rows,
    privateIndexRows: privateRows,
    imageSizes,
    imageShapes,
    archive: { papers: archivePatches, coverage: { from: { reports: archive.coverage.reports, held: archive.coverage.held }, to: { reports: archive.coverage.reports + 2, held: archive.coverage.held - 2 } } },
    objectPrefix: prefix,
    objects: objectList,
    switchOn: [
      "1. Owner approves docs/igcse-chemistry-0620-w53-r2-upload-plan.json: upload the 26 private objects (create-only, read-back), then copy the same 26 to pastpaperprep-free as images/<key> (2019 and 2020 are free years).",
      "2. Append rows and privateIndexRows to src/data/production/igcse-chemistry-0620.json and src/data/private-index/igcse-chemistry-0620.json (5,129 to 5,135 rows; 314 papers unchanged); extend data/storage/igcse-chemistry-0620.manifest.json and .receipt.json with the 26 objects and reseal runtimeArtifact (finalizedContentSha256, assetManifestSha256, storageReceiptSha256, runtimeSha256).",
      "3. Merge imageSizes and imageShapes (generate-image-sizes.mts --bank igcse-chemistry-0620) and regenerate public/bank-index.",
      "4. Apply archive.papers to src/data/paper-archives/igcse-chemistry-0620.json (reportAvailable true, questions, new version; coverage reports 290 to 292, held 24 to 22) and set runtimeSha256 to the new runtime hash.",
      "5. Bump the pinned 5,129 counts: src/lib/catalog.ts, src/lib/igcse-runtime.ts, the 0620 tests that pin 5,129 and the 208 missing-question hold (to 202), and the free-funnel totals (free 1905 plus 6).",
      "6. Update the free-paper QA note (docs/free-paper-chemistry-local-qa.md) holds line.",
    ],
  };
  const plan = {
    schemaVersion: 1,
    plan: "igcse-chemistry-0620-w53-r2-upload",
    mode: "dry-run-upload-plan",
    status: "NOT UPLOADED",
    bucket: "pastpaperprep-assets",
    objectPrefix: prefix,
    note: "Create-only: check absent, put with image/webp + private, max-age=31536000, immutable, then full read-back by SHA-256 and size. None of these keys exists in data/storage/igcse-chemistry-0620.manifest.json or its receipt.",
    sourceRepository: addition.source,
    count: objectList.length,
    bytes: totalBytes,
    assets: objectList,
    free: {
      reason: "2019 and 2020 are free years for every IGCSE bank (IGCSE_FREE_YEARS 2019-2021): all rows of these papers are free-tier previews, so every crop is also copied to the public bucket.",
      bucket: "pastpaperprep-free",
      method: "create-if-absent copy of each private object (key images/<private key>), then read-back from the bucket and from https://free.pastpaperprep.com (research/ppp-tools/publish-free-science-crops-0620-0625.mjs pattern)",
      count: freeKeys.length,
      bytes: freeKeys.reduce((sum, o) => sum + o.bytes, 0),
      objects: freeKeys,
    },
  };
  return { addition, plan };
}

const stringify = (value) => `${JSON.stringify(value, null, 2)}\n`;
const { addition, plan } = build();
if (process.argv.includes("--check")) {
  for (const [file, value] of [[ADDITION, addition], [PLAN, plan]]) {
    assert(existsSync(file) && readFileSync(file, "utf8") === stringify(value), `${path.relative(ROOT, file)} differs from a fresh build`);
  }
  console.log(JSON.stringify({ mode: "check", ok: true, ...addition.counts }));
} else {
  writeFileSync(ADDITION, stringify(addition));
  writeFileSync(PLAN, stringify(plan));
  console.log(JSON.stringify({ mode: "write", ...addition.counts, additionBytes: statSync(ADDITION).size, planBytes: statSync(PLAN).size }));
}
