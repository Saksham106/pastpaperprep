import { existsSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { bankSource, type BankRow } from './bank-source';
import { planSet, profilePapers, type Slot } from './blueprint';
import { pickExemplars } from './exemplars';

const source = bankSource('igcse-maths-0580');
const cropsHere = existsSync(source.cropPath('questions'));

// A skipped describe still runs its body while collecting, so the crop-dependent setup runs lazily inside the tests:
// CI has the bank data but not the owner's source crops (sibling ingestion folder), and must skip, not fail.
let built: { rows: BankRow[]; picks: { slot: Slot; exemplars: ReturnType<typeof pickExemplars> }[] } | undefined;
function setup() {
  if (!built) {
    const rows = source.rows();
    const slots = planSet(rows, profilePapers(rows, 2, 2025, 100), 'A', []);
    built = { rows, picks: slots.map(slot => ({ slot, exemplars: pickExemplars(rows, slot, 2, source) })) };
  }
  return built;
}

describe.skipIf(!existsSync(source.dataFile) || !cropsHere)('0580 Paper 2 exemplars', () => {
  test('every slot gets at least 10 exemplars, all with crops on disk', () => {
    const { picks } = setup();
    for (const { slot, exemplars } of picks) {
      expect(exemplars.length, `Q${slot.position}`).toBeGreaterThanOrEqual(10);
      for (const e of exemplars) {
        expect(e.questionImages.length).toBeGreaterThan(0);
        expect(e.markschemeImages.length).toBeGreaterThan(0);
        for (const file of [...e.questionImages, ...e.markschemeImages]) expect(existsSync(file), file).toBe(true);
      }
    }
  });

  test('same-subtopic questions from the same paper number come first', () => {
    const { rows, picks } = setup();
    for (const { slot, exemplars } of picks) {
      const rank = exemplars.map(e => { const r = rows.find(x => x.id === e.id)!; return r.subtopic === slot.subtopic && r.paper === 2 ? 0 : 1; });
      expect(rank).toEqual([...rank].sort());
    }
  });

  test('never shows the writer the template question it replaces', () => {
    const { rows, picks } = setup();
    for (const { slot, exemplars } of picks) {
      const replaced = rows.find(r => r.paperId === slot.templatePaperId && r.number === slot.position)!;
      expect(exemplars.map(e => e.id)).not.toContain(replaced.id);
    }
  });
});
