#!/usr/bin/env tsx
// Writes src/data/question-trims/<bank>.json: for each multiple-choice question whose last image ends in a blank
// tail (often with the "© UCLES … / Turn over" page footer), the height to show on screen. Cards and the zoom draw
// only that much; the stored image is never changed. Same rule as the PDF export (src/lib/pdf-trim.ts).
//
// Only byte-identical images are measured, so a trim always describes the image students are served:
//   Free-year crops: downloaded from the public bucket (free.pastpaperprep.com); their own SHA-256 is pinned.
//   Paid crops:      the local copy in the sibling ingestion folder whose SHA-256 equals the one the upload
//                    manifests or logs recorded (data/storage/*.manifest.json, docs/*upload-log*.jsonl).
//   Anything else (no recorded hash, no matching local file) is left untrimmed.
// Each entry also pins the image's pixel size, which must equal src/data/image-sizes; the page re-checks the
// loaded image's size before cropping, so a replaced image shows whole.
//
// Read-only: nothing is uploaded, replaced or deleted. Paths come from generated/asset-manifest (build it with the
// CI release env first), then:  npx tsx scripts/generate-question-trims.mts [--bank <slug>]
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import sharp from "sharp";
import { isPreviewQuestion } from "@/lib/access";
import type { AssetManifestEntry } from "@/lib/asset-manifest";
import type { BankSlug } from "@/lib/banks";
import { freePublicAssetUrl } from "@/lib/free-asset-index";
import { imageSizeLookup, type EncodedImageSizes } from "@/lib/image-sizes";
import { inferredPdfDpiForBank } from "@/lib/pdf-export";
import { planBlankTailTrim } from "@/lib/pdf-trim";
import type { EncodedQuestionTrims } from "@/lib/question-trims";

const repo = resolve(process.cwd());
const siblings = resolve(repo, "..", "..", "..");
const onlyBank = process.argv.includes("--bank") ? process.argv[process.argv.indexOf("--bank") + 1] : null;
const list = (directory: string) => readdir(directory).catch(() => [] as string[]);
const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

/** Sibling folders holding each bank's crops (as in scripts/generate-image-sizes.mts). */
const LOCAL_FOLDERS: Record<string, string[]> = {
  "igcse-biology-0610": ["igcse-biology-0610-topic-practice"],
  "igcse-chemistry-0620": ["igcse-chemistry-0620-topic-practice"],
  "igcse-physics-0625": ["igcse-physics-0625-topic-practice"],
  "igcse-coordinated-sciences-0654": ["igcse-coordinated-sciences-0654-topic-practice"],
  "igcse-economics-0455": ["igcse-economics-0455-topic-practice"],
  "ib-chemistry-hl": ["ib-chemistry-topic-practice"], "ib-chemistry-sl": ["ib-chemistry-topic-practice"],
  "ib-physics-hl": ["ib-physics-topic-practice"], "ib-physics-sl": ["ib-physics-topic-practice"],
  "ib-biology-hl": ["ib-biology-topic-practice"], "ib-biology-sl": ["ib-biology-topic-practice"],
  "a-level-physics-9702": ["cambridge-a-level-physics-9702-topic-practice"],
  "a-level-chemistry-9701": ["cambridge-a-level-chemistry-9701-topic-practice"],
  "a-level-biology-9700": ["cambridge-a-level-biology-9700-topic-practice"],
  "a-level-economics-9708": ["cambridge-a-level-economics-9708-topic-practice"],
  "cbse-12-chemistry": ["cbse-12-chemistry-topic-practice"], "cbse-10-science": ["cbse-10-science-topic-practice"],
  "cbse-12-physics": ["cbse-12-physics-topic-practice"], "cbse-12-biology": ["cbse-12-biology-topic-practice"],
  "cbse-10-maths": ["cbse-10-maths-topic-practice"], "cbse-12-maths": ["cbse-12-maths-topic-practice"],
  "cbse-12-economics": ["cbse-12-economics-topic-practice"], "cbse-12-accountancy": ["cbse-12-accountancy-topic-practice"],
};

/** Every object key's recorded SHA-256 and, where kept, the local file the upload read. */
async function recordedHashes() {
  const byKey = new Map<string, string>();
  const sourceByKey = new Map<string, string>();
  for (const name of await list(join(repo, "data", "storage"))) {
    if (!name.endsWith(".manifest.json")) continue;
    const manifest = JSON.parse(await readFile(join(repo, "data", "storage", name), "utf8")) as { assets?: unknown; objects?: unknown };
    const rows = (Array.isArray(manifest.assets) ? manifest.assets : Array.isArray(manifest.objects) ? manifest.objects : []) as Array<Record<string, unknown>>;
    for (const row of rows) {
      if (typeof row.objectKey !== "string" || typeof row.sha256 !== "string") continue;
      byKey.set(row.objectKey, row.sha256);
      const source = [row.sourcePath, row.localPath].find((value): value is string => typeof value === "string" && value.startsWith("/"));
      if (source) sourceByKey.set(row.objectKey, source);
    }
  }
  for (const name of await list(join(repo, "docs"))) {
    if (!name.endsWith(".jsonl") || !name.includes("upload-log")) continue;
    for (const line of (await readFile(join(repo, "docs", name), "utf8")).split("\n")) {
      if (!line.trim()) continue;
      const row = JSON.parse(line) as { key?: string; sha256?: string; status?: string };
      if (row.key && row.sha256 && row.status !== "failed") byKey.set(row.key, row.sha256);
    }
  }
  return { byKey, sourceByKey };
}

function expectedHash(path: string, byKey: Map<string, string>): string | null {
  const exact = byKey.get(path);
  if (exact) return exact;
  // Repair crops are content-addressed: the file name is the SHA-256 of the bytes.
  return /^([a-f0-9]{64})\.webp$/.exec(basename(path))?.[1] ?? null;
}

async function walk(directory: string, files: string[] = []): Promise<string[]> {
  for (const entry of await readdir(directory, { withFileTypes: true }).catch(() => [])) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const full = join(directory, entry.name);
    if (entry.isDirectory()) await walk(full, files);
    else if (entry.name.endsWith(".webp")) files.push(full);
  }
  return files;
}

async function pool<T>(items: readonly T[], size: number, work: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (next < items.length) await work(items[next++]); }));
}

/** A bank's local crops by SHA-256, hashed once and only when a paid image needs one. */
const localShaCache = new Map<string, Promise<Map<string, string>>>();
function localBySha(bank: string): Promise<Map<string, string>> {
  let index = localShaCache.get(bank);
  if (!index) {
    index = (async () => {
      const files = (await Promise.all((LOCAL_FOLDERS[bank] ?? []).map((folder) => walk(join(siblings, folder))))).flat();
      const bySha = new Map<string, string>();
      await pool(files, 32, async (file) => { bySha.set(sha256(await readFile(file)), file); });
      return bySha;
    })();
    localShaCache.set(bank, index);
  }
  return index;
}

/** The served bytes for one path, proven identical, or null. */
async function servedBytes(bank: BankSlug, questionId: string, path: string, hashes: Awaited<ReturnType<typeof recordedHashes>>): Promise<Buffer | null> {
  const expected = expectedHash(path, hashes.byKey);
  if (isPreviewQuestion(bank, questionId)) {
    const response = await fetch(freePublicAssetUrl(path)).catch(() => null);
    if (!response?.ok) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    return !expected || sha256(bytes) === expected ? bytes : null;
  }
  if (!expected) return null;
  const recorded = hashes.sourceByKey.get(path);
  if (recorded) {
    const bytes = await readFile(recorded).catch(() => null);
    if (bytes && sha256(bytes) === expected) return bytes;
  }
  const local = (await localBySha(bank)).get(expected);
  return local ? readFile(local) : null;
}

const hashes = await recordedHashes();
const indexFiles = await list(join(repo, "public", "bank-index"));
const outputDirectory = join(repo, "src", "data", "question-trims");
await mkdir(outputDirectory, { recursive: true });

for (const bank of Object.keys(LOCAL_FOLDERS) as BankSlug[]) {
  if (onlyBank && bank !== onlyBank) continue;
  const indexName = indexFiles.find((name) => name.startsWith(`${bank}.v1`) && name.endsWith(".json"));
  const manifestName = (await list(join(repo, "generated", "asset-manifest"))).find((name) => name.startsWith(`${bank}.`));
  if (!indexName || !manifestName) { console.log(`${bank}: skipped (no bank index or asset manifest)`); continue; }
  const index = JSON.parse(await readFile(join(repo, "public", "bank-index", indexName), "utf8")) as { questions: Array<{ id: string; multipleChoice?: boolean }> };
  const manifest = JSON.parse(await readFile(join(repo, "generated", "asset-manifest", manifestName), "utf8")) as Record<string, AssetManifestEntry>;
  const sizesFile = await readFile(join(repo, "src", "data", "image-sizes", `${bank}.json`), "utf8").then((text) => JSON.parse(text) as EncodedImageSizes, () => null);
  const sizeOf = imageSizeLookup(sizesFile);
  const pxPerMm = inferredPdfDpiForBank(bank) / 25.4;
  const mcq = index.questions.filter((question) => question.multipleChoice && manifest[question.id]?.questionAssetPaths.length);
  const trims: EncodedQuestionTrims["questions"] = {};
  const counts = { measured: 0, unverified: 0, trimmed: 0, sizeMismatch: 0 };
  await pool(mcq, 12, async (question) => {
    const paths = manifest[question.id].questionAssetPaths;
    // The tail is on the question's last image; earlier pages run on to the next one.
    const last = paths.length - 1;
    const bytes = await servedBytes(bank, question.id, paths[last], hashes);
    if (!bytes) { counts.unverified += 1; return; }
    const { data, info } = await sharp(bytes).flatten({ background: "#ffffff" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const known = sizeOf(paths[last]);
    if (!known || known[0] !== info.width || known[1] !== info.height) { counts.sizeMismatch += 1; return; }
    counts.measured += 1;
    // CBSE pages carry no "© UCLES / Turn over" footer, so a lone last line there is question text (an Assertion-Reason
    // "Reason (R)" line was caught by the 2026-12-11 audit): only blank space is trimmed for those banks.
    const trim = planBlankTailTrim(new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength), info.width, info.height, pxPerMm, { dropFooter: !bank.startsWith("cbse-") });
    if (!trim) return;
    counts.trimmed += 1;
    trims[question.id] = [last, info.width, info.height, trim.keepHeightPx, sha256(bytes).slice(0, 16)];
  });
  const sorted = Object.fromEntries(Object.entries(trims).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  await writeFile(join(outputDirectory, `${bank}.json`), `${JSON.stringify({ questions: sorted })}\n`);
  console.log(`${bank}: ${mcq.length} MCQ, measured ${counts.measured}, trimmed ${counts.trimmed}, unverified ${counts.unverified}, size mismatch ${counts.sizeMismatch}`);
}
