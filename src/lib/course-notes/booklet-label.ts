// Client-safe: the formula booklet's own name for a booklet formula ("Mutually exclusive events"), shown beside it so a
// standalone line keeps the condition the booklet gives it (review errata rule 1).
import type { ItemsFile } from "./types";

/**
 * The label as a student should read it, or undefined when it adds nothing: a data-booklet section name ("Data booklet
 * A.1 Kinematics", IB Physics) or a label that just restates the formula ("PV = nRT", IB Chemistry).
 */
export function displayBookletLabel(raw: string): string | undefined {
  const label = raw
    .replace(/\s*\((?:Extended|Core) list only\)\s*$/i, "")
    .replace(/\.\s*$/, "")
    .replace(/\^2\b/g, "²")
    .trim();
  if (!label || /^data booklet\b/i.test(label)) return undefined;
  // "=" early in the label means it is the formula itself, not a name for it.
  const eq = label.indexOf("=");
  if (eq !== -1 && eq <= 25) return undefined;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

const cache = new WeakMap<ItemsFile, Map<string, string>>();

/** Booklet entry id to its display label, for every entry that has one worth showing. */
export function bookletLabels(items: ItemsFile): Map<string, string> {
  let labels = cache.get(items);
  if (!labels) {
    labels = new Map();
    for (const item of items.items)
      for (const entry of item.booklet) {
        const label = displayBookletLabel(entry.label);
        if (label && !labels.has(entry.id)) labels.set(entry.id, label);
      }
    cache.set(items, labels);
  }
  return labels;
}
