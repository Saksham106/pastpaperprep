import { describe, expect, it } from "vitest";
import { PUBLIC_BANK_INDEX_FILES } from "@/lib/bank-index-manifest";
import type { BankSlug } from "@/lib/catalog";
import { EARLIER_SYLLABUS, earlierOnlyLabels } from "@/lib/earlier-syllabus";
import { getMathsPickerGroups, isCleanMathsBank } from "@/lib/maths-picker";
import { loadBankQuestions } from "@/lib/question-loader";
import { publicMetadataToQuestion, toPublicQuestionMetadata } from "@/lib/question-index";
import type { UnifiedQuestion } from "@/lib/questions";
import { getSubtopicGroups, getTopicOptions } from "@/lib/taxonomy-router";

// Every bank, including ones added later: the bank page builds its picker from the public bank index, which drops
// server-only fields (courseEra, provenance, secondary subtopics). AA HL once listed its 2017–2020 subtopic names first
// for that reason (courseEra was gone), so a 2021+ filter came back empty. The picker must match the full data.
const BANKS = Object.keys(PUBLIC_BANK_INDEX_FILES) as BankSlug[];

const pickerGroups = (bank: BankSlug, questions: UnifiedQuestion[], topic: string) => {
  const groups = isCleanMathsBank(bank) ? getMathsPickerGroups(questions, [topic], []) : getSubtopicGroups(questions, [topic], []);
  return { relevant: groups.relevant, other: groups.other, earlier: "earlier" in groups ? groups.earlier ?? [] : [] };
};

async function bankData(bank: BankSlug) {
  const server = await loadBankQuestions(bank);
  return { server, browser: server.map((question) => publicMetadataToQuestion(toPublicQuestionMetadata(question), bank)) };
}

describe("subtopic picker: bank page data matches the full bank", () => {
  it.each(BANKS)("%s", async (bank) => {
    const { server, browser } = await bankData(bank);
    const topics = getTopicOptions(browser);
    expect(topics).toEqual(getTopicOptions(server));
    for (const topic of topics) expect({ topic, ...pickerGroups(bank, browser, topic) }).toEqual({ topic, ...pickerGroups(bank, server, topic) });
  }, 120_000);
});

describe("earlier-syllabus map", () => {
  const mapped = Object.entries(EARLIER_SYLLABUS) as Array<[BankSlug, NonNullable<(typeof EARLIER_SYLLABUS)[BankSlug]>]>;

  it.each(mapped)("%s maps every earlier label it shows, to current names that exist", async (bank, config) => {
    const { browser } = await bankData(bank);
    const labels = new Set(browser.flatMap((question) => [...question.subtopics, ...question.skills]));
    const shownEarlier = new Set(getTopicOptions(browser).flatMap((topic) => pickerGroups(bank, browser, topic).earlier));
    expect(shownEarlier.size).toBeGreaterThan(0);
    expect([...shownEarlier].filter((label) => !(label in config.renamed))).toEqual([]);
    for (const [label, mapping] of Object.entries(config.renamed)) {
      if (!Array.isArray(mapping)) continue;
      expect({ label, missing: mapping.filter((name) => !labels.has(name)) }).toEqual({ label, missing: [] });
      // A current name must be a current-syllabus label, not another earlier one.
      expect({ label, earlier: [...earlierOnlyLabels(bank, browser, mapping)] }).toEqual({ label, earlier: [] });
    }
  }, 120_000);
});
