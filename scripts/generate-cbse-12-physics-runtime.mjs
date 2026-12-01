#!/usr/bin/env node
/**
 * Build the CBSE Class 12 Physics (042) candidate runtime from the pinned source workspace
 * (cbse-12-physics-topic-practice, commit 94393dd (v2), built with ../ppp-ingestion-toolkit 9114194; 33/33 gates, coverage receipt
 * PASS, no waivers). Every input is SHA-256 pinned; any drift fails closed. The checks and the output shape live in
 * scripts/cbse-runtime-builder.mjs (shared by every CBSE bank); this file pins the source and holds the bank's decisions.
 *
 * Class 12 Physics specifics:
 *   - One theory paper (70 marks, 3 hours), 2023-2026 main and compartment. 254 questions held in the source (mostly scheme
 *     rows that do not reconcile, and crop defects); never served, nor their aliases.
 *   - Six disputed official keys (owner, 2026-11-27: "No auto-mark, show note"): served with CBSE's official key and the
 *     note beside it, never self-marked; each matches data/review/mcq-key-disputes.json (decided by the owner).
 *   - Thirteen "full marks for any option / no option is correct" items: served without a key, never self-marked, so the
 *     scheme's own words show.
 *   - Three keys the scheme prints as two answers ("(A) resistor / (C) capacitor"): either letter scores.
 *   - Six reviewed transcript fixes and one recorded label audit (2025-m-121 Q10 gains chapter 11).
 *   - Calculators are not allowed on any paper (src/lib/calculator-policy.mjs).
 *
 *   node scripts/generate-cbse-12-physics-runtime.mjs          write the outputs (a finalized runtime is never overwritten)
 *   node scripts/generate-cbse-12-physics-runtime.mjs --check  rebuild and compare with the committed outputs
 */
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as builder from "./cbse-runtime-builder.mjs";

export const CONFIG = {
  bank: "cbse-12-physics",
  code: "cbse12p",
  label: "CBSE Physics",
  subject: "Physics",
  course: "CBSE Class 12 Physics (042)",
  sourceRepository: "cbse-12-physics-topic-practice",
  defaultSourceRoot: "/Users/sakshamgoel/Documents/ProjectsInternships/cbse-12-physics-topic-practice",
  sourceRootEnv: "PASTPAPERPREP_CBSE_12_PHYSICS_SOURCE_ROOT",
  sourceCommit: "94393dd",
  toolkitCommit: "9114194",
  sha256: {
    canonicalManifest: "b42c252dcafa251a01fde5355db027502b08c17c3fb550deb7fd8f6b4a97ad13",
    labels: "3909cc8432bef4332aca529d269a046168e34e8c3b897859e4880206f6682196",
    secondarySubtopics: "65ce6871af04a0cf25e4b3cd22da04d7f8e1bbf0520fab90955f0e8acb286c86",
    segmentation: "26a1a584a8ba0b815c307b94f76c7c4120c6453599f51ffc2f17f7fb9d4aee3d",
    heldQuestions: "20754f3e90f83db6468840d46782ea417581457e09c327ea09363098ccc70cbc",
    taxonomy: "7bf0ec4c5a297c2b7b3088f706895e76b5248e55ad670d61c2e7b0aa65a08eac",
    coverageReceipt: "d21c3bf96606b03d9370ecf20fdef0898f346abd2b2e33d9b63126f1183501d7",
    msRowReviews: "dda00c0997b50830dfedaeab59086aba672138961074665de794a43f31fd86e2",
    mcqKeySettlements: "93d2727b99b21890b865fc3ddeb2dffacb0d925388508300856e1c00035e83c5",
    mcqKeyDisputes: "7290aed078a465f87032c8aa9cb21ab4b3867f03c2dbf3b100b9e305dea250f7",
    sourceManifest: "ddded51873fd9f108f2b03d81759b69df4ecf40ee4b16304290a106e2062108d",
    /** SHA-256 over the sorted "<file> <sha256>" lines of every top-level blind-results/*.json file. */
    blindResults: "b9feb88ebdacdb9cf48d99bef30b7e9a00878f67af9ac3204f0e16b33a6df6a9",
    transcriptCorrections: "842514a1d19a2d5003dc6d58545d63469d8ef9b344d2b9389aeaeb87e66a7093",
    reviewCorrections: { "label-audit-2026-11-27.json": "2c14f9762c45ab1dac1a9c3acc58dc3734bd9a01f8beadc93493e62868b5c8b0" },
  },
  /** The CBSE Physics (042) theory paper: 70 marks, 3 hours (curriculum 2025-26 assessment scheme; every set's maximum). */
  paperFacts: { 1: { name: "Physics (Theory)", durationMinutes: 180, totalMarks: 70 } },
  sessions: ["main", "compartment"],
  /** Scheme-notice items (full marks for any option, no option correct): served without a key and never self-marked. */
  excludedFromSelfMarking: [
    "cbse12p-2023-m-112-q13", "cbse12p-2023-m-112-q4", "cbse12p-2023-m-141-q11", "cbse12p-2023-m-142-q4", "cbse12p-2023-m-151-q2", "cbse12p-2023-m-153-q16",
    "cbse12p-2023-m-153-q2", "cbse12p-2024-m-141-q11", "cbse12p-2024-m-142-q12", "cbse12p-2024-m-143-q5", "cbse12p-2024-m-143-q6", "cbse12p-2026-m-151-q9",
    "cbse12p-2026-m-153-q3",
    // v2 (f39f18c): released with the O22 scheme reads; its scheme notice says no option is correct, full credit for attempting.
    "cbse12p-2026-m-131-q2",
  ],
  /** Disputed official keys: CBSE's key with the owner-approved note, never self-marked (mcq-key-disputes.json). */
  disputedKeys: [
    "cbse12p-2023-c-1c3-q17", "cbse12p-2023-m-121-q5", "cbse12p-2023-m-122-q13", "cbse12p-2023-m-123-q15", "cbse12p-2024-c-1s1-q10", "cbse12p-2025-c-1s1-q11",
    // v2 (94393dd): official A, the note gives C (owner rule "No auto-mark, show note"); served instead of held.
    "cbse12p-2026-m-152-q11",
  ],
  /** Keys the scheme prints as two answers ("(A) resistor / (C) capacitor"): either letter scores. */
  twoLetterKeys: { "cbse12p-2025-m-121-q12": ["A", "C"], "cbse12p-2025-m-122-q11": ["A", "C"], "cbse12p-2025-m-123-q10": ["A", "C"] },
  /** Questions whose accessible text is the reviewed fix in transcript-corrections.json, not the blind read. */
  transcriptCorrections: [
    "cbse12p-2024-c-1s1-q24-or", "cbse12p-2024-c-1s3-q12", "cbse12p-2024-m-111-q12", "cbse12p-2024-m-141-q9", "cbse12p-2024-m-151-q12", "cbse12p-2024-m-152-q12",
  ],
  expected: {
    canonical: 2027, aliasesInManifest: 896, held: 254, rows: 1773, servedAliases: 807, sets: 75, topics: 14, subtopics: 43,
    freeRows: 504, multipleChoice: 759, structured: 1014, crops: 4271, years: "2023-2026",
  },
  freeYears: [2023],
  taxonomyNote: "Topics are the curriculum's fourteen chapters in curriculum order, grouped by its nine units; subtopics are its content clauses. One theory paper; no earlier-syllabus topics.",
  aliasNote: "CBSE Class 12 Physics: a question printed again in another set maps to its canonical question, from the source workspace's frozen canonical manifest.",
};

export const BANK = CONFIG.bank;
export const sourceRootPath = (environment = process.env) => builder.sourceRootPath(CONFIG, environment);
export const buildRuntime = (options = {}) => builder.buildRuntime(CONFIG, options);
export const reconstructCandidate = builder.reconstructCandidate;
export const createPrivateIndex = (artifact) => builder.createPrivateIndex(CONFIG, artifact);

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  builder.runCli(CONFIG, path.resolve(import.meta.dirname, "..")).catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
}
