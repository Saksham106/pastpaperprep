import { describe, expect, it } from "vitest";
import { splitByTime } from "./split-by-time";

const paths = Array.from({ length: 101 }, (_, i) => `src/file-${i}.test.ts`);
const seconds = { "src/file-3.test.ts": 60, "src/file-50.test.ts": 40, "src/file-99.test.ts": 40, "src/deleted.test.ts": 500 };

describe("CI test shards", () => {
  it.each([1, 2, 6, 7])("runs every file exactly once across %i shards", (count) => {
    const groups = splitByTime(paths, count, seconds);
    expect(groups).toHaveLength(count);
    expect(groups.flat().sort()).toEqual([...paths].sort());
  });

  it("gives every runner the same split, whatever order it found the files in", () => {
    expect(splitByTime([...paths].reverse(), 6, seconds)).toEqual(splitByTime(paths, 6, seconds));
  });

  it("keeps the shards about even when a few files are slow", () => {
    const totals = splitByTime(paths, 6, seconds).map((group) => group.reduce((sum, path) => sum + 2 + ((seconds as Record<string, number>)[path] ?? 0), 0));
    expect(Math.max(...totals) - Math.min(...totals)).toBeLessThanOrEqual(6);
  });
});
