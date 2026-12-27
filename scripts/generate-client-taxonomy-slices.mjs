#!/usr/bin/env node
// The bank explorer only needs labels from large taxonomy artifacts. Shipping the full
// files put classification ledgers in every page's JS, so the browser imports these slices.
// A slice keeps every entry, in source order, and drops only fields its readers never use.
// src/lib/client-taxonomy-slices.test.ts fails when a slice drifts from its source.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** Only what igcse-0610-official.mjs reads: era, topic titles, subtopic id and title. */
export function project0610Eras(taxonomy) {
  return {
    eras: taxonomy.eras.map((era) => ({
      era: era.era,
      topics: era.topics.map((topic) => ({
        title: topic.title,
        subtopics: topic.subtopics.map((section) => ({ id: section.id, title: section.title })),
      })),
    })),
  };
}

/** Topic labels, all taxonomy-router.ts reads from the 0455 tree (its sections come from the official 2026 file). */
export function projectStudentTopicLabels(taxonomy) {
  return { student_topics: taxonomy.student_topics.map((topic) => ({ label: topic.label })) };
}

/** Topic and section labels: what taxonomy-router.ts reads from a one-bank tree. */
export function projectTopicLabels(taxonomy) {
  return {
    topics: taxonomy.topics.map((topic) => ({
      label: topic.label,
      sections: topic.sections.map((section) => ({ label: section.label })),
    })),
  };
}

/** The same, plus each section's banks, for a tree HL and SL share. */
export function projectSharedTopicLabels(taxonomy) {
  return {
    topics: taxonomy.topics.map((topic) => ({
      label: topic.label,
      sections: topic.sections.map((section) => ({ label: section.label, banks: section.banks })),
    })),
  };
}

/** Group names and their topics: what taxonomy-router.ts reads from the IB Biology tree. */
export function projectBiologyGroups(taxonomy) {
  return {
    curatedGroups: taxonomy.curatedGroups.map((group) => ({ studentFacingName: group.studentFacingName, parentTopic: group.parentTopic })),
  };
}

/** Bank and labels of each reviewed tag: what earlier-syllabus.ts reads. */
export function projectBankLabels(tags) {
  return { rows: tags.rows.map((row) => ({ bank: row.bank, labels: row.labels })) };
}

/**
 * Every slice: the full file, the slice the browser imports, and the fields it keeps. The AA tree and the 0606 numbered
 * sections have none: taxonomy.ts and maths-picker.ts still ship the full files, so a slice would add bytes.
 */
export const CLIENT_SLICES = [
  { source: "src/data/classification/igcse-biology-0610-official-taxonomy-v2.json", slice: "src/data/client/biology-0610-eras.json", project: project0610Eras },
  { source: "src/data/igcse-economics-0455-taxonomy.json", slice: "src/data/client/economics-0455-topics.json", project: projectStudentTopicLabels },
  { source: "src/data/igcse-computer-science-0478-taxonomy.json", slice: "src/data/client/computer-science-0478-topics.json", project: projectTopicLabels },
  { source: "src/data/ib-computer-science-taxonomy.json", slice: "src/data/client/ib-computer-science-topics.json", project: projectSharedTopicLabels },
  { source: "src/data/ib-business-management-taxonomy.json", slice: "src/data/client/ib-business-management-topics.json", project: projectSharedTopicLabels },
  { source: "src/data/ib-psychology-taxonomy.json", slice: "src/data/client/ib-psychology-topics.json", project: projectSharedTopicLabels },
  { source: "src/data/ib-history-taxonomy.json", slice: "src/data/client/ib-history-topics.json", project: projectSharedTopicLabels },
  { source: "src/data/ib-ess-taxonomy.json", slice: "src/data/client/ib-ess-topics.json", project: projectSharedTopicLabels },
  { source: "src/data/ib-biology-official-subtopics/taxonomy.json", slice: "src/data/client/ib-biology-groups.json", project: projectBiologyGroups },
  { source: "src/data/current-syllabus-tags/bank-labels.json", slice: "src/data/client/current-syllabus-bank-labels.json", project: projectBankLabels },
];

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = join(import.meta.dirname, "..");
  await mkdir(join(root, "src/data/client"), { recursive: true });
  for (const { source, slice, project } of CLIENT_SLICES) {
    const full = JSON.parse(await readFile(join(root, source), "utf8"));
    await writeFile(join(root, slice), `${JSON.stringify(project(full), null, 1)}\n`);
  }
}
