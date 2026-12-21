// Multiple-choice keys are spread across option positions in every course, so a student who always taps
// the same position scores no better than chance. Writers list the key first, and the page renders options
// in authored order, so `scripts/notes/balance-keys.mjs --course <slug>` fixes the order in the lesson JSON.
import { describe, expect, it } from "vitest";
import { COURSES } from "./course";

type Check = { id: string; options: { correct: boolean }[] };

function checksOf(node: unknown, out: Check[] = []): Check[] {
  if (Array.isArray(node)) for (const child of node) checksOf(child, out);
  else if (node && typeof node === "object") {
    const record = node as Record<string, unknown>;
    if (record.type === "check" && Array.isArray(record.options)) out.push(record as unknown as Check);
    for (const value of Object.values(record)) checksOf(value, out);
  }
  return out;
}

describe("multiple-choice key positions", () => {
  for (const course of COURSES) {
    it(`${course.slug}: every position holds a fair share of the keys`, () => {
      const checks = checksOf(course.lessons);
      if (checks.length === 0) return;
      const byCount = new Map<number, Check[]>();
      for (const check of checks) byCount.set(check.options.length, [...(byCount.get(check.options.length) ?? []), check]);
      for (const [n, group] of byCount) {
        // Too few checks of this size to judge a spread (a handful of two-option checks).
        if (group.length < n * 5) continue;
        const fair = group.length / n;
        for (let position = 0; position < n; position++) {
          const count = group.filter((check) => check.options[position]?.correct).length;
          expect(count, `${n}-option checks, key at position ${position + 1}: ${count} of ${group.length}`).toBeGreaterThanOrEqual(fair * 0.75);
          expect(count, `${n}-option checks, key at position ${position + 1}: ${count} of ${group.length}`).toBeLessThanOrEqual(fair * 1.25);
        }
      }
      // Always tapping the first option scores about a quarter, not nearly everything.
      expect(checks.filter((check) => check.options[0]?.correct).length / checks.length).toBeLessThan(0.4);
    });
  }
});
