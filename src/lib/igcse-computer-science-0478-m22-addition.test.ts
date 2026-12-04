import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import runtime from "@/data/production/igcse-computer-science-0478.json";
import manifest from "../../data/storage/igcse-computer-science-0478.manifest.json";
import receipt from "../../docs/igcse-computer-science-0478-2021-m22-addition.json";
import plan from "../../docs/igcse-computer-science-0478-2021-m22-r2-upload-plan.json";
import { isPreviewQuestion } from "@/lib/access";

const BANK = "igcse-computer-science-0478";
const PAPER = "0478-2021-m-22";

describe("0478 February/March 2021 Paper 22 addition (switched on)", () => {
  it("serves the finalized 851-row runtime: the 847 baseline rows plus questions 2-5 of the new paper", () => {
    expect(receipt.baseline.questionCount).toBe(847);
    expect(runtime.questions).toHaveLength(851);
    expect(runtime.questions.filter((q) => q.id.startsWith(`${PAPER}-`)).map((q) => q.id)).toEqual(receipt.rows.map((r) => r.id));
    expect(runtime.runtimeArtifact.assetVerification).toBe("verified_readback");
    expect(runtime.runtimeArtifact.originalCandidateRuntimeSha256).toBe(receipt.candidate.originalCandidateRuntimeSha256);
    expect(runtime.runtimeArtifact.assetManifestSha256).toBe(plan.fullReleaseManifest.manifestSha256IfWritten);
    expect(receipt.baseline.runtimeSha256).not.toBe(runtime.runtimeArtifact.runtimeSha256);
  });

  it("adds exactly questions 2-5 (30 marks of 50); Q1 is the excluded pre-release Section A", () => {
    expect(receipt.candidate).toMatchObject({ questionCount: 851, paperCount: 106, excludedPrerelease: 28, newAssets: 10 });
    expect(receipt.paper).toMatchObject({ id: PAPER, printedTotal: 50, questionsPrinted: 5, practiceQuestions: 4, practiceMarks: 30, free: true });
    expect(receipt.rows.map((r) => r.id)).toEqual([2, 3, 4, 5].map((n) => `${PAPER}-q${n}`));
    expect(receipt.rows.map((r) => r.marks)).toEqual([11, 4, 9, 6]);
    expect(receipt.rows.map((r) => r.primaryTopic)).toEqual(["Algorithm design and problem-solving", "Algorithm design and problem-solving", "Algorithm design and problem-solving", "Databases"]);
  });

  it("uploaded exactly the 10 planned create-only private crops under the existing prefix", () => {
    expect(plan.objectPrefix).toBe(manifest.objectPrefix);
    const verified = new Map(manifest.assets.map((a) => [a.objectKey, a.sha256]));
    expect(manifest.assets).toHaveLength(plan.fullReleaseManifest.assetCount);
    const objects = plan.privateCrops.objects;
    expect(objects).toHaveLength(10);
    expect(plan.privateCrops).toMatchObject({ questionObjects: 6, markschemeObjects: 4, totalBytes: objects.reduce((s, o) => s + o.bytes, 0) });
    expect(plan.fullReleaseManifest).toMatchObject({ alreadyVerified: manifest.assets.length - 10, new: 10 });
    for (const o of objects) {
      expect(verified.get(o.key)).toBe(o.sha256);
      expect(o.key.startsWith(manifest.objectPrefix)).toBe(true);
      expect(o.key).toMatch(new RegExp(`/(questions|markschemes)/${PAPER}/q[2-5]-\\d+-\\d+\\.webp$`));
      expect(o.sourcePath.startsWith(`data/segmentation/extension-2019-2022/assets/${PAPER}/`)).toBe(true);
    }
    const rowHashes = receipt.rows.flatMap((r) => [...r.questionImages, ...r.markschemeImages]).map((i) => i.sha256).sort();
    expect(objects.map((o) => o.sha256).sort()).toEqual(rowHashes);
  });

  it("plans the free copies: 2021 is a free year, so all 10 crops and both paper PDFs go to the free bucket", () => {
    for (const id of receipt.rows.map((r) => r.id)) expect(isPreviewQuestion(BANK, id)).toBe(true);
    expect(plan.freeBucket.freeYears).toEqual([2019, 2020, 2021]);
    expect(plan.freeBucket.cropCopies.paths).toEqual(plan.privateCrops.objects.map((o) => o.key));
    const pdfs = plan.freeBucket.paperPdfs.objects;
    expect(pdfs.map((p) => p.name)).toEqual(["0478_m21_qp_22.pdf", "0478_m21_ms_22.pdf"]);
    expect(pdfs[0]).toMatchObject({ sha256: "05a3cfb6c944d246e13ba7911639c9dc1ddd3c982250f6d35312aa0957f0956c", bytes: 1046640, pages: 16, key: `papers/v1/${pdfs[0].sha256}.pdf` });
    expect(pdfs[1]).toMatchObject({ sha256: "67b49a8e97a25d0919e3033bebe1b2736e5c5de31b92e19acac02ecc867ee671", bytes: 216257, pages: 8 });
    expect(plan.paperArchiveEntryDraft.summary).toMatchObject({ id: PAPER, maxMarks: 50, questionCount: 4, reportAvailable: false });
  });

  it("pins the real question paper through the exact Exam Easy host exception", () => {
    expect(receipt.source.questionPaper.url).toBe("https://d.exam-easy.com/pdf/0478_m21_qp_22.pdf");
    expect(receipt.source.markScheme.url).toBe("https://bestexamhelp.com/exam/cambridge-igcse/computer-science-0478/2021/0478_m21_ms_22.pdf");
    expect(receipt.switchOn.length).toBeGreaterThan(5);
  });

  it("keeps the runtime generator pinned to the 851-row candidate", () => {
    const text = readFileSync(join(process.cwd(), "scripts/generate-igcse-computer-science-0478-runtime.mjs"), "utf8");
    expect(text).toContain("rows: 851, papers: 106");
    expect(text).toContain("EXCLUDED_PRERELEASE = 28");
  });
});
