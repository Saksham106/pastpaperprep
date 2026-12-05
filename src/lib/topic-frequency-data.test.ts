import { describe, expect, it } from "vitest";
import { loadTopicFrequency, topicPageFrequency } from "@/lib/topic-frequency-data";
import { measureFrequency } from "@/lib/topic-frequency";

// Real data: the 0580 archive and bank index in this repo (counts checked by hand on 2026-12-04).
describe("topic frequency from the archive", () => {
  it("counts the latest 12 complete papers of each number with the bank's own filter", async () => {
    const { data, questions } = await loadTopicFrequency("igcse");
    expect(data.papers.map((p) => p.paper)).toEqual(["1", "2", "3", "4"]);
    for (const paper of data.papers) expect(paper.sittings).toHaveLength(12);
    const trig = Object.fromEntries(measureFrequency(data, questions, { topic: "Trigonometry" }).map((r) => [r.paper, [r.appeared, r.marks]]));
    expect(trig["4"]).toEqual([12, 16]);
    expect(trig["2"][0]).toBe(11);
    expect(trig["1"][0]).toBe(4);
    // A maths picker section, matched the way the bank filter matches it.
    const rates = measureFrequency(data, questions, { subtopic: "1.12 Rates" }, ["2", "4"]);
    expect(rates.map((r) => [r.paper, r.appeared])).toEqual([["2", 0], ["4", 10]]);
  }, 60_000);

  it("words the topic page block and its Quick facts sentence", async () => {
    const page = await topicPageFrequency("igcse", "Trigonometry", "IGCSE Maths 0580");
    expect(page?.rows.map((r) => [r.paper, r.route, r.band])).toEqual([["1", "Core", "some"], ["2", "Extended", "almost"], ["3", "Core", "most"], ["4", "Extended", "every"]]);
    expect(page?.window).toBe("From the last 12 papers of each, up to June 2026.");
    expect(page?.fact).toBe("In the last 12 IGCSE Maths 0580 Paper 4 papers (November 2024 to June 2026), Trigonometry came up in all 12, usually for about 16 marks.");
  }, 60_000);

  it("leaves out paper numbers without enough recent complete papers", async () => {
    const { data } = await loadTopicFrequency("ib-economics-hl");
    expect(data.papers.map((p) => p.paper)).not.toContain("1");
  }, 60_000);

  it("counts IB science Papers 1A and 1B, from the current course only", async () => {
    for (const slug of ["ib-chemistry-hl", "ib-physics-hl"] as const) {
      const { data } = await loadTopicFrequency(slug);
      // The old Paper 1 and Paper 3 stopped in 2024; the 2016–2024 Paper 2s are the previous course.
      expect(data.papers.map((p) => p.paper)).toEqual(["1a", "1b", "2"]);
      for (const paper of data.papers) {
        expect(paper.from).toBe("May 2025");
        expect(paper.sittings.length).toBeGreaterThanOrEqual(8);
      }
    }
  }, 60_000);
});
