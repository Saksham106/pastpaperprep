import { describe, expect, it } from "vitest";
import { questionTrims, trimmedSize, type EncodedQuestionTrims } from "@/lib/question-trims";

const encoded: EncodedQuestionTrims = { questions: { q1: [0, 893, 900, 520, "0123456789abcdef"], q2: [1, 893, 1200, 700, "fedcba9876543210"] } };

describe("question trims", () => {
  it("applies a trim only to an image of exactly the measured size", () => {
    expect(questionTrims(encoded, "q1", [[893, 900]])).toEqual([520]);
    expect(questionTrims(encoded, "q2", [[893, 1263], [893, 1200]])).toEqual([null, 700]);
    expect(questionTrims(encoded, "q1", [[893, 901]])).toBeUndefined();
    expect(questionTrims(encoded, "q1", undefined)).toBeUndefined();
    expect(questionTrims(encoded, "missing", [[893, 900]])).toBeUndefined();
    expect(questionTrims({ questions: { q1: [0, 893, 900, 900, "x"] } }, "q1", [[893, 900]])).toBeUndefined();
  });

  it("gives the box of the visible part", () => {
    expect(trimmedSize([893, 900], 520)).toEqual([893, 520]);
    expect(trimmedSize([893, 900], null)).toEqual([893, 900]);
    expect(trimmedSize([893, 900], 1200)).toEqual([893, 900]);
    expect(trimmedSize(null, 520)).toBeNull();
  });
});
