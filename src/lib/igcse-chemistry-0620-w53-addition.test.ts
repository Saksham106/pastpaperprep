import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import runtime from "@/data/production/igcse-chemistry-0620.json";
import archive from "@/data/paper-archives/igcse-chemistry-0620.json";
import manifest from "../../data/storage/igcse-chemistry-0620.manifest.json";
import addition from "../../docs/igcse-chemistry-0620-w53-addition.json";
import plan from "../../docs/igcse-chemistry-0620-w53-r2-upload-plan.json";

const PAPERS = ["0620-2019-w-53", "0620-2020-w-53"];
const sha = (value: string) => createHash("sha256").update(value).digest("hex");
type Row = { id: string; marks: number; maxMarks: number; primaryTopic: string; classificationProvenance: { primaryDetailId: string; identityRepresentative: string }; questionImages: string[]; markschemeImages: string[]; year: number };
const rows = addition.rows as unknown as Row[];

describe("Chemistry 0620 w19/w20 Paper 53 staged addition", () => {
  it("is staged: the served bank has no row of these papers and the archive still holds them", () => {
    expect(runtime.questions).toHaveLength(5129);
    expect((runtime.questions as { id: string }[]).filter((q) => PAPERS.some((p) => q.id.startsWith(`${p}-q`)))).toHaveLength(0);
    for (const id of PAPERS) {
      const entry = archive.papers.find((p) => p.summary.id === id)!;
      expect(entry.summary.reportAvailable).toBe(false);
    }
    expect(sha(readFileSync("src/data/production/igcse-chemistry-0620.json", "utf8"))).toBe(addition.base.runtimeFileSha256);
  });

  it("labels all six questions like their w-51 identity-group representatives and reconciles marks to the printed 40", () => {
    expect(rows.map((r) => r.id)).toEqual(PAPERS.flatMap((p) => [1, 2, 3].map((n) => `${p}-q${n}`)));
    const served = new Map((runtime.questions as unknown as Row[]).map((q) => [q.id, q]));
    for (const row of rows) {
      const rep = served.get(row.classificationProvenance.identityRepresentative)!;
      expect(rep.id).toBe(row.id.replace("w-53", "w-51"));
      expect(row.classificationProvenance.primaryDetailId).toBe(rep.classificationProvenance.primaryDetailId);
      expect([row.marks, row.maxMarks]).toEqual([rep.marks, rep.maxMarks]);
      expect(row.primaryTopic).toBe("Practical skills and investigations");
    }
    for (const paper of PAPERS) expect(rows.filter((r) => r.id.startsWith(paper)).reduce((s, r) => s + r.maxMarks, 0)).toBe(40);
    expect(addition.counts).toMatchObject({ questions: 6, labelled: 6, held: 0 });
  });

  it("plans exactly the crops the rows reference, all absent from storage, free-year copies included, nothing uploaded", () => {
    const stored = new Set(manifest.assets.map((a) => a.objectKey));
    const referenced = new Set(rows.flatMap((r) => [...r.questionImages, ...r.markschemeImages]).map((p) => addition.objectPrefix + p));
    expect(new Set(plan.assets.map((a) => a.objectKey))).toEqual(referenced);
    expect(plan.assets).toHaveLength(26);
    expect(plan.assets.every((a) => !stored.has(a.objectKey))).toBe(true);
    expect(plan.status).toBe("NOT UPLOADED");
    expect(plan.free.objects.map((o) => o.objectKey).sort()).toEqual(plan.assets.map((a) => a.objectKey).sort());
    expect(plan.bytes).toBe(plan.assets.reduce((s, a) => s + a.bytes, 0));
  });

  it("uses only clean pinned sources", () => {
    expect(addition.cleanSources).toHaveLength(4);
    for (const source of addition.cleanSources) {
      expect(source.scanner).toMatch(/0 of 1 flagged/);
      const doc = archive.papers.find((p) => p.summary.id === source.paper)!.documents[source.role === "markscheme" ? "markscheme" : "question"];
      expect(doc.sha256).toBe(source.sha256);
    }
  });

  it("keeps local crop files, when present, equal to the plan's hashes", () => {
    for (const asset of plan.assets) {
      const file = `${process.env.PASTPAPERPREP_IGCSE_CHEMISTRY_SOURCE_ROOT ?? "/Users/sakshamgoel/Documents/ProjectsInternships/igcse-chemistry-0620-topic-practice"}/${asset.sourcePath}`;
      if (existsSync(file)) expect(createHash("sha256").update(readFileSync(file)).digest("hex")).toBe(asset.sha256);
    }
  });
});
