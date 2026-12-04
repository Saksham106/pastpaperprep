#!/usr/bin/env node
// Writes docs/igcse-computer-science-0478-2021-m22/archive-inventory.json: the whole-paper inventory for
// igcse-computer-science-0478 (the 105 committed pairs plus 0478-2021-m-22), the input of
//   npx tsx scripts/build-whole-paper-archives.mts --inventory docs/igcse-computer-science-0478-2021-m22/archive-inventory.json \
//     --identity-review <identity-review.json> --bank igcse-computer-science-0478
//
// Earlier pairs come from the private build inventory/receipt (paper-archive-state-2026-10-20), whose pinned
// source PDFs are re-hashed here against the receipt. The new pair is bound to the SHA-256 values in
// docs/igcse-computer-science-0478-2021-m22-r2-upload-plan.json. Runtime ids come from src/data/production.
// No network, no uploads.
//
//   node scripts/build-igcse-0478-m22-archive-inventory.mjs [--check]
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const check = process.argv.includes("--check");
const workspace = resolve(root, "../../..");
const stateDir = join(workspace, "research/official-sources-20261013/paper-archive-state-2026-10-20");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const slug = "igcse-computer-science-0478";
const runtimeFile = join(root, `src/data/production/${slug}.json`);
const runtime = readJson(runtimeFile);
const idsByPaper = new Map();
for (const q of runtime.questions) {
  const paperId = q.id.replace(/-q\d+$/, "");
  if (!idsByPaper.has(paperId)) idsByPaper.set(paperId, []);
  idsByPaper.get(paperId).push(q.id);
}
const state = readJson(join(stateDir, "receipt.json")).banks.find((entry) => entry.slug === slug);
const earlier = readJson(join(stateDir, "inventory-igcse-computer-science-0478.json")).banks.find((entry) => entry.slug === slug);
const verified = (path, expected) => {
  if (!existsSync(path) || sha(readFileSync(path)) !== expected) throw new Error(`Source ${path} does not hold ${expected}`);
};
const pairs = [];
for (const pair of earlier.pairs) {
  const doc = state.sourceDocuments.find((d) => d.id === pair.id);
  verified(pair.questionPath, doc.question.sha256);
  verified(pair.markschemePath, doc.markscheme.sha256);
  const ids = idsByPaper.get(pair.runtimePaperId);
  if (JSON.stringify(ids) !== JSON.stringify(pair.runtimeQuestionIds)) throw new Error(`Runtime ids changed for ${pair.id}`);
  pairs.push({ ...pair, runtimeQuestionIds: ids });
  idsByPaper.delete(pair.runtimePaperId);
}
const plan = readJson(join(root, "docs/igcse-computer-science-0478-2021-m22-r2-upload-plan.json"));
const sourceDir = join(workspace, "igcse-computer-science-0478-topic-practice/data/raw-extension-2019-2022");
const [qp, ms] = ["question", "markscheme"].map((kind) => plan.freeBucket.paperPdfs.objects.find((o) => o.kind === kind));
const questionPath = join(sourceDir, "0478-2021-m-22-question.pdf"), markschemePath = join(sourceDir, "0478-2021-m-22-markscheme.pdf");
verified(questionPath, qp.sha256);
verified(markschemePath, ms.sha256);
const id = plan.paperArchiveEntryDraft.summary.id;
const ids = idsByPaper.get(id);
if (!ids || JSON.stringify(ids) !== JSON.stringify(["q2", "q3", "q4", "q5"].map((q) => `${id}-${q}`))) throw new Error(`Unexpected runtime rows for ${id}`);
pairs.push({ id, runtimePaperId: id, questionPath, markschemePath, runtimeQuestionIds: ids });
idsByPaper.delete(id);
if (idsByPaper.size) throw new Error(`Runtime papers without a pair: ${[...idsByPaper.keys()].join(", ")}`);
const inventory = { banks: [{ slug, runtimeFile, pairs, unpaired: earlier.unpaired, runtimeWithoutPair: [], notes: [...earlier.notes, "2021 February/March Paper 22 added from docs/igcse-computer-science-0478-2021-m22-r2-upload-plan.json; its Question 1 (pre-release Section A) is excluded from the runtime, so the paper stays report-held."] }] };
const out = join(root, "docs/igcse-computer-science-0478-2021-m22/archive-inventory.json");
const text = `${JSON.stringify(inventory, null, 2)}\n`;
if (check) { if (readFileSync(out, "utf8") !== text) { console.error("inventory out of date"); process.exit(1); } }
else { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, text); }
console.log(`${slug}: ${pairs.length} pairs`);
