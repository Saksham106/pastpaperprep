#!/usr/bin/env node
/**
 * Build the CBSE Class 12 Accountancy (055) candidate runtime from the pinned source workspace
 * (cbse-12-accountancy-topic-practice, commit 67736b2, built with ../ppp-ingestion-toolkit subject/cbse-12-accountancy f84191c
 * = main 7769d1a + its subject config; every gate passes, no waivers; coverage receipt PASS). Every input is SHA-256
 * pinned; any drift fails closed. The checks and the output shape live in scripts/cbse-runtime-builder.mjs (shared by every
 * CBSE bank); this file pins the source and holds the bank's decisions.
 *
 * Class 12 Accountancy specifics:
 *   - Every printed set is two route papers of 80 marks, 3 hours: Part A plus Part B Option I, Analysis of Financial
 *     Statements (paper 1, level "afs"), or Option II, Computerised Accounting (paper 2, "ca"). The app's Financial
 *     Statements / Computerised Accounting / All tabs follow `paper`; a Part A question printed in both route papers is one
 *     canonical row marked `syllabusRoute: "both"`.
 *   - 2023-2026 main and compartment: 75 sets, 150 route papers. 27 questions held in the source.
 *   - Nine disputed official keys under the owner's rule ("No auto-mark, show note"), as applied by the coordinator; eight
 *     scheme-notice items without a key; one key printed as three answers.
 *   - One recorded label correction: "Use of Spreadsheet in Business Applications" takes the marks of function questions
 *     applied to their own business figures (topic13-applied-functions).
 *
 *   node scripts/generate-cbse-12-accountancy-runtime.mjs          write the outputs (a finalized runtime is never overwritten)
 *   node scripts/generate-cbse-12-accountancy-runtime.mjs --check  rebuild and compare with the committed outputs
 */
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as builder from "./cbse-runtime-builder.mjs";

export const CONFIG = {
  bank: "cbse-12-accountancy",
  code: "cbse12acc",
  label: "CBSE Class 12 Accountancy",
  subject: "Accountancy",
  course: "CBSE Class 12 Accountancy (055)",
  sourceRepository: "cbse-12-accountancy-topic-practice",
  defaultSourceRoot: "/Users/sakshamgoel/Documents/ProjectsInternships/cbse-12-accountancy-topic-practice",
  sourceRootEnv: "PASTPAPERPREP_CBSE_12_ACCOUNTANCY_SOURCE_ROOT",
  sourceCommit: "67736b2",
  toolkitCommit: "f84191c",
  sha256: {
    canonicalManifest: "21483b6345ec8585d92cfdc1914828fb6a34aa70a7d6068451a45f5d28aa4293",
    labels: "cbb07a54b0664b1d295bbf6b300e237606b8c681a0a5419bb07f303b24455348",
    secondarySubtopics: "220e637b2aa6e7c70c8488c31076f32d1724aed8806a216b6289b2702f19c2e5",
    segmentation: "6600cce9b4186369f6f05de7ca93b3001698d43701b42e359d5093a332964ec8",
    heldQuestions: "a6355f6b069e26e75afc02cadfe5031e650f0948fcf1883a2bf6494cb33cfa02",
    taxonomy: "6aa966718203f69c1666cb41a86e85b2a9f823b127bd5acf282e4fa6f1672823",
    coverageReceipt: "35c1152464e3aacb6df16cf1f56f2caca21c437104431656f0a0e79d421640ee",
    msRowReviews: "e03cf960e785da292a4823adb0a4fa790667ecdc869808789a0f99eac196411c",
    mcqKeySettlements: "acb0986e2fa552f8516e6cdcd6e7e93e43a523fcc59e6cdb2b95bb2e32822a5e",
    mcqKeyDisputes: "e846d68740a9d8242f6e4f4ff3930c65c822b29067567b6d23e81024bf0c709c",
    sourceManifest: "8b35decb23a58a8ad26aa35586aff7503713aebb63322afd0a75f82399d4473d",
    /** SHA-256 over the sorted "<file> <sha256>" lines of every top-level blind-results/*.json file. */
    blindResults: "3d99b49806799514a798e1bb71d2a697de713b8a684accfcc4941d07b78ab3ba",
    reviewCorrections: { "topic13-applied-functions.json": "7f9cb6bb3a958cc97352d59b37d1d8e4bb367742df7b36a075a3a1434e72de21" },
  },
  /** Each route paper: 80 marks, 3 hours (2026-27 curriculum; every set's maximum). */
  paperFacts: {
    1: { name: "Accountancy (Part A + Analysis of Financial Statements)", durationMinutes: 180, totalMarks: 80 },
    2: { name: "Accountancy (Part A + Computerised Accounting)", durationMinutes: 180, totalMarks: 80 },
  },
  /** The route of each paper number; the app's tabs (src/lib/cbse.ts CBSE_12_ACCOUNTANCY_ROUTES) use the same numbers. */
  levels: { afs: 1, ca: 2 },
  sessions: ["main", "compartment"],
  /** Scheme-notice items (full marks for any attempt / every option): served without a key and never self-marked. */
  excludedFromSelfMarking: [
    "cbse12acc-2024-m-131-q28", "cbse12acc-2024-m-132-q29", "cbse12acc-2024-m-141-q15", "cbse12acc-2025-m-151-q27", "cbse12acc-2025-m-151-q27-or",
    "cbse12acc-2025-m-151-q9", "cbse12acc-2026-m-121-q3", "cbse12acc-2026-m-121-q3-or",
  ],
  /** Disputed official keys: CBSE's key with the note, never self-marked (mcq-key-disputes.json, owner's rule). */
  disputedKeys: [
    "cbse12acc-2023-c-2c1-q30-or", "cbse12acc-2023-c-2c2-q27-or", "cbse12acc-2023-m-211-q27", "cbse12acc-2023-m-232-q28", "cbse12acc-2024-m-221-q30",
    "cbse12acc-2024-m-223-q28", "cbse12acc-2024-m-241-q30-or", "cbse12acc-2025-m-211-q27-or", "cbse12acc-2026-m-211-q27-or",
  ],
  /** A key the scheme prints as several answers (or settled so): any listed letter scores. */
  twoLetterKeys: { "cbse12acc-2025-m-151-q29-or": ["A", "B", "D"] },
  expected: {
    canonical: 2388, aliasesInManifest: 4488, held: 27, rows: 2361, servedAliases: 4450, sets: 150, topics: 14, subtopics: 49,
    freeRows: 616, multipleChoice: 1168, structured: 1193, crops: 0, years: "2023-2026",
  },
  freeYears: [2023],
  taxonomyNote: "Topics are the curriculum's fourteen chapters in curriculum order: Part A (six) for everyone, then Part B Option I (four) or Option II (four); subtopics are its content clauses. Each set is printed as two route papers.",
  aliasNote: "CBSE Class 12 Accountancy: a question printed again in another set, or in the set's other route paper, maps to its canonical question, from the source workspace's frozen canonical manifest.",
};

export const BANK = CONFIG.bank;
export const sourceRootPath = (environment = process.env) => builder.sourceRootPath(CONFIG, environment);
export const buildRuntime = (options = {}) => builder.buildRuntime(CONFIG, options);
export const reconstructCandidate = builder.reconstructCandidate;
export const createPrivateIndex = (artifact) => builder.createPrivateIndex(CONFIG, artifact);

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  builder.runCli(CONFIG, path.resolve(import.meta.dirname, "..")).catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
}
