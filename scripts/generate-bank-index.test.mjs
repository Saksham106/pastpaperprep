import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PUBLIC_BANK_INDEX_FILES } from "../src/lib/bank-index-manifest.ts";
import { assertSafe, metadataFromRaw, readQuestionShapes, readQuestionTrims, withImageSizes, withImageTrims } from "./generate-bank-index.mjs";
import { calculatorAllowed } from "../src/lib/calculator-policy.mjs";

describe("public bank index generator", () => {
  it("does not copy courseEra or private fields from raw questions", () => {
    const metadata = metadataFromRaw({
      id: "q1",
      courseEra: "aa-hl",
      summary: "private summary",
      accessibleText: "private text",
      solution: "private solution",
      questionImages: ["questions/q1.webp"],
      markschemeImages: ["markschemes/q1.webp"],
      officialMarkscheme: { images: ["markschemes/q1.webp"] },
    });

    expect(metadata).not.toHaveProperty("courseEra");
    for (const key of ["summary", "accessibleText", "solution", "questionImages", "markschemeImages"]) {
      expect(metadata).not.toHaveProperty(key);
    }
  });

  it("projects 0610 numeric section codes to the year-era official name and preserves code provenance", () => {
    const metadata = metadataFromRaw({
      id: "0610-2026-m-12-q1", year: 2026, courseEra: "2026_2028", primaryTopic: "Characteristics and classification of living organisms",
      subtopics: ["1.1"], detailedSubtopics: ["1.1"],
    }, { bank: "igcse-biology-0610", normalizedProduction: true });

    expect(metadata.subtopics).toEqual(["Characteristics of living organisms", "1.1"]);
    expect(metadata.officialCodeRefs).toEqual(["2026_2028:1.1"]);

    const currentEdition = metadataFromRaw({
      id: "0610-2026-m-12-q16", year: 2026, courseEra: "2026_2028", primaryTopic: "Reproduction",
      subtopics: ["16.5"],
    }, { bank: "igcse-biology-0610", normalizedProduction: true });
    expect(currentEdition.subtopics).toEqual(["Sex hormones in humans", "Sexual hormones in humans", "16.5"]);
  });

  it("matches the 0610 public index exactly to the source runtime through the official-era projector", async () => {
    const slug = "igcse-biology-0610";
    const shapes = await readQuestionShapes(slug);
    const trims = await readQuestionTrims(slug);
    const source = JSON.parse(readFileSync(join(process.cwd(), "src/data/production", `${slug}.json`), "utf8"));
    const published = JSON.parse(readFileSync(join(process.cwd(), "public/bank-index", PUBLIC_BANK_INDEX_FILES[slug]), "utf8"));
    const expected = new Map(source.questions.map((raw) => [raw.id, withImageTrims(withImageSizes(metadataFromRaw(raw, { bank: slug, normalizedProduction: true }), shapes), trims)]));
    expect(published.questions).toHaveLength(source.questions.length);
    expect(expected.size).toBe(source.questions.length);
    const namedYears = source.questions.filter((row) => row.year >= 2021 && row.year <= 2025);
    expect(namedYears).toHaveLength(3441);
    expect(namedYears.every((row) => !row.subtopics.some((label) => /^\d+\.\d+$/.test(label)))).toBe(true);
    // Every row but the three reviewed no-address rows: 4,910 of the finalized 4,913 plus all 298 May/June 2026 rows.
    expect(published.questions.filter((row) => row.officialCodeRefs?.some((code) => /^(2020_2021|2022|2023_2025|2026_2028):\d+\.\d+$/.test(code)))).toHaveLength(5208);
    for (const row of published.questions) expect(row).toEqual(expected.get(row.id));
    expect(published.questions.filter((row) => row.imageSizes).length).toBe(source.questions.length);
  });

  it("projects reviewed whole BLANK PAGE omissions into public image counts only", () => {
    const runtime = JSON.parse(readFileSync(join(process.cwd(), "src/data/production/igcse-biology-0610.json"), "utf8"));
    const raw = runtime.questions.find((row) => row.id === "0610-2019-m-12-q40");
    const metadata = metadataFromRaw(raw, { bank: "igcse-biology-0610", normalizedProduction: true });
    expect(metadata.questionImageCount).toBe(1);
    expect(metadata.markschemeImageCount).toBe(1);
    expect(raw.questionImages).toHaveLength(3);
  });

  it("maps production AA slugs to the canonical overlay bank IDs", () => {
    const metadata = metadataFromRaw(
      { id: "2017-may-p2-tz1-q1" },
      { bank: "ib-sl" },
    );

    expect(metadata.granularLabels).toContain("math.aa.statistics-probability.expected-value-variance");
  });

  it("omits empty retrieval metadata while preserving populated Economics fields", () => {
    expect(metadataFromRaw({ id: "empty", officialCodeRefs: [], retrievalFacets: [] })).not.toEqual(expect.objectContaining({
      officialCodeRefs: expect.anything(),
      retrievalFacets: expect.anything(),
    }));
    expect(metadataFromRaw({
      id: "economics",
      officialCodeRefs: ["new_first_assessment_2022/2.1"],
      retrievalFacets: ["facet.trade-and-advantage"],
    })).toMatchObject({
      officialCodeRefs: ["new_first_assessment_2022/2.1"],
      retrievalFacets: ["facet.trade-and-advantage"],
    });
  });
});

describe("bank index calculator values", () => {
  it("follow the paper rule for maths banks and stay empty elsewhere", () => {
    for (const bank of ["igcse", "igcse-additional", "ib-hl", "ib-sl", "ib-ai-hl", "ib-ai-sl", "igcse-chemistry-0620"]) {
      const index = JSON.parse(readFileSync(join(process.cwd(), "public/bank-index", PUBLIC_BANK_INDEX_FILES[bank]), "utf8"));
      const wrong = index.questions.filter((question) => question.calculator !== calculatorAllowed(bank, question));
      expect(wrong, bank).toEqual([]);
    }
  });
});

// The original check: rescan the whole output once per protected value.
function firstLeakByScan(serialized, rawQuestions) {
  const fields = ["summary", "accessibleText", "solution", "independentSolution", "sourceQuestionUrl", "sourceUrl", "pdfUrl", "sourceMarkSchemeUrl", "markschemeUrl"];
  for (const raw of rawQuestions) {
    const values = [...fields.map((field) => raw[field]), ...(raw.questionImages ?? []), ...(raw.markschemeImages ?? [])];
    if (values.some((value) => typeof value === "string" && value.trim().length >= 12 && serialized.includes(value))) return raw.id;
  }
  return null;
}
const leakOf = (serialized, rawQuestions) => {
  try {
    assertSafe(serialized, rawQuestions);
    return null;
  } catch (error) {
    return /from (.+)$/.exec(error.message)?.[1] ?? error.message;
  }
};

describe("public bank index protected-value check", () => {
  it("rejects a protected value anywhere in the output and names the first question in source order", () => {
    const raw = [
      { id: "a", summary: "a private summary of the question" },
      { id: "b", solution: "private worked solution text" },
      { id: "c", questionImages: ["questions/2024/c-crop.webp"] },
    ];
    expect(leakOf('{"x":"ends with questions/2024/c-crop.webp"}', raw)).toBe("c");
    expect(leakOf('{"x":"questions/2024/c-crop.webp then private worked solution text"}', raw)).toBe("b");
    expect(leakOf('{"x":"private worked solution tex"}', raw)).toBeNull();
    expect(leakOf('{"x":"short"}', [{ id: "d", summary: "short" }, { id: "e", summary: "   padded   " }])).toBeNull();
    expect(() => assertSafe('{"summary":"x"}', [])).toThrow("protected key: summary");
  });

  it("agrees with the per-value scan on generated cases", () => {
    const alphabet = "ab /.";
    let seed = 7;
    const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const text = (length) => Array.from({ length }, () => alphabet[Math.floor(next() * alphabet.length)]).join("");
    for (let round = 0; round < 300; round += 1) {
      const serialized = text(40 + Math.floor(next() * 80));
      const raw = Array.from({ length: 1 + Math.floor(next() * 6) }, (_, index) => {
        const start = Math.floor(next() * serialized.length);
        const value = next() < 0.5 ? serialized.slice(start, start + 10 + Math.floor(next() * 12)) : text(10 + Math.floor(next() * 12));
        return { id: `q${index}`, [next() < 0.5 ? "summary" : "sourceUrl"]: value, markschemeImages: [text(14)] };
      });
      expect(leakOf(serialized, raw)).toBe(firstLeakByScan(serialized, raw));
    }
  });
});

describe("withImageTrims", () => {
  it("adds the visible height only when the pinned size matches the question's image", async () => {
    const { withImageTrims } = await import("./generate-bank-index.mjs");
    const trims = { questions: { q: [0, 893, 900, 520, "0123456789abcdef"] } };
    expect(withImageTrims({ id: "q", imageSizes: [[893, 900]] }, trims).imageTrims).toEqual([520]);
    expect(withImageTrims({ id: "q", imageSizes: [[893, 950]] }, trims).imageTrims).toBeUndefined();
    expect(withImageTrims({ id: "other", imageSizes: [[893, 900]] }, trims).imageTrims).toBeUndefined();
    expect(withImageTrims({ id: "q" }, null).imageTrims).toBeUndefined();
  });
});
