import type { Board, PredictedPaper } from './types';

/** Mark codes each board's mark schemes use. Bare letters (B, M, A) always carry a digit. */
const BOARD_CODES: Record<Board, ReadonlySet<string>> = {
  'cambridge-igcse': new Set(['B', 'M', 'A', 'SC']),
  'cambridge-a-level': new Set(['B', 'M', 'A', 'DM', 'DB', 'SC', 'AG']),
  ib: new Set(['M', 'A', 'R', 'N', 'AG']),
};
const CODE = /\b(SC|DM|DB|B|M|A|R|N)\d\b|\b(AG)\b/g;

/** Codes in a cell as [family, token], e.g. ['R', 'R1'] or ['AG', 'AG']. */
function codesIn(text: string): [string, string][] {
  return [...text.matchAll(CODE)].map(m => [m[1] ?? m[2], m[0]]);
}

/** Structural checks on a predicted paper. Returns human-readable errors; empty means valid. */
export function validatePaper(paper: PredictedPaper): string[] {
  const errors: string[] = [];
  const { meta, questions } = paper;
  const allowed = BOARD_CODES[meta.board];

  if (questions.some((q, i) => q.number !== i + 1)) errors.push('question numbers must run 1..n in order');

  let total = 0;
  for (const q of questions) {
    total += q.marks;
    const partSum = q.parts.reduce((s, p) => s + p.marks, 0);
    if (partSum !== q.marks) errors.push(`Q${q.number}: parts ${partSum} != question ${q.marks}`);
    if (q.parts.length === 0) errors.push(`Q${q.number}: no parts`);
    if (!q.workedSolution.trim()) errors.push(`Q${q.number}: no worked solution`);

    for (const part of q.parts) {
      const name = part.label ? `Q${q.number}(${part.label})` : `Q${q.number}`;
      const scheme = q.markScheme.filter(r => r.part === part.label).reduce((s, r) => s + r.marks, 0);
      if (scheme !== part.marks) errors.push(`${name}: scheme ${scheme} != ${part.marks}`);
      const a = part.answer;
      if (!meta.calculator && a.kind === 'number' && (a.sf !== undefined || a.dp !== undefined) && !a.exact) {
        errors.push(`${name}: rounded decimal answer needs a calculator; give an exact form`);
      }
    }
    const strayParts = q.markScheme.filter(r => !q.parts.some(p => p.label === r.part)).map(r => r.part);
    if (strayParts.length) errors.push(`Q${q.number}: scheme rows for unknown parts ${strayParts.join(', ')}`);

    const bad = new Set(q.markScheme.flatMap(r => codesIn(`${r.answer} ${r.guidance}`)).filter(([family]) => !allowed.has(family)).map(([, token]) => token));
    for (const token of bad) errors.push(`Q${q.number}: code ${token} not used by ${meta.board}`);
  }
  if (total !== meta.maxMarks) errors.push(`total ${total} != ${meta.maxMarks}`);
  return errors;
}
