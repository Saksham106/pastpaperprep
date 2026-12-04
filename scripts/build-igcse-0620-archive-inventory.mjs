#!/usr/bin/env node
// Writes private/paper-archives/igcse-chemistry-0620-inventory.json (git-ignored: it lists this machine's absolute
// PDF paths): the whole-paper inventory for igcse-chemistry-0620 (all 314 committed pairs), the input of
//   npx tsx scripts/build-whole-paper-archives.mts --inventory private/paper-archives/igcse-chemistry-0620-inventory.json \
//     --identity-review private/paper-archives/identity-review-0620.json --bank igcse-chemistry-0620
//
// Pairs come from the private build receipt (paper-archive-state-2026-10-20/receipt.json), which pins the source
// PDFs by SHA-256; every path is re-hashed here, and a PDF the receipt no longer matches is
// found by the hash HEAD's committed manifest pins (igcse-0620-clean). Runtime ids come from src/data/production. The two Paper 53
// reprints of Paper 51 (runtimePaperId null) list the canonical Paper 51 rows as reprintQuestionIds, matching
// data/paper-archives/reprint-reviews.json. No network, no uploads.
//
//   node scripts/build-igcse-0620-archive-inventory.mjs [--check]
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const check = process.argv.includes("--check");
// The folder holding this repository and research/ (worktrees live under <repo>/.worktrees/<name>).
const repo = root.includes("/.worktrees/") ? root.slice(0, root.indexOf("/.worktrees/")) : root;
const workspace = dirname(repo);
const stateDir = join(workspace, "research/official-sources-20261013/paper-archive-state-2026-10-20");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const slug = "igcse-chemistry-0620";
const runtimeFile = join(root, `src/data/production/${slug}.json`);
const idsByPaper = new Map();
for (const q of readJson(runtimeFile).questions) {
  const paperId = q.id.replace(/-q\d+$/, "");
  if (!idsByPaper.has(paperId)) idsByPaper.set(paperId, []);
  idsByPaper.get(paperId).push(q.id);
}
const state = readJson(join(stateDir, "receipt.json")).banks.find((entry) => entry.slug === slug);
const reviews = readJson(join(root, "data/paper-archives/reprint-reviews.json")).reviews.filter((r) => r.bankSlug === slug);
const pairs = [];
// The committed manifest pins the bytes each paper was built from; the receipt predates some clean replacements.
const committed = new Map(JSON.parse(execFileSync("git", ["-C", root, "show", `HEAD:src/data/paper-archives/${slug}.json`], { maxBuffer: 200_000_000, encoding: "utf8" })).papers.map((p) => [p.summary.id, p.documents]));
const cleanDir = join(workspace, "research/official-sources-20261013/igcse-0620-clean");
const cleanByHash = new Map(readdirSync(cleanDir).filter((n) => n.endsWith(".pdf")).map((n) => [sha(readFileSync(join(cleanDir, n))), join(cleanDir, n)]));
const resolvePdf = (recorded, expected) => {
  if (existsSync(recorded) && sha(readFileSync(recorded)) === expected) return recorded;
  const alt = cleanByHash.get(expected);
  if (!alt) throw new Error(`No file with SHA-256 ${expected} for ${recorded}`);
  return alt;
};
for (const doc of state.sourceDocuments) {
  const record = state.papers.find((p) => p.id === doc.id).inventoryRecord;
  const pinned = committed.get(record.id);
  if (!pinned) throw new Error(`${record.id} is not in the committed manifest`);
  const questionPath = resolvePdf(record.questionPath, pinned.question.sha256), markschemePath = resolvePdf(record.markschemePath, pinned.markscheme.sha256);
  const review = reviews.find((r) => r.paperId === record.id);
  if (review) {
    if (record.runtimePaperId !== null || review.questionSha256 !== pinned.question.sha256 || review.markschemeSha256 !== pinned.markscheme.sha256) throw new Error(`Reprint review disagrees with ${doc.id}`);
    const reprintIds = review.reprints.map((r) => r.questionId);
    pairs.push({ id: record.id, runtimePaperId: null, questionPath, markschemePath, runtimeQuestionIds: reprintIds, reprintQuestionIds: reprintIds });
    continue;
  }
  const ids = idsByPaper.get(record.runtimePaperId);
  if (JSON.stringify([...(ids ?? [])].sort()) !== JSON.stringify([...record.runtimeQuestionIds].sort())) throw new Error(`Runtime ids changed for ${doc.id}`);
  pairs.push({ id: record.id, runtimePaperId: record.runtimePaperId, questionPath, markschemePath, runtimeQuestionIds: ids });
  idsByPaper.delete(record.runtimePaperId);
}
if (reviews.length !== pairs.filter((p) => p.reprintQuestionIds).length) throw new Error("Unused reprint review");
if (idsByPaper.size) throw new Error(`Runtime papers without a pair: ${[...idsByPaper.keys()].join(", ")}`);
const inventory = { banks: [{ slug, runtimeFile, pairs, unpaired: [], runtimeWithoutPair: [], notes: [...state.notes, "Paper 53 of 2019 and 2020 reprint Paper 51 (data/paper-archives/reprint-reviews.json)."] }] };
const out = join(root, "private/paper-archives/igcse-chemistry-0620-inventory.json");
const text = `${JSON.stringify(inventory, null, 2)}\n`;
if (check) { if (readFileSync(out, "utf8") !== text) { console.error("inventory out of date"); process.exit(1); } }
else { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, text); }
console.log(`${slug}: ${pairs.length} pairs`);
