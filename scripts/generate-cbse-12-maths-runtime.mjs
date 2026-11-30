#!/usr/bin/env node
/**
 * Build the CBSE Class 12 Mathematics (041) candidate runtime from the pinned source workspace (cbse-12-maths-topic-practice,
 * commit 21f9c45 (v2), built with ../ppp-ingestion-toolkit 6351249; all 53 gates pass, two recorded waivers; coverage receipt PASS).
 * v2 releases 2025 Set 65/7/2 Q13 (held in 0ce4b4e: its question crop had lost the integrand's numerator to Q12's stray
 * page-9 piece, dropped in aada7bb) with its re-cut complete crop, served as a .v2.webp revision, and its twin 65/7/3 Q11 as
 * its own question: 2,089 rows. Every other served crop is byte-identical to ec81723's, the first uploaded cut.
 * Every input is SHA-256 pinned; any drift fails closed. The checks and the output shape live in scripts/cbse-runtime-builder.mjs
 * (shared by every CBSE bank); this file pins the source and holds the bank's decisions.
 *
 * Class 12 Mathematics specifics:
 *   - One 80-mark, 3-hour paper; 2023-2026 main and compartment, 75 sets (all official, question and scheme papers paired).
 *   - Thirteen curriculum chapters with 41 content clauses as subtopics. One clause is earlier syllabus: "Random variables and
 *     probability distributions (earlier syllabus)" under Probability, removed in 2025-26, served only on 2023-2025 papers.
 *   - Two disputed official keys under the owner's rule ("No auto-mark, show note"), applied by the coordinator: CBSE's key
 *     with the note, never self-marked. Four scheme-notice items served without a key. One key the scheme prints as two
 *     answers, settled (2024 Set 65/4/3 Q5: B or C).
 *   - Two recorded gate waivers (cbse.pages_alternate on 3 papers, cbse.segmentation_clean on 6; coordinator, expiring
 *     2027-06-30 after the owner's renewal, 170e284), enforced paper by paper. 201 questions held in the source.
 *
 *   node scripts/generate-cbse-12-maths-runtime.mjs          write the outputs (a finalized runtime is never overwritten)
 *   node scripts/generate-cbse-12-maths-runtime.mjs --check  rebuild and compare with the committed outputs
 */
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as builder from "./cbse-runtime-builder.mjs";

export const CONFIG = {
  bank: "cbse-12-maths",
  code: "cbse12m",
  label: "CBSE Class 12 Maths",
  subject: "Mathematics",
  course: "CBSE Class 12 Mathematics (041)",
  sourceRepository: "cbse-12-maths-topic-practice",
  defaultSourceRoot: "/Users/sakshamgoel/Documents/ProjectsInternships/cbse-12-maths-topic-practice",
  sourceRootEnv: "PASTPAPERPREP_CBSE_12_MATHS_SOURCE_ROOT",
  sourceCommit: "21f9c45",
  toolkitCommit: "6351249",
  sha256: {
    canonicalManifest: "674e5a2b0db720f1b136f9ee9b9cfd59ef131827b65b3ae5fc5a2da8c1abf62c",
    labels: "b781faac815912c8361173c2aa255afcdafee45037edb04333e44d4a401477a4",
    secondarySubtopics: "dac33eb571b11bbf6ec259e1d3153cf06876d50d8764259e8f938caadfa9e038",
    segmentation: "bc0cfae7260d395538421ee083de3bfa59d90e5b94bd18667cb4849df7da0241",
    heldQuestions: "50764e7fa8d6d57127026b528855afa88775fe83d10e6707670c2f58b5543ec3",
    taxonomy: "df40742d8a4104fb57951f9e0ddd13b992a1109a9c5ceb1ef0beec645a6355fb",
    coverageReceipt: "9aaa17f8b0ba6bb440daeeb53a9f0d55a21b622230ff3118b9d60cf2cc5d5f14",
    msRowReviews: "9ffbd97299be550b8416517b87066c07f8f7a8e1b3151217a09214a72a142e78",
    mcqKeySettlements: "37a995bfabf4029c57bd8a6ae825a7aa9c50680b06a888650de633e01f216747",
    mcqKeyDisputes: "eabb96e88479246afa1707b8d217014bdbf7bd59f23cf6cba7c8cd21bcf05479",
    gateWaivers: "8170d1a783f3fe50282a2105f0e5c58766ef1aaf01f8977c0b2956946f2d13a4",
    sourceManifest: "48efef439fa8a8c368b3f2a454c79d5c45bf3c0e5a1d6b26e5b7250f3d6bb716",
    /** SHA-256 over the sorted "<file> <sha256>" lines of every top-level blind-results/*.json file. */
    blindResults: "d73d88f10725576143543d4fcbab13009fc45747ff04471671dec01ca1c7ce28",
    /** Reviewed overlay: a case study's (iii)(b) OR branch adds its chapter as a secondary (both readers agreed; 6 rows). */
    reviewOverlays: { "case-study-or-branch.json": { overlay: "case-study-or-branch-2026-11-27", sha256: "4d6b83a2607601710d1f659df00058132c537c1e12fe5c1752653c5e3f353025", additions: 6 } },
    transcriptCorrections: "816979c64d07469d1d77a258e79161f4c16bba70a933b522c5459033b1eef881",
  },
  /** The CBSE Mathematics (041) paper: 80 marks, 3 hours (curriculum 2025-26 assessment scheme; every set's maximum). */
  paperFacts: { 1: { name: "Mathematics", durationMinutes: 180, totalMarks: 80 } },
  sessions: ["main", "compartment"],
  waivedGates: ["cbse.segmentation_clean", "cbse.pages_alternate"],
  /** Scheme-notice items (full marks for any option / any attempt): served without a key and never self-marked. */
  excludedFromSelfMarking: ["cbse12m-2023-m-121-q18", "cbse12m-2025-m-121-q6", "cbse12m-2025-m-161-q16", "cbse12m-2025-m-163-q17"],
  /** Disputed official keys: CBSE's key with the note, never self-marked (mcq-key-disputes.json, owner's rule). */
  disputedKeys: ["cbse12m-2023-m-142-q13", "cbse12m-2026-m-151-q18"],
  /** A settled two-letter key (the scheme prints "(B) −2 OR (C) −3/2"): either letter scores. */
  twoLetterKeys: { "cbse12m-2024-m-143-q5": ["B", "C"] },
  /** Questions whose accessible text is the reviewed fix in transcript-corrections.json, not the blind read. */
  transcriptCorrections: [
    "cbse12m-2024-c-1s1-q6", "cbse12m-2024-m-121-q11", "cbse12m-2024-m-131-q18", "cbse12m-2024-m-151-q4", "cbse12m-2025-c-1s1-q25", "cbse12m-2025-c-1s1-q35",
    "cbse12m-2025-m-112-q23-or", "cbse12m-2025-m-172-q12", "cbse12m-2025-m-172-q13", "cbse12m-2026-c-171-q25", "cbse12m-2026-c-172-q12", "cbse12m-2026-m-121-q24", "cbse12m-2026-m-121-q25", "cbse12m-2026-m-122-q33",
    "cbse12m-2026-m-131-q14", "cbse12m-2026-m-131-q15", "cbse12m-2026-m-131-q20", "cbse12m-2026-m-142-q24", "cbse12m-2026-m-142-q35", "cbse12m-2026-m-143-q22-or",
    "cbse12m-2026-m-143-q24", "cbse12m-2026-m-151-q17", "cbse12m-2026-m-151-q24", "cbse12m-2026-m-151-q24-or", "cbse12m-2026-m-151-q30-or", "cbse12m-2026-m-151-q35-or",
  ],
  /** 6b78d22 re-cut 2025 Set 65/7/2 Q13's question crop (complete via the reviewed number anchor) after the upload: served
   * under its .v2.webp key, beside the incomplete original. */
  cropRevisions: {
    "questions/cbse12m-2025-m-172/q13-9-1.webp": "ca6118ffe46d99421da20f9ee3c526264fd050217a4c17e2e5d4ca8e98ba7a90",
  },
  expected: {
    canonical: 2290, aliasesInManifest: 1081, held: 201, rows: 2089, servedAliases: 1033, sets: 75, topics: 13, subtopics: 41, earlierSubtopics: 1,
    freeRows: 477, multipleChoice: 968, structured: 1121, crops: 4672, years: "2023-2026",
  },
  freeYears: [2023],
  taxonomyNote: "Topics are the curriculum's thirteen chapters in curriculum order, grouped by its six units; subtopics are its content clauses, one of them earlier syllabus (random variables, on 2023-2025 papers only). One paper.",
  aliasNote: "CBSE Class 12 Maths: a question printed again in another set maps to its canonical question, from the source workspace's frozen canonical manifest.",
};

export const BANK = CONFIG.bank;
export const sourceRootPath = (environment = process.env) => builder.sourceRootPath(CONFIG, environment);
export const buildRuntime = (options = {}) => builder.buildRuntime(CONFIG, options);
export const reconstructCandidate = builder.reconstructCandidate;
export const createPrivateIndex = (artifact) => builder.createPrivateIndex(CONFIG, artifact);

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  builder.runCli(CONFIG, path.resolve(import.meta.dirname, "..")).catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
}
