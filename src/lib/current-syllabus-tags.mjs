// Reviewed current-syllabus tags for older-syllabus questions, so course-notes Practise links reach them.
// Each bank keeps its own data shape; these files only add to it (the bank JSON and its seals stay untouched):
// - AA (ib-sl / ib-hl): `officialItems` for pre-2021 Mathematics SL/HL rows (the AA overlay covers only current-course rows).
// - IGCSE Physics 0625: current section codes for 2020–2022 rows whose old label names no current section.
// - IB Physics, IB Economics, IB Computer Science: current bank subtopic labels (and their bank topics) added to a row.
// - IGCSE Economics 0455: the same, for 2019 (2017–2019 syllabus) rows and rows on content the 2027 syllabus moved;
//   receipts in research/course-notes-0455/tagging (two blind passes + adjudication).
// Read by src/lib/questions.ts, scripts/generate-bank-index.mjs and src/lib/igcse-0625-projection.mjs; checked by
// src/lib/current-syllabus-tags.test.ts. Receipts: docs/audits/2026-12-09-notes-practice-tagging/.
import aaTags from "../data/current-syllabus-tags/ib-math-aa.json" with { type: "json" };
import physics0625Tags from "../data/current-syllabus-tags/igcse-physics-0625.json" with { type: "json" };
import labelTags from "../data/current-syllabus-tags/bank-labels.json" with { type: "json" };

const AA_BANK_LEVEL = { "ib-sl": "SL", "ib-hl": "HL" };
const aaByKey = new Map(aaTags.rows.map((row) => [`${row.level}:${row.id}`, row]));
const codes0625 = new Map(physics0625Tags.rows.map((row) => [row.id, row]));
const labelsByKey = new Map(labelTags.rows.map((row) => [`${row.bank}:${row.id}`, row]));

export const CURRENT_SYLLABUS_TAG_FILES = Object.freeze({ aa: aaTags, physics0625: physics0625Tags, labels: labelTags });

/**
 * Current AA syllabus items for an older-syllabus AA bank row, or undefined.
 * @param {string | undefined} bank @param {string} id @returns {string[] | undefined}
 */
export function legacyAaItems(bank, id) {
  const level = AA_BANK_LEVEL[bank ?? ""];
  return level ? aaByKey.get(`${level}:${id}`)?.officialItems : undefined;
}

/**
 * Reviewed current section codes for a 2020–2022 IGCSE Physics row, or undefined.
 * @param {string | undefined} id @returns {{ codes: string[], labels?: string[] } | undefined}
 */
export function legacy0625Tags(id) {
  return id ? codes0625.get(id) : undefined;
}

/**
 * Current bank subtopic labels (and their bank topics) to add to a row, or undefined.
 * @param {string | undefined} bank @param {string} id @returns {{ labels: string[], topics: string[] } | undefined}
 */
export function currentLabelTags(bank, id) {
  return bank ? labelsByKey.get(`${bank}:${id}`) : undefined;
}
