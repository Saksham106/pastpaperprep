/**
 * Owner-readable blueprint for one paper before anything is generated: how the real papers are written, which topics
 * are due, and the planned slots for one set with their real exemplars. Writes Markdown; generates no questions.
 * Usage: npx tsx scripts/predicted-papers/blueprint-report.mts <bankKey> <paper> <set> <out.md> [structureFrom] [frequencyFrom]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { assessmentFor, loadAssessmentStructure } from '../assessment-structure.mjs';
import { bankSource } from '../../src/lib/predicted-papers/bank-source';
import { planSet, profilePapers } from '../../src/lib/predicted-papers/blueprint';
import { pickExemplars } from '../../src/lib/predicted-papers/exemplars';
import { paperReport } from '../../src/lib/predicted-papers/paper-report';
import type { PaperSet } from '../../src/lib/predicted-papers/types';

const [bankKey, paperArg, setArg, outFile, structureArg, frequencyArg] = process.argv.slice(2);
if (!bankKey || !paperArg || !setArg || !outFile) throw new Error('Usage: blueprint-report.mts <bankKey> <paper> <set> <out.md> [structureFrom] [frequencyFrom]');
const paper = Number(paperArg);
const set = setArg as PaperSet;
const structureFrom = Number(structureArg ?? 2025);
const frequencyFrom = Number(frequencyArg ?? 2017);
const source = bankSource(bankKey);
const rows = source.rows();
const official = assessmentFor(loadAssessmentStructure(), { id: `${bankKey}-2027-predicted-${paper}${set}`, bankSlug: source.bankSlug, year: 2027, component: source.officialComponent(paper), route: source.route });
const report = paperReport(rows, paper, structureFrom, frequencyFrom);
const profile = profilePapers(rows, paper, structureFrom, official.maxMarks);
const slots = planSet(rows, profile, set, []);
const pct = (x: number) => `${Math.round(x * 100)}%`;
const timing = new Map(report.subtopics.map(s => [s.subtopic, s]));
/** Drops a bank prefix ("0580-", "ib-") from an id but keeps a leading year. */
const shortId = (id: string) => id.replace(/^(?!(?:19|20)\d\d-)\w+?-/, '');

const CONVENTIONS: Record<string, string> = {
  'cambridge-igcse': 'M1 method, A1 accuracy (depends on M), B1 independent; also SC (special case), oe, FT (follow through), isw, soi, dep, cao; "Maximum n marks if final answer incorrect". The audit calibrates against at least 3 official scheme images per question.',
  'cambridge-a-level': 'M1, A1, B1 plus DM (dependent method), DB, AG (answer given); ft, oe, isw, cao.',
  ib: 'M (method), A (answer, depends on M), R (reasoning), N (answer with no working), AG (answer given); FT.',
};

const lines = [
  `# ${source.subject} Paper ${paper}: blueprint for predicted Set ${set}`,
  '',
  `Built from our tagged bank. Nothing has been generated yet. Duration and marks from the syllabus table: **${official.durationMinutes} min, ${official.maxMarks} marks**, ${source.calculator(paper) ? 'calculator' : 'no calculator'}.`,
  '',
  '## How the real papers are written',
  '',
  `Structure is from the ${report.structurePapers.length} current-syllabus papers (${structureFrom}+). Topic timing is from ${report.frequencyPapers} papers (${frequencyFrom}+), limited to subtopics the current syllabus still sets.`,
  '',
  `- Questions per paper: ${report.questions.min}–${report.questions.max} (median ${report.questions.median})`,
  `- Marks per question: ${report.marksPerQuestion.min}–${report.marksPerQuestion.max} (median ${report.marksPerQuestion.median})`,
  `- Answer parts per question: ${report.partsPerQuestion} on average`,
  `- Questions with a diagram, grid, graph or table: ${pct(report.visualShare)}`,
  `- Command words: ${report.commandWords.slice(0, 8).map(w => `${w.word} ${pct(w.share)}`).join(', ')}`,
  `- Mark-scheme codes: ${CONVENTIONS[source.board] ?? CONVENTIONS['cambridge-igcse']}`,
  '',
  '**Difficulty curve** (marks and parts grow through the paper):',
  '',
  '| Questions | Mean marks | Mean parts | With a visual |',
  '|---|---|---|---|',
  ...report.curve.map(c => `| ${c.band} | ${c.meanMarks} | ${c.meanParts} | ${pct(c.visualShare)} |`),
  '',
  '## Topics',
  '',
  `"Due" = set in at least half of papers since ${frequencyFrom} but missing from the latest series. Older papers were tagged against the previous syllabus's subtopic names, so their rates run lower than the current-syllabus column; the planner uses the current-syllabus rate.`,
  '',
  '| Subtopic | Topic | Papers since ' + frequencyFrom + ' | Current syllabus | Last seen | Due |',
  '|---|---|---|---|---|---|',
  ...report.subtopics.map(s => `| ${s.subtopic} | ${s.topic} | ${pct(s.rate)} | ${pct(s.recentRate)} | ${shortId(s.lastSeen)} | ${s.due ? 'due' : ''} |`),
  '',
  `## Planned Set ${set}: ${slots.length} questions, ${slots.reduce((s, x) => s + x.marks, 0)} marks`,
  '',
  `Marks per position follow the most recent complete paper (${shortId(slots[0].templatePaperId)}); each slot gets a subtopic by frequency, fit to its marks, and the real paper's topic at that position. Each slot is written from at least 10 real questions on its subtopic with their official mark schemes.`,
  '',
  '| Q | Marks | Subtopic | Topic | Due | Real exemplars (first 3 of 10+) |',
  '|---|---|---|---|---|---|',
  ...slots.map(slot => {
    const ex = pickExemplars(rows, slot, paper, source);
    return `| ${slot.position} | ${slot.marks} | ${slot.subtopic} | ${slot.topic} | ${timing.get(slot.subtopic)?.due ? 'due' : ''} | ${ex.slice(0, 3).map(e => shortId(e.id)).join(', ')} (${ex.length}) |`;
  }),
  '',
  '## Then',
  '',
  '1. One new question per slot (new numbers and context), written from its exemplars, with a mark scheme in the board codes above and a worked solution.',
  '2. Checks per question: blind solve by a second model must match the scheme; scheme audit against official schemes; originality against the whole bank; syllabus (subtopic is in the current syllabus) and difficulty (marks and parts match the slot\'s position).',
  '3. Assemble to the blueprint, then a whole-paper examiner review against the template paper.',
  '4. After the May/June 2027 papers are out, score these topic picks against them and adjust the weights.',
  '',
];
mkdirSync(path.dirname(outFile), { recursive: true });
writeFileSync(outFile, lines.join('\n'));
console.log(`${outFile}: ${slots.length} slots, ${report.subtopics.filter(s => s.due).length} due subtopics`);
