/**
 * Build the final paper JSON from a run. Re-runs the gate on the files as they are now (so nothing edited after gating
 * slips through) and refuses unless it passes and validatePaper finds nothing.
 * Copies diagrams next to the JSON (paper-2-set-a.json → paper-2-set-a/qNN.svg).
 * Usage: npx tsx scripts/predicted-papers/assemble.mts <runDir> <bankKey> <outFile> [writerModel solverModel auditModel]
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { bankSource } from '../../src/lib/predicted-papers/bank-source';
import { runGate } from '../../src/lib/predicted-papers/gate';
import { sympyEqual } from './sympy.mjs';
import type { PaperMeta, PredictedPaper, PredictedQuestion, QuestionGate } from '../../src/lib/predicted-papers/types';
import { validatePaper } from '../../src/lib/predicted-papers/validate';

const [runDir, bankKey, outFile, writer = 'opus', solver = 'fable', audit = 'sonnet'] = process.argv.slice(2);
if (!runDir || !bankKey || !outFile) throw new Error('Usage: assemble.mts <runDir> <bankKey> <outFile> [writer solver audit]');
const read = <T,>(file: string) => JSON.parse(readFileSync(path.join(runDir, file), 'utf8')) as T;
const { seed, meta, slots } = read<{ seed: string; meta: PaperMeta; slots: { position: number }[] }>('blueprint.json');
const gate = runGate(runDir, bankSource(bankKey).rows(), sympyEqual);
if (!gate.pass) throw new Error(`Gate fails on the current files: ${gate.questions.filter(q => !q.passed).map(q => q.number).join(', ')}; run gate.mts for details`);

const questions = slots.map(({ position }) => {
  const { diagramSpec: _spec, ...q } = read<PredictedQuestion & { diagramSpec?: unknown }>(`slots/q${String(position).padStart(2, '0')}.json`);
  return q as PredictedQuestion;
});
const gates: Record<number, QuestionGate> = Object.fromEntries(gate.questions.map(g => [g.number, { solveRounds: g.solveRounds, agreed: g.agreed, audit: g.auditRounds > 1 ? 'fixed' : 'pass', originality: g.originality.score, ...(g.manual.length ? { manual: g.manual } : {}) }]));
const paper: PredictedPaper = { meta, questions, receipt: { blueprintSeed: seed, models: { writer, solver, audit }, gates } };
const errors = validatePaper(paper);
if (errors.length) throw new Error(`Paper is invalid:\n${errors.join('\n')}`);

mkdirSync(path.dirname(outFile), { recursive: true });
writeFileSync(outFile, `${JSON.stringify(paper, null, 2)}\n`);
const diagramDir = outFile.replace(/\.json$/, '');
for (const q of questions.filter(x => x.diagram)) {
  const from = path.join(runDir, 'diagrams', q.diagram!);
  if (!existsSync(from)) throw new Error(`Missing diagram ${from}`);
  mkdirSync(diagramDir, { recursive: true });
  copyFileSync(from, path.join(diagramDir, q.diagram!));
}
console.log(`${meta.title}: ${questions.length} questions, ${questions.reduce((s, q) => s + q.marks, 0)}/${meta.maxMarks} marks → ${outFile}`);
