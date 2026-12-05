/**
 * Write audit/qNN.request.json with the slot's slotId; the auditor copies it into audit/qNN.json so the gate can tell
 * whether the slot changed after the audit.
 * Usage: npx tsx scripts/predicted-papers/audit-requests.mts <runDir> [qNN,...]
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { slotStamp } from '../../src/lib/predicted-papers/stamps';

const [runDir, only] = process.argv.slice(2);
if (!runDir) throw new Error('Usage: audit-requests.mts <runDir> [qNN,...]');
const wanted = only ? new Set(only.split(',')) : null;
mkdirSync(path.join(runDir, 'audit'), { recursive: true });
let count = 0;
for (const file of readdirSync(path.join(runDir, 'slots')).filter(f => /^q\d\d\.json$/.test(f)).sort()) {
  const nn = file.slice(0, 3);
  if (wanted && !wanted.has(nn)) continue;
  writeFileSync(path.join(runDir, 'audit', `${nn}.request.json`), `${JSON.stringify({ slotId: slotStamp(readFileSync(path.join(runDir, 'slots', file), 'utf8')) })}\n`);
  count += 1;
}
console.log(`${count} audit requests written`);
