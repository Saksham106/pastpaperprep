/**
 * Draw each question's diagram from its spec: diagrams/qNN.svg (for the paper) and diagrams/qNN.png (for the blind solver).
 * Usage: npx tsx scripts/predicted-papers/render-diagrams.mts <runDir>
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { renderDiagram } from '../../src/lib/predicted-papers/diagram';
import type { DiagramSpec } from '../../src/lib/predicted-papers/diagram-spec';
import type { PredictedQuestion } from '../../src/lib/predicted-papers/types';

const [runDir] = process.argv.slice(2);
if (!runDir) throw new Error('Usage: render-diagrams.mts <runDir>');
const slots = path.join(runDir, 'slots');
const out = path.join(runDir, 'diagrams');
mkdirSync(out, { recursive: true });

let drawn = 0;
for (const file of readdirSync(slots).filter(f => /^q\d\d\.json$/.test(f)).sort()) {
  const nn = file.slice(0, 3);
  const question = JSON.parse(readFileSync(path.join(slots, file), 'utf8')) as PredictedQuestion & { diagramSpec?: DiagramSpec | null };
  const next = question.diagramSpec ? `${nn}.svg` : null;
  if (question.diagramSpec) {
    const svg = renderDiagram(question.diagramSpec);
    writeFileSync(path.join(out, `${nn}.svg`), svg);
    await sharp(Buffer.from(svg), { density: 192 }).png().toFile(path.join(out, `${nn}.png`));
    drawn += 1;
  }
  if (question.diagram !== next) writeFileSync(path.join(slots, file), `${JSON.stringify({ ...question, diagram: next }, null, 2)}\n`);
}
console.log(`${drawn} diagrams drawn`);
