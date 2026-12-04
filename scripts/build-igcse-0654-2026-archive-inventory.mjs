#!/usr/bin/env node
// Writes docs/igcse-coordinated-sciences-0654-2026/archive-inventory.json: the whole-paper inventory for
// igcse-coordinated-sciences-0654 (every earlier paper plus the 24 official 2026 papers), the input of
//   npx tsx scripts/build-whole-paper-archives.mts --inventory docs/igcse-coordinated-sciences-0654-2026/archive-inventory.json \
//     --identity-review <paper-archive-state-2026-10-20>/identity-review.json --bank igcse-coordinated-sciences-0654
//
// Earlier pairs come from the private build receipt (paper-archive-state-2026-10-20/receipt.json), which pins
// the source PDFs by SHA-256; every path is re-hashed here. The 2026 pairs come from
// docs/igcse-coordinated-sciences-0654-2026-archive-plan.json. Runtime ids come from src/data/production, so
// the inventory equals the runtime it is built for. No network, no uploads.
//
//   node scripts/build-igcse-0654-2026-archive-inventory.mjs [--check]
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const check = process.argv.includes("--check");
const workspace = resolve(root, "../../..");
const stateDir = join(workspace, "research/official-sources-20261013/paper-archive-state-2026-10-20");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const slug = "igcse-coordinated-sciences-0654";
const runtimeFile = join(root, `src/data/production/${slug}.json`);
const runtime = readJson(runtimeFile);
const idsByPaper = new Map();
for (const q of runtime.questions) {
  const paperId = q.id.replace(/-q\d+$/, "");
  if (!idsByPaper.has(paperId)) idsByPaper.set(paperId, []);
  idsByPaper.get(paperId).push(q.id);
}
const state = readJson(join(stateDir, "receipt.json")).banks.find((entry) => entry.slug === slug);
const verified = (path, expected) => {
  if (!existsSync(path) || sha(readFileSync(path)) !== expected) throw new Error(`Source ${path} does not hold ${expected}`);
  return path;
};
const pairs = [];
for (const doc of state.sourceDocuments) {
  const record = state.papers.find((p) => p.id === doc.id).inventoryRecord;
  verified(record.questionPath, doc.question.sha256);
  verified(record.markschemePath, doc.markscheme.sha256);
  const ids = idsByPaper.get(record.runtimePaperId);
  if (JSON.stringify(ids) !== JSON.stringify(record.runtimeQuestionIds)) throw new Error(`Runtime ids changed for ${doc.id}`);
  pairs.push({ id: record.id, runtimePaperId: record.runtimePaperId, questionPath: record.questionPath, markschemePath: record.markschemePath, runtimeQuestionIds: ids });
  idsByPaper.delete(record.runtimePaperId);
}
const plan = readJson(join(root, "docs/igcse-coordinated-sciences-0654-2026-archive-plan.json"));
const sourceDir = join(workspace, "igcse-coordinated-sciences-0654-topic-practice/.worktrees/2026-acquisition/data/raw-extension-2026");
for (const paper of plan.papers) {
  const docs = Object.fromEntries(plan.documents.filter((d) => d.paperId === paper.id).map((d) => [d.kind, d]));
  const paths = {};
  for (const kind of ["question", "markscheme"]) {
    const path = join(sourceDir, basename(docs[kind].source));
    verified(path, docs[kind].sha256);
    if (statSize(path) !== docs[kind].bytes) throw new Error(`Size mismatch ${path}`);
    paths[kind] = path;
  }
  const ids = idsByPaper.get(paper.id);
  if (!ids) throw new Error(`No runtime rows for ${paper.id}`);
  pairs.push({ id: paper.id, runtimePaperId: paper.id, questionPath: paths.question, markschemePath: paths.markscheme, runtimeQuestionIds: ids });
  idsByPaper.delete(paper.id);
}
function statSize(path) { return readFileSync(path).length; }
if (idsByPaper.size) throw new Error(`Runtime papers without a pair: ${[...idsByPaper.keys()].join(", ")}`);
const inventory = { banks: [{ slug, runtimeFile, pairs, unpaired: [], runtimeWithoutPair: [], notes: [`${state.notes[0]}`, "2026 February/March and May/June papers: SHA-256 pinned in docs/igcse-coordinated-sciences-0654-2026-archive-plan.json."] }] };
const out = join(root, "docs/igcse-coordinated-sciences-0654-2026/archive-inventory.json");
const text = `${JSON.stringify(inventory, null, 2)}\n`;
if (check) { if (readFileSync(out, "utf8") !== text) { console.error("inventory out of date"); process.exit(1); } }
else { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, text); }
console.log(`${slug}: ${pairs.length} pairs`);
