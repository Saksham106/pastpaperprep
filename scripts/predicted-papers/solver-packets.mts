/**
 * Write blind solver packets to packets/ (kept apart from solve/, which holds earlier answers): question text and diagram only,
 * never the scheme, answers or worked solution. Each packet carries a packetId (questionStamp) that the solver copies into its answers.
 * Usage: npx tsx scripts/predicted-papers/solver-packets.mts <runDir> [qNN,qNN,...]
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { toSolverPacket } from '../../src/lib/predicted-papers/compare';
import { questionStamp } from '../../src/lib/predicted-papers/stamps';
import type { PaperMeta, PredictedQuestion } from '../../src/lib/predicted-papers/types';

const [runDir, only] = process.argv.slice(2);
if (!runDir) throw new Error('Usage: solver-packets.mts <runDir> [qNN,...]');
const { meta } = JSON.parse(readFileSync(path.join(runDir, 'blueprint.json'), 'utf8')) as { meta: PaperMeta };
const wanted = only ? new Set(only.split(',')) : null;
mkdirSync(path.join(runDir, 'packets'), { recursive: true });
mkdirSync(path.join(runDir, 'solve'), { recursive: true });

let count = 0;
for (const file of readdirSync(path.join(runDir, 'slots')).filter(f => /^q\d\d\.json$/.test(f)).sort()) {
  const nn = file.slice(0, 3);
  if (wanted && !wanted.has(nn)) continue;
  const question = JSON.parse(readFileSync(path.join(runDir, 'slots', file), 'utf8')) as PredictedQuestion;
  const png = path.join(runDir, 'diagrams', `${nn}.png`);
  const hasPng = existsSync(png);
  const packet = { ...toSolverPacket(question, hasPng ? png : null, meta.calculator), packetId: questionStamp(question, hasPng ? readFileSync(png) : null) };
  writeFileSync(path.join(runDir, 'packets', `${nn}.json`), `${JSON.stringify(packet, null, 2)}\n`);
  count += 1;
}
console.log(`${count} solver packets written`);
