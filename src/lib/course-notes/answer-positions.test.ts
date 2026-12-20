// Multiple-choice keys must not sit in one position. The renderer shows options in authored order (no shuffle, so a
// check never reorders on rerender), and writers tend to put the key first: before this test, "always pick the first
// option" scored 95% in IB Psychology. Rebalance authored options with the key attached
// (`scripts/notes/balance-keys.mjs`, added with the IB ESS notes), then drop the course from PENDING.
import { describe, expect, it } from "vitest";
import { COURSES } from "./course";

/** No option position may hold more than this share of a course's keys (4 options: 25% each when even). */
const MAX_SHARE = 0.4;

/** Live courses written before this check, with keys bunched in one position (mostly first; 0606 second). Remove each one once it is rebalanced. */
const PENDING = new Set([
  "ib-biology",
  "ib-business-management",
  "ib-chemistry",
  "ib-computer-science",
  "ib-economics",
  "ib-math-aa",
  "ib-math-ai",
  "ib-physics",
  "igcse-additional-maths-0606",
  "igcse-biology-0610",
  "igcse-chemistry-0620",
  "igcse-computer-science-0478",
  "igcse-coordinated-sciences-0654",
  "igcse-economics-0455",
  "igcse-maths-0580",
  "igcse-physics-0625",
]);

type Option = { correct?: boolean };
const keyPositions = (node: unknown, out: number[] = []): number[] => {
  if (Array.isArray(node)) node.forEach((child) => keyPositions(child, out));
  else if (node && typeof node === "object") {
    const options = (node as { options?: unknown }).options;
    if (Array.isArray(options) && options.length >= 3 && options.every((option) => option && typeof option === "object" && "correct" in option)) {
      out.push((options as Option[]).findIndex((option) => option.correct));
    }
    Object.values(node).forEach((child) => keyPositions(child, out));
  }
  return out;
};

const largestShare = (positions: number[]) => {
  const counts = new Map<number, number>();
  for (const position of positions) counts.set(position, (counts.get(position) ?? 0) + 1);
  return Math.max(...counts.values()) / positions.length;
};

describe("multiple-choice key positions", () => {
  for (const course of COURSES) {
    const positions = keyPositions(course.lessons);
    if (positions.length === 0) continue;
    if (PENDING.has(course.slug)) {
      it(`${course.slug} is still pending a rebalance (remove it from PENDING once balanced)`, () => {
        expect(largestShare(positions)).toBeGreaterThan(MAX_SHARE);
      });
    } else {
      it(`${course.slug} spreads its keys over the option positions`, () => {
        expect(positions.every((position) => position >= 0)).toBe(true);
        expect(largestShare(positions)).toBeLessThanOrEqual(MAX_SHARE);
      });
    }
  }
});
