#!/usr/bin/env node
/**
 * Build the CBSE Class 10 Science (086) candidate runtime from the pinned source workspace
 * (cbse-10-science-topic-practice, commit cd87616, built with ../ppp-ingestion-toolkit 247f6b7; coverage receipt PASS with one
 * recorded gate waiver). Every input is SHA-256 pinned; any drift fails closed. The checks and the output shape live in
 * scripts/cbse-runtime-builder.mjs (shared by every CBSE bank); this file pins the source and holds the bank's decisions.
 *
 * Class 10 Science specifics:
 *   - One combined paper (80 marks, 3 hours), 2023-2026: main (February-March), compartment (July) and the 2026 second
 *     board exam (May). The set code ("31/1/1") is `zone` and `component`.
 *   - Thirteen chapters in NCERT order, each in its science (chemistry 1-4, biology 5-8 and 13, physics 9-12): the app
 *     shows Biology / Chemistry / Physics tabs from the chapter. Subtopics are the 53 NCERT sections.
 *   - 144 questions held in the source (mostly scheme marks that do not reconcile, multi-letter keys, and OR parts that are
 *     not whole questions); never served, nor their aliases.
 *   - Gate waiver (coordinator, 2026-11-27, expires 2027-06-30 after the owner's renewal, 4541276; f3a2b11 is that cut on toolkit main 6351249): cbse.segmentation_clean on 13 papers whose 2026 subject
 *     sections leave sums short, and 2023-m-121 Q28's scheme OR lines. Every question the waiver names is held, except
 *     2023-m-121 Q28, reviewed and served; the builder checks each decision against the release.
 *   - One settled two-letter key (2026-m-121 Q8: A or C). No self-marking exclusions.
 *
 *   node scripts/generate-cbse-10-science-runtime.mjs          write the outputs (a finalized runtime is never overwritten)
 *   node scripts/generate-cbse-10-science-runtime.mjs --check  rebuild and compare with the committed outputs
 */
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as builder from "./cbse-runtime-builder.mjs";

export const CONFIG = {
  bank: "cbse-10-science",
  code: "cbse10s",
  label: "CBSE Science",
  subject: "Science",
  course: "CBSE Class 10 Science (086)",
  sourceRepository: "cbse-10-science-topic-practice",
  defaultSourceRoot: "/Users/sakshamgoel/Documents/ProjectsInternships/cbse-10-science-topic-practice",
  sourceRootEnv: "PASTPAPERPREP_CBSE_10_SCIENCE_SOURCE_ROOT",
  sourceCommit: "d9be716",
  toolkitCommit: "9114194",
  sha256: {
    canonicalManifest: "1baa08d43f78a89d2291216852b548334609ffa403f813b7f2efc15094f0ca80",
    labels: "d095f711918198215a6ed9a69120d58c59a017c84b22602b13fd3722df75227e",
    secondarySubtopics: "55760e1fb5c287928f92319207716feb2ea5357eaf3f58981376b9ee68b49b89",
    segmentation: "ffae30ebdcabe567806ac63472ff2422ea37bf3caab80534641230ae658be913",
    heldQuestions: "a58ba2c5ad069a54d7357320f4cf1ab22b97bbd0a171a812d0a49270fd0faa37",
    taxonomy: "c6a1865f58ef545ec4b30bf5fba9929c3dd07358a021866509b0e361694a796f",
    coverageReceipt: "a408214ef91e377da03a02b17e1fb772a7004d9dfd695d79c45202f1ce886a60",
    gateWaivers: "af740ab308fc6285946ea6c96f205fe57412c56e38bea868d66ae5a6f044bd2b",
    mcqKeySettlements: "b025eb60d8e2d8de557d5ef132495b7584123a07eaa0f021121278f2a442f251",
    sourceManifest: "326b25ac6948f2e8c3ff7bd368e5bf6b35f688e9baae00ec60840a53d37cafa1",
    /** SHA-256 over the sorted "<file> <sha256>" lines of every top-level blind-results/*.json file. */
    blindResults: "b62c1fdc56b7e2ca23c04d2e6e4a45154aab5b118fd4813cad2004bf583e6f11",
    transcriptCorrections: "8fa5a43f0efc479de44128f5dad570b2a01176f8f81a214b6b29dc88be711ead",
  },
  /** The CBSE Science (086) paper: 80 marks, 3 hours (curriculum 2025-26 assessment scheme; every set's maximum). */
  paperFacts: { 1: { name: "Science", durationMinutes: 180, totalMarks: 80 } },
  sessions: ["main", "compartment", "second_exam"],
  excludedFromSelfMarking: [],
  /** Settled two-letter official keys (mcq-key-settlements.json): either letter scores. */
  twoLetterKeys: { "cbse10s-2026-m-121-q8": ["A", "C"] },
  waivedGates: ["cbse.segmentation_clean"],
  /** Questions whose accessible text is the reviewed fix in transcript-corrections.json, not the blind read (d9be716: the
   * methanal structure in 2026-e-183 Q17 reads HCHO, owner review of #560). */
  transcriptCorrections: ["cbse10s-2026-e-183-q17"],
  /**
   * ea15ffe's R28 boundary re-cut 12 served private crops after the upload (each visually reviewed in the source). The
   * upload is create-only, so each is served under its .v2.webp key beside the original.
   */
  cropRevisions: {
    "questions/cbse10s-2024-m-111/q35-19-1.webp": "6df58889810946b32e4ad1e7f65053c5bf289bb802e2ec2e3f5462bc2b710c56",
    "questions/cbse10s-2024-m-121/q14-11-1.webp": "74d8a5ed961fb4aee8c2f20f83f00b5e584a737a32aa6af783d681fcbc394ab8",
    "questions/cbse10s-2025-m-121/q11-9-1.webp": "5d2502483f3c8c67ea6ffcfd97af7c2c68df9f5b760a31432092b4d941c9b3d1",
    "questions/cbse10s-2025-m-122/q11-7-1.webp": "fc8c7e584b480dc5c05b9ce547d0926a2393eab70e52e496d4398cc0b0a6ee0c",
    "questions/cbse10s-2025-m-123/q13-11-1.webp": "cd242c0db7f430f20162fa14282a1b4ffebf69a82948280c0d1eaa362dc8cd45",
    "questions/cbse10s-2025-m-142/q28-15-1.webp": "5ab10fac7e6453b96db35748ee2e6eb48cd8c2a75176cec1bb2ac2b006850671",
    "questions/cbse10s-2025-m-143/q35-19-1.webp": "536e1e732262352658d13c3a09259452ab3e6aa4e873f7999251ff86a1693d1a",
    "questions/cbse10s-2025-m-151/q9-9-1.webp": "766d63eea9323924ef986773537767a7b0d2e8ce8fdd4b5a67b66eb185a6dcad",
    "questions/cbse10s-2025-m-152/q8-7-1.webp": "adcb462fdb4308e804c3522d75fcaa7ecf97f548bf01c127c44ab7d894f522a9",
    "questions/cbse10s-2025-m-153/q11-9-1.webp": "c7dd5fa0d2d36ba2b9eb23942b307d83a32a4ceb7582a08fa442e158c587d806",
    "questions/cbse10s-2026-e-183/q17-15-1.webp": "80763389b3a0f3d57f1195e44602a1aa7e1311a6a1408320334b7d12654439fd",
    "questions/cbse10s-2026-m-141/q39-31-1.webp": "cb5bcef9841ef3d309dc76f51f8cd5b0c4ce5c7d92b74f6c6ba27fa6a4429839",
  },
  groupChapters: ["chemistry", "biology", "physics"],
  expected: {
    canonical: 2519, aliasesInManifest: 1052, held: 116, rows: 2403, servedAliases: 991, sets: 78, topics: 13, subtopics: 53,
    freeRows: 539, multipleChoice: 1010, structured: 1393, crops: 5379, years: "2023-2026",
  },
  freeYears: [2023],
  taxonomyNote: "Topics are the thirteen NCERT chapters in book order, each in its science (chemistry, biology or physics); subtopics are the NCERT sections. One combined paper; no earlier-syllabus topics.",
  aliasNote: "CBSE Class 10 Science: a question printed again in another set maps to its canonical question, from the source workspace's frozen canonical manifest.",
};

export const BANK = CONFIG.bank;
export const sourceRootPath = (environment = process.env) => builder.sourceRootPath(CONFIG, environment);
export const buildRuntime = (options = {}) => builder.buildRuntime(CONFIG, options);
export const reconstructCandidate = builder.reconstructCandidate;
export const createPrivateIndex = (artifact) => builder.createPrivateIndex(CONFIG, artifact);

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  builder.runCli(CONFIG, path.resolve(import.meta.dirname, "..")).catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
}
