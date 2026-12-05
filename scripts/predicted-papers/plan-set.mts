/**
 * Plan one predicted paper set: blueprint (slots) plus exemplars per slot, written into a run folder outside Git.
 * Usage: npx tsx scripts/predicted-papers/plan-set.mts <bankKey> <paper> <A|B|C> <runDir> [minYear]
 * Earlier sets of the same paper are read from sibling run folders named in PRIOR_RUNS (comma-separated) so sets differ.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { assessmentFor, loadAssessmentStructure } from '../assessment-structure.mjs';
import { bankSource } from '../../src/lib/predicted-papers/bank-source';
import { planSet, profilePapers, type Slot } from '../../src/lib/predicted-papers/blueprint';
import { pickExemplars } from '../../src/lib/predicted-papers/exemplars';
import type { PaperMeta, PaperSet } from '../../src/lib/predicted-papers/types';

const [bankKey, paperArg, setArg, runDir, minYearArg] = process.argv.slice(2);
if (!bankKey || !paperArg || !setArg || !runDir) throw new Error('Usage: plan-set.mts <bankKey> <paper> <A|B|C> <runDir> [minYear]');
const paper = Number(paperArg);
const set = setArg as PaperSet;
const source = bankSource(bankKey);
const rows = source.rows();

// The syllabus table decides duration and marks; the first variant (e.g. 22) stands for the paper number.
const component = source.officialComponent(paper);
const official = assessmentFor(loadAssessmentStructure(), { id: `${bankKey}-2027-predicted-${paper}${set}`, bankSlug: source.bankSlug, year: 2027, component, route: source.route });
if (official.durationMinutes === null) throw new Error('Predicted papers need a per-paper duration');
const minYear = Number(minYearArg ?? 2025);
const profile = profilePapers(rows, paper, minYear, official.maxMarks);
const prior: Slot[][] = (process.env.PRIOR_RUNS ?? '').split(',').filter(Boolean)
  .map(dir => (JSON.parse(readFileSync(path.join(dir, 'blueprint.json'), 'utf8')) as { slots: Slot[] }).slots);
const slots = planSet(rows, profile, set, prior);

const meta: PaperMeta = {
  bankSlug: source.bankSlug, board: source.board, subject: source.subject, paper, component, route: source.route, set,
  session: source.board === 'ib' ? 'May 2027' : 'May/June 2027', durationMinutes: official.durationMinutes, maxMarks: official.maxMarks,
  calculator: source.calculator(paper), title: `${source.subject} predicted Paper ${paper}${source.route && !source.subject.endsWith(source.route) ? ` (${source.route})` : ''} Set ${set}`,
};

mkdirSync(path.join(runDir, 'slots'), { recursive: true });
writeFileSync(path.join(runDir, 'blueprint.json'), `${JSON.stringify({ seed: `${bankKey}:${paper}:${set}:${slots[0].templatePaperId}`, meta, profile, slots }, null, 2)}\n`);
for (const slot of slots) {
  const nn = String(slot.position).padStart(2, '0');
  writeFileSync(path.join(runDir, 'slots', `q${nn}.slot.json`), `${JSON.stringify({ ...slot, paper: meta.title, calculator: meta.calculator, board: meta.board }, null, 2)}\n`);
  writeFileSync(path.join(runDir, 'slots', `q${nn}.exemplars.json`), `${JSON.stringify(pickExemplars(rows, slot, paper, source), null, 2)}\n`);
}
console.log(`${meta.title}: ${slots.length} slots, ${slots.reduce((s, x) => s + x.marks, 0)}/${meta.maxMarks} marks, ${meta.durationMinutes} min, template ${slots[0].templatePaperId}`);
