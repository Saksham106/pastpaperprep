import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cropKeyResolver, revisedCropKey, uploadedCrops } from "./cbse-runtime-builder.mjs";

const config = { bank: "cbse-test", label: "CBSE Test" };
const hash = (c: string) => c.repeat(64);
const prefix = "cbse-test/releases/full1-v1-aaaaaaaaaaaa/";
const asset = (key: string, sha256: string) => ({ objectKey: `${prefix}${key}`, sha256, size: 10, contentType: "image/webp" });
let repo = "";
const writeManifest = (text: string) => {
  mkdirSync(path.join(repo, "data/storage"), { recursive: true });
  writeFileSync(path.join(repo, "data/storage/cbse-test.manifest.json"), text);
};
const manifest = (assets: unknown[]) => JSON.stringify({ bank: "cbse-test", objectPrefix: prefix, assets });

afterEach(() => { if (repo) rmSync(repo, { recursive: true, force: true }); repo = ""; });
const freshRepo = () => { repo = mkdtempSync(path.join(tmpdir(), "cbse-builder-")); return repo; };

describe("uploaded crops: the re-cut guard's input fails closed", () => {
  it("reads a valid manifest as relative key -> digest", async () => {
    freshRepo();
    writeManifest(manifest([asset("questions/p/q1-1-1.webp", hash("a"))]));
    expect(await uploadedCrops(config, repo)).toEqual(new Map([["questions/p/q1-1-1.webp", hash("a")]]));
  });

  it("refuses a missing manifest unless the bank opts in to its first upload, and refuses a stale opt-in", async () => {
    freshRepo();
    await expect(uploadedCrops(config, repo)).rejects.toThrow("has no upload manifest");
    expect(await uploadedCrops({ ...config, bootstrapUploadManifest: true }, repo)).toBeNull();
    writeManifest(manifest([asset("questions/p/q1-1-1.webp", hash("a"))]));
    await expect(uploadedCrops({ ...config, bootstrapUploadManifest: true }, repo)).rejects.toThrow("remove bootstrapUploadManifest");
  });

  it("propagates a malformed manifest instead of treating it as a first upload", async () => {
    freshRepo();
    writeManifest("{ not json");
    await expect(uploadedCrops(config, repo)).rejects.toThrow(SyntaxError);
    await expect(uploadedCrops({ ...config, bootstrapUploadManifest: true }, repo)).rejects.toThrow("remove bootstrapUploadManifest");
    writeManifest(JSON.stringify({ bank: "another-bank", objectPrefix: prefix, assets: [asset("questions/p/q1-1-1.webp", hash("a"))] }));
    await expect(uploadedCrops(config, repo)).rejects.toThrow("upload manifest is malformed");
    writeManifest(manifest([]));
    await expect(uploadedCrops(config, repo)).rejects.toThrow("upload manifest is malformed");
    writeManifest(manifest([asset("questions/p/q1-1-1.webp", "nothex")]));
    await expect(uploadedCrops(config, repo)).rejects.toThrow("malformed asset");
    writeManifest(manifest([{ ...asset("questions/p/q1-1-1.webp", hash("a")), objectKey: "elsewhere/q1.webp" }]));
    await expect(uploadedCrops(config, repo)).rejects.toThrow("malformed asset");
    writeManifest(manifest([asset("questions/p/q1-1-1.webp", hash("a")), asset("questions/p/q1-1-1.webp", hash("a"))]));
    await expect(uploadedCrops(config, repo)).rejects.toThrow("lists questions/p/q1-1-1.webp twice");
  });

  it("propagates an I/O error other than a missing file", async () => {
    freshRepo();
    mkdirSync(path.join(repo, "data/storage/cbse-test.manifest.json"), { recursive: true }); // a directory: EISDIR
    await expect(uploadedCrops({ ...config, bootstrapUploadManifest: true }, repo)).rejects.toMatchObject({ code: "EISDIR" });
  });
});

describe("crop revisions: a re-cut is served under its .v2.webp key only when that key is free or already holds it", () => {
  const key = "questions/p/q1-1-1.webp";
  const uploaded = (entries: [string, string][]) => new Map(entries);

  it("serves an unchanged uploaded crop under its own key, and refuses an unlisted re-cut", () => {
    const { servedKey } = cropKeyResolver(config, uploaded([[key, hash("a")]]));
    expect(servedKey(key, { sha256: hash("a") })).toBe(key);
    expect(() => servedKey(key, { sha256: hash("b") })).toThrow("re-cut after upload");
  });

  it("serves a pinned re-cut under .v2.webp when the key is free, or already holds the same digest", () => {
    const listed = { ...config, cropRevisions: { [key]: hash("b") } };
    expect(cropKeyResolver(listed, uploaded([[key, hash("a")]])).servedKey(key, { sha256: hash("b") })).toBe(revisedCropKey(key));
    expect(cropKeyResolver(listed, uploaded([[key, hash("a")], [revisedCropKey(key), hash("b")]])).servedKey(key, { sha256: hash("b") })).toBe("questions/p/q1-1-1.v2.webp");
  });

  it("refuses a .v2.webp key that already holds a different digest", () => {
    const listed = { ...config, cropRevisions: { [key]: hash("b") } };
    const resolver = cropKeyResolver(listed, uploaded([[key, hash("a")], [revisedCropKey(key), hash("c")]]));
    expect(() => resolver.servedKey(key, { sha256: hash("b") })).toThrow(`crop revision ${revisedCropKey(key)} is already uploaded as ${hash("c")}`);
  });

  it("refuses a revision whose source drifted from its pin, or that is the uploaded crop itself, and reports unused pins", () => {
    const listed = { ...config, cropRevisions: { [key]: hash("b"), "questions/p/q2-1-1.webp": hash("d") } };
    expect(() => cropKeyResolver(listed, uploaded([[key, hash("a")]])).servedKey(key, { sha256: hash("e") })).toThrow("pinned");
    expect(() => cropKeyResolver(listed, uploaded([[key, hash("b")]])).servedKey(key, { sha256: hash("b") })).toThrow("is the uploaded crop itself");
    const resolver = cropKeyResolver(listed, uploaded([[key, hash("a")]]));
    resolver.servedKey(key, { sha256: hash("b") });
    expect(resolver.unused()).toEqual(["questions/p/q2-1-1.webp"]);
  });
});
