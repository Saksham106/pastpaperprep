import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import runtime from "@/data/production/igcse-coordinated-sciences-0654.json";
import privateIndex from "@/data/private-index/igcse-coordinated-sciences-0654.json";
import receipt from "../../data/storage/igcse-coordinated-sciences-0654.receipt.json";
import addition from "../../docs/igcse-coordinated-sciences-0654-2026-addition.json";
import plan from "../../docs/igcse-coordinated-sciences-0654-2026-r2-upload-plan.json";
import archivePlan from "../../docs/igcse-coordinated-sciences-0654-2026-archive-plan.json";
import { isPreviewQuestion } from "@/lib/access";
import { assert0654Extension2026, assert0654TaxonomyRepair, baseline0654Release, getIGCSERuntimeArtifact, withoutPrintedMarks } from "@/lib/igcse-runtime";
import { getPrivateBankObjectPrefix } from "@/lib/private-runtime-mapping";

const BANK = "igcse-coordinated-sciences-0654";
type Question = {
  id: string; year: number; paper: number; component: string; courseEra: string; marks: number; maxMarks: number; answer: string | null;
  answerProvenance: { status: string; assetPaths: string[] } | null; questionImages: string[]; markschemeImages: string[]; publicationStatus: string;
  classificationReviewStatus: string; primaryTopic: string | null; primaryTopicId: string | null; subjects: string[];
  subtopics: string[]; secondaryTopics: string[]; secondarySubtopics: string[];
  classificationProvenance: { selectedSource?: string; level?: string | null; primaryDetailId?: string | null };
};
type Runtime = { questions: Question[]; questionCount: number; paperCount: number; years: string; runtimeArtifact: Record<string, unknown> & { assetVerification: string } };
const r = runtime as unknown as Runtime;
type Artifact = Parameters<typeof assert0654Extension2026>[0];
const added = r.questions.slice(4721);
const idsSha = (rows: { id: string }[]) => createHash("sha256").update(rows.map((q) => q.id).sort().join("\n")).digest("hex");
const RELEASE_ENVIRONMENT = { PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS: "true", PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED: "true" };
const PREFIX = "igcse-coordinated-sciences-0654/releases/full4721-v1-6b161eb9e580/";
const MAX = { 1: 40, 2: 40, 3: 120, 4: 120, 5: 60, 6: 60 } as Record<number, number>;

describe("IGCSE Co-ordinated Sciences 0654: 2026 lane (Feb/March + May/June) on the finalized 2020-2025 release", () => {
  it("keeps the 4,721 finalized rows byte-identical and appends exactly the pinned 463 rows of 24 papers", () => {
    expect([r.questions.length, r.questionCount, r.paperCount, r.years]).toEqual([5184, 5184, 262, "2020-2026"]);
    expect(new Set(r.questions.map((q) => q.id)).size).toBe(5184);
    expect(() => assert0654Extension2026(r as unknown as Artifact)).not.toThrow();
    const base = baseline0654Release(r as unknown as Artifact);
    expect(base.questions).toHaveLength(4721);
    expect(() => assert0654TaxonomyRepair(withoutPrintedMarks(BANK, base))).not.toThrow();
    expect(idsSha(added)).toBe("4f3110c24cc9f78c7f1b5160b7daaba1d26fdaef5db22059cc820cf92d89fa08");
    expect(new Set(added.map((q) => q.id.replace(/-q\d+$/, ""))).size).toBe(24);
    expect(added.every((q) => q.year === 2026 && q.courseEra === "new_2025" && q.classificationProvenance.selectedSource === "extension-2026")).toBe(true);
    expect(added.some((q) => q.id === "0654-2026-summer-21-q11")).toBe(false);
  });

  it("serves the 2026 rows: finalized, storage-sealed, and open behind the release gate", () => {
    expect(r.runtimeArtifact.assetVerification).toBe("verified_readback");
    expect([r.runtimeArtifact.assetManifestSha256, r.runtimeArtifact.storageReceiptSha256, r.runtimeArtifact.finalizedContentSha256]).toEqual([
      "4192490ea78b42a73facc12086a89c287825a101458868b722d43002b8fd84a2",
      "1ac874d750dfa09ed819e1066f284bf4210ee3332b04f1d3dc99b1a8cb9b635f",
      "bd85c6996f179d53cf0301bb77eedc9af76ea6fe2aa43890e8ef069a3467cf01",
    ]);
    expect(r.runtimeArtifact.originalCandidateRuntimeSha256).toBe(addition.merged.originalCandidateRuntimeSha256);
    expect(added.every((q) => q.publicationStatus === "production" && q.classificationReviewStatus === "classified")).toBe(true);
    expect(getIGCSERuntimeArtifact(BANK, RELEASE_ENVIRONMENT).questions).toHaveLength(5184);
    expect(added.some((q) => isPreviewQuestion(BANK, q.id))).toBe(false);
  });

  it("finalized only the 2026 lane: the preserved base rows equal the candidate's", () => {
    const base = baseline0654Release(r as unknown as Artifact);
    expect(JSON.stringify(base.questions)).toBe(JSON.stringify(r.questions.slice(0, 4721)));
    const tampered = JSON.parse(JSON.stringify(r)) as Runtime;
    tampered.questions[4721].publicationStatus = "authorized_production_candidate";
    expect(() => assert0654Extension2026(tampered as unknown as Artifact)).toThrow();
  });

  it("reconciles every paper to its printed maximum, except the paper with the held question", () => {
    const byPaper = new Map<string, Question[]>();
    for (const q of added) byPaper.set(q.id.replace(/-q\d+$/, ""), [...(byPaper.get(q.id.replace(/-q\d+$/, "")) ?? []), q]);
    for (const [paper, rows] of byPaper) {
      const sum = rows.reduce((total, q) => total + q.marks, 0);
      expect(sum, paper).toBe(paper === "0654-2026-summer-21" ? 39 : MAX[rows[0].paper]);
    }
    expect(added.every((q) => Number.isInteger(q.marks) && q.marks > 0 && q.maxMarks === q.marks)).toBe(true);
  });

  it("serves every MCQ with its official key and mark-scheme crop, and keeps supplement objectives off core papers", () => {
    const mcq = added.filter((q) => q.paper <= 2);
    expect(mcq).toHaveLength(319);
    expect(mcq.every((q) => q.marks === 1 && /^[A-D]$/.test(q.answer ?? "") && q.answerProvenance?.status === "official"
      && q.answerProvenance.assetPaths.length > 0 && q.markschemeImages.length > 0)).toBe(true);
    const core = added.filter((q) => q.component[0] === "1" || q.component[0] === "3");
    expect(core.length).toBe(208);
    expect(core.some((q) => q.classificationProvenance.level === "supplement" || q.classificationProvenance.primaryDetailId?.endsWith(":supplement"))).toBe(false);
    expect(added.every((q) => q.primaryTopic && q.subjects.length > 0)).toBe(true);
    expect(added.filter((q) => q.primaryTopicId === "practical-skills")).toHaveLength(10);
    // Live 2021-2025 shape: secondaries add topics only, never subtopic filters; secondaryTopics may repeat the primary.
    expect(added.every((q) => q.secondarySubtopics.length === 0 && q.subtopics.length === 1)).toBe(true);
    expect(added.every((q) => new Set(q.secondaryTopics).size === q.secondaryTopics.length)).toBe(true);
  });

  it("uploaded exactly the 1,238 new private objects beside the verified 15,620, under the release prefix", () => {
    expect(getPrivateBankObjectPrefix(BANK)).toBe(PREFIX);
    const refs = new Set(added.flatMap((q) => [...q.questionImages, ...q.markschemeImages]));
    const keys = plan.objects.map((o) => o.key);
    expect(plan.status).toMatch(/^UPLOADED 2026-12-03/);
    expect([plan.objectCount, plan.questionObjects, plan.markschemeObjects]).toEqual([1238, 676, 562]);
    expect(new Set(keys)).toEqual(new Set([...refs].map((ref) => `${PREFIX}${ref}`)));
    const verified = new Set(receipt.completed as string[]);
    expect(keys.every((key) => verified.has(key))).toBe(true);
    expect(verified.size).toBe(15620 + 1238);
    expect(plan.totalBytes).toBe(plan.objects.reduce((sum, o) => sum + o.bytes, 0));
    expect(plan.objects.every((o) => /^[0-9a-f]{64}$/.test(o.sha256) && /^[0-9a-f]{32}$/.test(o.md5) && o.contentType === "image/webp")).toBe(true);
    expect(plan.fullReleaseManifest.assetCount).toBe(15620 + 1238);
  });

  it("records the addition receipt and the private index append", () => {
    expect(addition.rows.map((row) => row.id)).toEqual(added.map((q) => q.id));
    expect(addition.lane2026.held).toEqual(["0654-2026-summer-21-q11"]);
    expect(addition.merged.predictedReleaseManifestSha256).toBe(r.runtimeArtifact.assetManifestSha256);
    expect(privateIndex.questions).toHaveLength(5184);
    expect(privateIndex.questions.slice(4721).map((q) => q.id)).toEqual(added.map((q) => q.id));
  });

  it("plans the free whole-paper archive addition without publishing it", () => {
    expect(archivePlan.mode).toBe("plan-only");
    expect(archivePlan.status).toMatch(/^NOT PUBLISHED/);
    expect([archivePlan.paperCount, archivePlan.documentCount, archivePlan.reportsAvailable]).toEqual([24, 48, 23]);
    expect(archivePlan.documents.every((d) => d.freeKey === `papers/v1/${d.sha256}.pdf` && /^0654_[ms]26_(qp|ms)_\d\d\.pdf$/.test(d.downloadName))).toBe(true);
    expect(archivePlan.papers.filter((p) => !p.reportAvailable).map((p) => p.id)).toEqual(["0654-2026-summer-21"]);
  });
});
