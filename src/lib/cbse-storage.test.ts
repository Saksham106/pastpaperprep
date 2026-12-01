import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { manifestSha256, RELEASE_BANKS, runtimeSha256 } from "../../scripts/igcse-release.mjs";

// Every finalized CBSE bank: the runtime is sealed to a complete, verified create-only read-back of exactly its upload
// manifest. A bank not finalized yet (no receipt) is skipped.
const ROOT = process.cwd();
/**
 * Crops uploaded with a bank's release but no longer served, because a question was held after the upload (a re-finalize
 * against the same receipt). Each is named; anything else unreferenced fails.
 */
const RETIRED_CROPS: Record<string, readonly string[]> = {};
const BANKS = ["cbse-12-chemistry", "cbse-10-science", "cbse-12-physics", "cbse-12-biology", "cbse-10-maths", "cbse-12-maths", "cbse-12-economics", "cbse-12-accountancy"];
const read = (relative: string) => readFileSync(join(ROOT, relative), "utf8");
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

describe.each(BANKS.filter((bank) => existsSync(join(ROOT, "data/storage", `${bank}.receipt.json`))))("%s storage", (bank) => {
  const runtime = JSON.parse(read(`src/data/production/${bank}.json`)) as { assetVerification: string; questions: { questionImages: string[]; markschemeImages: string[] }[]; runtimeArtifact: Record<string, string> };
  const manifest = JSON.parse(read(`data/storage/${bank}.manifest.json`)) as { objectPrefix: string; assets: { objectKey: string; sha256: string; size: number }[] };
  const receiptText = read(`data/storage/${bank}.receipt.json`);
  const receipt = JSON.parse(receiptText) as { bank: string; storageState: string; failed: unknown[]; completed: string[]; assetManifestSha256: string; readbackProvenance: { log: string; logSha256: string; existedBefore: number; supersededKeys?: string[]; retiredKeys?: string[] } };

  it("is finalized against a complete verified read-back of exactly the manifest's crops", () => {
    expect(runtime.assetVerification).toBe("verified_readback");
    expect(receipt).toMatchObject({ bank, storageState: "verified_readback", failed: [], assetManifestSha256: manifestSha256(manifest) });
    expect([...receipt.completed].sort()).toEqual(manifest.assets.map((asset) => asset.objectKey).sort());
    const refs = new Set(runtime.questions.flatMap((question) => [...question.questionImages, ...question.markschemeImages]));
    const uploaded = manifest.assets.map((asset) => asset.objectKey.slice(manifest.objectPrefix.length));
    expect([...refs].filter((key) => !uploaded.includes(key))).toEqual([]);
    expect(uploaded.filter((key) => !refs.has(key)).sort()).toEqual([...(RETIRED_CROPS[bank] ?? [])].sort());
    expect(runtime.runtimeArtifact).toMatchObject({ assetVerification: "verified_readback", assetManifestSha256: manifestSha256(manifest), storageReceiptSha256: sha256(receiptText) });
    expect(runtimeSha256(runtime)).toBe(runtime.runtimeArtifact.runtimeSha256);
  });

  it("has a sealed upload log: every object verified, none pre-existing, matching the manifest or named on the receipt", () => {
    const logText = read(receipt.readbackProvenance.log);
    expect(sha256(logText)).toBe(receipt.readbackProvenance.logSha256);
    expect(receipt.readbackProvenance.existedBefore).toBe(0);
    const log = logText.split("\n").filter(Boolean).map((line) => JSON.parse(line) as { key: string; sha256: string; bytes: number; status: string; existedBefore: boolean });
    const byKey = new Map(manifest.assets.map((asset) => [asset.objectKey, asset]));
    // A later release's upload keeps the earlier rows: crop-revision originals (superseded by their .v2.webp key) and
    // retired crops, each named on the receipt and in RELEASE_BANKS. Every other row is a manifest object.
    const superseded = receipt.readbackProvenance.supersededKeys ?? [];
    const retired = receipt.readbackProvenance.retiredKeys ?? [];
    expect(superseded.every((key) => byKey.has(`${key.slice(0, -5)}.v2.webp`))).toBe(true);
    const pinnedRetired = (RELEASE_BANKS as Record<string, { retiredCrops?: { key: string; sha256: string; size: number }[] }>)[bank].retiredCrops ?? [];
    expect(retired).toEqual(pinnedRetired.map((crop) => `${manifest.objectPrefix}${crop.key}`).sort());
    // Each retired row is the upload the pin records: same hash and size.
    for (const crop of pinnedRetired) expect(log.find((row) => row.key === `${manifest.objectPrefix}${crop.key}`), crop.key).toMatchObject({ status: "verified", sha256: crop.sha256, bytes: crop.size });
    const earlier = new Set([...superseded, ...retired]);
    expect(log).toHaveLength(manifest.assets.length + earlier.size);
    expect(new Set(log.map((row) => row.key)).size).toBe(log.length);
    for (const row of log) expect(row.status === "verified" && !row.existedBefore && (earlier.has(row.key) || (byKey.get(row.key)?.sha256 === row.sha256 && byKey.get(row.key)?.size === row.bytes)), row.key).toBe(true);
  });
});
