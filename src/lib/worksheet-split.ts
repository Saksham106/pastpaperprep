import { MAX_PDF_QUESTIONS } from "@/lib/export-limits";

/** Questions one saved set (and its PDF) can hold; the worksheets API enforces the same number. */
export const MAX_SET_QUESTIONS = MAX_PDF_QUESTIONS;
const MAX_TITLE = 80;

/**
 * Splits a selection that is too big for one set into the fewest sets that fit, as evenly as
 * possible and in the order picked: 87 questions become 44 + 43, never 50 + 37.
 */
export function splitIntoSets<T>(items: readonly T[], max = MAX_SET_QUESTIONS): T[][] {
  if (!items.length) return [];
  const count = Math.ceil(items.length / max);
  const base = Math.floor(items.length / count);
  const extra = items.length % count;
  const parts: T[][] = [];
  let start = 0;
  for (let index = 0; index < count; index += 1) {
    const size = base + (index < extra ? 1 : 0);
    parts.push(items.slice(start, start + size));
    start += size;
  }
  return parts;
}

/** "Algebra revision (2 of 3)", shortening the name so the whole title stays within 80 characters. */
export function setPartTitle(name: string, part: number, count: number): string {
  const suffix = ` (${part} of ${count})`;
  return `${name.trim().slice(0, MAX_TITLE - suffix.length).trimEnd()}${suffix}`;
}

/** "44 and 43", "34, 33 and 33". */
export function partSizesInWords(parts: readonly (readonly unknown[])[]): string {
  const sizes = parts.map((part) => String(part.length));
  return sizes.length < 2 ? sizes.join("") : `${sizes.slice(0, -1).join(", ")} and ${sizes.at(-1)}`;
}
