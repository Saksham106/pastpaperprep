import { describe, expect, it } from "vitest";
import { MAX_SET_QUESTIONS, partSizesInWords, setPartTitle, splitIntoSets } from "@/lib/worksheet-split";

const range = (n: number) => Array.from({ length: n }, (_, index) => index);

describe("splitIntoSets", () => {
  it("leaves a selection that fits as one set", () => {
    expect(splitIntoSets(range(50))).toEqual([range(50)]);
    expect(splitIntoSets([])).toEqual([]);
  });

  it("uses the fewest sets and splits them evenly, in order", () => {
    const parts = splitIntoSets(range(87));
    expect(parts.map((part) => part.length)).toEqual([44, 43]);
    expect(parts.flat()).toEqual(range(87));
    expect(splitIntoSets(range(51)).map((part) => part.length)).toEqual([26, 25]);
    expect(splitIntoSets(range(100)).map((part) => part.length)).toEqual([50, 50]);
    expect(splitIntoSets(range(101)).map((part) => part.length)).toEqual([34, 34, 33]);
  });

  it("never makes a set bigger than the limit", () => {
    for (const total of [51, 99, 149, 150, 151, 333]) {
      const parts = splitIntoSets(range(total));
      expect(Math.max(...parts.map((part) => part.length))).toBeLessThanOrEqual(MAX_SET_QUESTIONS);
      expect(parts).toHaveLength(Math.ceil(total / MAX_SET_QUESTIONS));
    }
  });
});

describe("setPartTitle", () => {
  it("numbers each part", () => {
    expect(setPartTitle("Mixed revision", 1, 2)).toBe("Mixed revision (1 of 2)");
    expect(setPartTitle("  Atoms  ", 3, 3)).toBe("Atoms (3 of 3)");
  });

  it("keeps the title within 80 characters", () => {
    const title = setPartTitle("x".repeat(80), 2, 3);
    expect(title).toHaveLength(80);
    expect(title.endsWith(" (2 of 3)")).toBe(true);
  });
});

describe("partSizesInWords", () => {
  it("lists the sizes", () => {
    expect(partSizesInWords(splitIntoSets(range(87)))).toBe("44 and 43");
    expect(partSizesInWords(splitIntoSets(range(101)))).toBe("34, 34 and 33");
  });
});
