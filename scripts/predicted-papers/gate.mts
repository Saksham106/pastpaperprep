/**
 * Gate a run: blind solve agrees with the scheme, audit passed, question original, marks fit the slot. Writes gate.json; exits 1 on any failure.
 * Usage: npx tsx scripts/predicted-papers/gate.mts <runDir> <bankKey>
 */
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { bankSource } from '../../src/lib/predicted-papers/bank-source';
import { runGate } from '../../src/lib/predicted-papers/gate';

const [runDir, bankKey] = process.argv.slice(2);
if (!runDir || !bankKey) throw new Error('Usage: gate.mts <runDir> <bankKey>');
const PYTHON = process.env.PP_PYTHON ?? '/tmp/venv-pp/bin/python';
const script = path.join(import.meta.dirname, 'sympy_equal.py');
const sympyEqual = (a: string, b: string) => spawnSync(PYTHON, ['-I', script, a, b], { encoding: 'utf8' }).stdout.trim() === 'true';

const report = runGate(runDir, bankSource(bankKey).rows(), sympyEqual);
writeFileSync(path.join(runDir, 'gate.json'), `${JSON.stringify(report, null, 2)}\n`);
for (const q of report.questions) {
  const flags = [q.agreed ? '' : `disagree ${JSON.stringify(q.disagreements)}`, q.audit === 'pass' ? '' : `audit ${q.audit}`, ...q.problems].filter(Boolean);
  console.log(`q${String(q.number).padStart(2, '0')} ${q.passed ? 'PASS' : 'FAIL'} solve r${q.solveRounds} audit r${q.auditRounds} orig ${q.originality.score}${flags.length ? ` — ${flags.join('; ')}` : ''}`);
}
console.log(report.pass ? 'GATE PASS' : 'GATE FAIL');
process.exit(report.pass ? 0 : 1);
