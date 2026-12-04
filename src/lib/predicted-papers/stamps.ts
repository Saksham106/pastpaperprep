import { createHash } from 'node:crypto';
import type { PredictedQuestion } from './types';

/** Short content hashes that tie each check to exactly what it checked, so an edit after a check makes it stale. */
const sha = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex').slice(0, 16);

/** What the blind solver saw: the wording and marks of the question and the diagram image (not the scheme or solution). */
export function questionStamp(q: Pick<PredictedQuestion, 'stem' | 'parts'>, diagramPng: Uint8Array | null): string {
  const wording = JSON.stringify({ stem: q.stem, parts: q.parts.map(({ label, text, marks }) => ({ label, text, marks })) });
  return sha(wording + (diagramPng ? sha(diagramPng) : ''));
}

/** What the auditor read: the whole slot file (question, answers, scheme, worked solution, diagram spec). */
export const slotStamp = (slotFileText: string) => sha(slotFileText);
