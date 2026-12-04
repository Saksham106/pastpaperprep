import { existsSync } from 'node:fs';
import type { BankRow, BankSource } from './bank-source';
import type { Slot } from './blueprint';

/** A real past question shown to the writer, with absolute crop paths. Never copied into the repo. */
export type Exemplar = { id: string; marks: number; text: string; questionImages: string[]; markschemeImages: string[] };

/** At least `min` (owner: 10) real questions for a slot: same subtopic on the same paper number first, then the same subtopic
 * on the subject's other papers, then the same main topic on the same paper. Closest mark size, then most recent, within each tier.
 * The template question this slot replaces is never shown. */
export function pickExemplars(rows: BankRow[], slot: Slot, paper: number, source: BankSource, min = 10, max = 12): Exemplar[] {
  const replaced = rows.find(r => r.paperId === slot.templatePaperId && r.number === slot.position)?.id;
  const usable = (r: BankRow) => r.id !== replaced && r.questionImages.length > 0 && r.markschemeImages.length > 0
    && [...r.questionImages, ...r.markschemeImages].every(img => existsSync(source.cropPath(img)));
  const ordered = (filter: (r: BankRow) => boolean) => rows.filter(filter)
    .sort((x, y) => Math.abs(x.marks - slot.marks) - Math.abs(y.marks - slot.marks) || y.year - x.year || x.id.localeCompare(y.id));
  const tiers = [
    ordered(r => r.subtopic === slot.subtopic && r.paper === paper),
    ordered(r => r.subtopic === slot.subtopic && r.paper !== paper && source.papers.includes(r.paper)),
    ordered(r => r.subtopic === slot.subtopic && !source.papers.includes(r.paper)),
    ordered(r => r.topic === slot.topic && r.subtopic !== slot.subtopic && r.paper === paper),
  ];
  const picked: BankRow[] = [];
  const seen = new Set<string>();
  for (const tier of tiers) {
    for (const row of tier) {
      if (picked.length >= max) break;
      if (seen.has(row.id) || !usable(row)) continue;
      seen.add(row.id); picked.push(row);
    }
    if (picked.length >= min) break;
  }
  if (picked.length < min) throw new Error(`Only ${picked.length} exemplars for Q${slot.position} (${slot.subtopic})`);
  return picked.map(r => ({ id: r.id, marks: r.marks, text: r.text, questionImages: r.questionImages.map(source.cropPath), markschemeImages: r.markschemeImages.map(source.cropPath) }));
}
