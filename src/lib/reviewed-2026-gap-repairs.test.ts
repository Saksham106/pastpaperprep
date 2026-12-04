import { describe, expect, test, vi } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import repairs from "@/data/reviewed-2026-gap-repairs.json";
import overlay from "@/data/igcse-0654-additive-section-overlay.json";
import { reviewed2026GapQuestionPaths, reviewed2026GapText } from "@/lib/reviewed-2026-gap-repairs";
import { loadBankQuestions } from "@/lib/question-loader";
import { getPrivateBankObjectPrefix } from "@/lib/private-runtime-mapping";
import { createPublicBankIndex } from "@/lib/question-index";
import { PUBLIC_BANK_INDEX_FILES } from "@/lib/bank-index-manifest";
import type { BankSlug } from "@/lib/banks";
import type { UnifiedQuestion } from "@/lib/questions";
import { metadataFromRaw } from "../../scripts/generate-bank-index.mjs";

type Raw = { id: string; questionImages: string[]; accessibleText?: string; primaryTopic?: string; topicCode?: string };
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const rawById = (bank: string) => new Map((JSON.parse(readFileSync(`src/data/production/${bank}.json`, "utf8")).questions as Raw[]).map((q) => [q.id, q]));
const raw0654 = rawById("igcse-coordinated-sciences-0654");
const raw0478 = rawById("igcse-computer-science-0478");
const rawFor = (bank: string) => (bank === "igcse-coordinated-sciences-0654" ? raw0654 : raw0478);

async function served(bank: BankSlug): Promise<Map<string, UnifiedQuestion>> {
  vi.stubEnv("PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS", "true");
  vi.stubEnv("PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED", "true");
  try {
    return new Map((await loadBankQuestions(bank)).map((q) => [q.id, q]));
  } finally {
    vi.unstubAllEnvs();
  }
}

describe("reviewed 2026 gap repairs (PR #593 owner review)", () => {
  test("Paper 6 Q4 gets the qualitative-analysis notes page its paper's Q6 already serves", async () => {
    expect(repairs.questionImages.map((e) => e.id)).toEqual(["0654-2026-march-62-q4", "0654-2026-summer-61-q4", "0654-2026-summer-62-q4"]);
    const questions = await served("igcse-coordinated-sciences-0654");
    const prefix = getPrivateBankObjectPrefix("igcse-coordinated-sciences-0654");
    for (const entry of repairs.questionImages) {
      const raw = raw0654.get(entry.id)!;
      expect(raw.questionImages).toEqual(entry.oldPaths);
      expect(entry.sourceQuestionId).toBe(entry.id.replace(/-q4$/, "-q6"));
      for (const path of entry.appendPaths) expect(raw0654.get(entry.sourceQuestionId)!.questionImages).toContain(path);
      expect(served0654Paths(questions, entry.id)).toEqual([...entry.oldPaths, ...entry.appendPaths].map((p) => prefix + p));
      expect(metadataFromRaw(raw, { bank: "igcse-coordinated-sciences-0654", normalizedProduction: true }).questionImageCount).toBe(entry.oldPaths.length + entry.appendPaths.length);
    }
  });

  test("served transcripts restore the printed ticks, fractions, exponent, arrow and flowchart shapes", async () => {
    expect(repairs.accessibleText).toHaveLength(12);
    for (const entry of repairs.accessibleText) expect(sha(rawFor(entry.bank).get(entry.id)!.accessibleText!)).toBe(entry.oldTextSha256);
    const sciences = await served("igcse-coordinated-sciences-0654");
    const cs = await served("igcse-computer-science-0478");
    for (const entry of repairs.accessibleText) {
      const text = (entry.bank === "igcse-coordinated-sciences-0654" ? sciences : cs).get(entry.id)!.accessibleText ?? "";
      for (const { from, to } of entry.replacements) {
        expect(text).toContain(to);
        if (!to.includes(from)) expect(text).not.toContain(from);
      }
    }
    expect(sciences.get("0654-2026-march-32-q1")!.accessibleText).not.toMatch(/ticks? \(3\)/i);
    expect(sciences.get("0654-2026-summer-63-q6")!.accessibleText).toContain("ρ = m / V");
    const flowchart = cs.get("0478-2021-m-22-q3")!.accessibleText!;
    expect(flowchart).toContain("X ← Y + Z");
    expect(flowchart).toContain("a rectangle, a diamond, a parallelogram");
  });

  test("stale inputs fail closed; other questions and banks pass through", () => {
    const image = repairs.questionImages[0];
    expect(() => reviewed2026GapQuestionPaths("igcse-coordinated-sciences-0654", image.id, [...image.oldPaths, "questions/extra.webp"])).toThrow(/disagrees/);
    expect(reviewed2026GapQuestionPaths("igcse-biology-0610", image.id, image.oldPaths)).toEqual(image.oldPaths);
    const text = repairs.accessibleText[0];
    expect(() => reviewed2026GapText("igcse-coordinated-sciences-0654", text.id, "changed text")).toThrow(/disagrees/);
    expect(reviewed2026GapText("igcse-coordinated-sciences-0654", "0654-2026-march-32-q2", "ticks (3)")).toBe("ticks (3)");
  });

  test("the seven reviewed section links show in the served index; primaries are unchanged", async () => {
    const expected: Record<string, string[]> = {
      "0654-2026-summer-31-q3": ["B6.1"],
      "0654-2026-summer-43-q2": ["B9.2", "B9.4"],
      "0654-2026-summer-42-q11": ["P4.2"],
      "0654-2026-summer-41-q2": ["B5.1"],
      "0654-2026-march-42-q3": ["B4.1", "B7.3"],
    };
    const titles: Record<string, string[]> = {
      "0654-2026-summer-31-q3": ["Photosynthesis"],
      "0654-2026-summer-43-q2": ["Heart", "Blood"],
      "0654-2026-summer-42-q11": ["Electrical quantities"],
      "0654-2026-summer-41-q2": ["Enzymes"],
      "0654-2026-march-42-q3": ["Biological molecules", "Digestion"],
    };
    const reviewed = (overlay as { rows: { id: string; codes: string[]; review?: string }[] }).rows.filter((row) => row.review?.startsWith("PR #593"));
    expect(Object.fromEntries(reviewed.map((row) => [row.id, row.codes]))).toEqual(expected);
    const questions = await served("igcse-coordinated-sciences-0654");
    const index = new Map(createPublicBankIndex("igcse-coordinated-sciences-0654", [...questions.values()]).questions.map((q) => [q.id, q]));
    const static0654 = JSON.parse(readFileSync(`public/bank-index/${PUBLIC_BANK_INDEX_FILES["igcse-coordinated-sciences-0654"]}`, "utf8"));
    const staticById = new Map((static0654.questions as { id: string; secondaryTopics: string[]; subtopics: string[]; primaryTopic: string }[]).map((q) => [q.id, q]));
    for (const [id, codes] of Object.entries(expected)) {
      const q = index.get(id)!;
      expect(q.primaryTopic).toBe(raw0654.get(id)!.primaryTopic);
      for (const code of codes) expect(q.officialCodeRefs).toContain(`source_adjudicated_addition:${code}`);
      expect(q.subtopics).toEqual(expect.arrayContaining(titles[id]));
      expect(staticById.get(id)!.subtopics).toEqual(q.subtopics);
      expect(staticById.get(id)!.secondaryTopics).toEqual(q.secondaryTopics);
      expect(staticById.get(id)!.primaryTopic).toBe(q.primaryTopic);
    }
  });
});

function served0654Paths(questions: Map<string, UnifiedQuestion>, id: string) {
  return questions.get(id)!.questionAssetPaths;
}
