#!/usr/bin/env node
/**
 * Build the CBSE Class 12 Economics (030) candidate runtime from the pinned source workspace
 * (cbse-12-economics-topic-practice, commit edef432, built with ../ppp-ingestion-toolkit cadbc9f; every gate passes, no
 * waivers; coverage receipt PASS). Every input is SHA-256 pinned; any drift fails closed. The checks and the output shape
 * live in scripts/cbse-runtime-builder.mjs (shared by every CBSE bank); this file pins the source and holds the bank's
 * decisions.
 *
 * Class 12 Economics specifics:
 *   - One 80-mark, 3-hour paper in two compulsory curriculum parts: Macroeconomics (chapters 1-5) and Indian Economic
 *     Development (chapters 6-13); the app's part tabs follow each question's chapter, not its printed section (2025 Set
 *     58/7/1 Q17 is an IED question printed in Section A, confirmed by the Economics session 2026-11-29).
 *   - 2023-2026 main and compartment, 75 sets (all official). Visually-impaired replacement questions are excluded in the
 *     source and never served. 6 questions held in the source.
 *   - Settled keys where the scheme read was missing or wrong; three multi-letter keys; one scheme-notice item.
 *
 *   node scripts/generate-cbse-12-economics-runtime.mjs          write the outputs (a finalized runtime is never overwritten)
 *   node scripts/generate-cbse-12-economics-runtime.mjs --check  rebuild and compare with the committed outputs
 */
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as builder from "./cbse-runtime-builder.mjs";

export const CONFIG = {
  bank: "cbse-12-economics",
  code: "cbse12e",
  label: "CBSE Class 12 Economics",
  subject: "Economics",
  course: "CBSE Class 12 Economics (030)",
  sourceRepository: "cbse-12-economics-topic-practice",
  defaultSourceRoot: "/Users/sakshamgoel/Documents/ProjectsInternships/cbse-12-economics-topic-practice",
  sourceRootEnv: "PASTPAPERPREP_CBSE_12_ECONOMICS_SOURCE_ROOT",
  sourceCommit: "edef432",
  toolkitCommit: "cadbc9f",
  sha256: {
    canonicalManifest: "373216a37050383e3acfd5865b7713fd6f697915b0e6271c36ce6ecfecc3e823",
    labels: "d46d57f61a9267c27e76aa639fe0b6847bc9108665b5099d1a7f647633a898d3",
    secondarySubtopics: "2916c43ebde14608add9c98df4e68ee3967f1fc1ddeeab9c351e5393d0b71624",
    segmentation: "4d43ddc97fc7efe077f301ee68930b277f5cd841b6d4848793539025c4ed76ae",
    heldQuestions: "95a343c40c6ee71ba5e8cf31a7fe839963c8c1eae7d27295deb17376366665e4",
    taxonomy: "c3d07195afe57eefb56f729058b020b423da4f18fe75712f4744eebb7b1a838d",
    coverageReceipt: "6fe9c41f91a30fd8e970f916ba8defc9e8b19bb0cf12c11caa81b3e0186b55d1",
    msRowReviews: "0ef815feb2636beed84051ebc20ec09b2cbbc75cf8741aa8b7f63d31f4809526",
    mcqKeySettlements: "f50a4fe11324303a87faa437e69355da3f8ccc3d39d0b30c25acdcdb81ff7c55",
    sourceManifest: "da3ab2438fb932f235091e219892049ab6bc9c435fa98f26a3143db6f884c3fd",
    /** SHA-256 over the sorted "<file> <sha256>" lines of every top-level blind-results/*.json file. */
    blindResults: "7feedb7321246a521372162c508e3cd4a8537eba00c06b796797af1a091a62f0",
  },
  /** The CBSE Economics (030) paper: 80 marks, 3 hours (every set's maximum). */
  paperFacts: { 1: { name: "Economics", durationMinutes: 180, totalMarks: 80 } },
  sessions: ["main", "compartment"],
  /** Scheme-notice item (full marks for any attempt / every option): served without a key and never self-marked. */
  excludedFromSelfMarking: ["cbse12e-2024-m-131-q19"],
  /** Multi-letter keys, settled or printed by the scheme as several answers: any listed letter scores. */
  twoLetterKeys: { "cbse12e-2023-m-141-q7": ["C", "D"], "cbse12e-2024-m-151-q9": ["B", "C"], "cbse12e-2025-m-171-q18": ["B", "C", "D"] },
  expected: {
    canonical: 1444, aliasesInManifest: 1651, held: 6, rows: 1438, servedAliases: 1647, sets: 75, topics: 13, subtopics: 41,
    freeRows: 391, multipleChoice: 571, structured: 867, crops: 3218, years: "2023-2026",
  },
  freeYears: [2023],
  taxonomyNote: "Topics are the curriculum's thirteen chapters in curriculum order, grouped by its two parts (Macroeconomics, Indian Economic Development); subtopics are its content clauses. One paper.",
  aliasNote: "CBSE Class 12 Economics: a question printed again in another set maps to its canonical question, from the source workspace's frozen canonical manifest.",
};

export const BANK = CONFIG.bank;
export const sourceRootPath = (environment = process.env) => builder.sourceRootPath(CONFIG, environment);
export const buildRuntime = (options = {}) => builder.buildRuntime(CONFIG, options);
export const reconstructCandidate = builder.reconstructCandidate;
export const createPrivateIndex = (artifact) => builder.createPrivateIndex(CONFIG, artifact);

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  builder.runCli(CONFIG, path.resolve(import.meta.dirname, "..")).catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
}
