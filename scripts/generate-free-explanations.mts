#!/usr/bin/env tsx
// Prebuild, after generate:free-asset-index: downloads the worked explanations of free-year questions
// from the public free bucket into generated/free-explanations/<bank>.json, so free past-paper pages
// can print them as crawlable HTML (see src/lib/free-explanations.ts). Only questions the free asset
// index lists are fetched, so nothing paid can end up here. Every body is checked with parseExplanation.
// A run that loses more than 2% of explanations fails the build: a CDN outage must not silently
// strip worked answers and drop those pages from the search index.
// With REUSE_FREE_EXPLANATIONS=1 (CI only, whose build is thrown away), explanations already in the output folder are
// kept and only missing ones are downloaded. Production never sets it, so it always serves the current files.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { isPreviewQuestion } from "@/lib/access";
import { getAvailableBanks } from "@/lib/banks";
import { parseExplanation, type Explanation } from "@/lib/explanation-format";
import { freeAssetIndexPath, isFreePublicAssetUrl, type FreeAssetIndex } from "@/lib/free-asset-index";

const OUT = join(process.cwd(), "generated", "free-explanations");
// Across all banks together. Don't raise it: at 128, a CI build on 2026-12-27 lost 39% of the files.
const CONCURRENCY = 32;
const MAX_LOSS = 0.02;

async function fetchOne(url: string, bank: string, questionId: string): Promise<Explanation | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (response.status === 404) return null;
      if (response.ok) return parseExplanation(await response.json(), bank, questionId);
    } catch { /* retry */ }
    await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
  }
  return null;
}

/** The bank's explanations left by an earlier run, each re-checked like a download; empty unless reuse is on. */
async function savedExplanations(bank: string): Promise<Map<string, Explanation>> {
  const saved = new Map<string, Explanation>();
  if (process.env.REUSE_FREE_EXPLANATIONS !== "1") return saved;
  const raw = await readFile(join(OUT, `${bank}.json`), "utf8").then((text) => JSON.parse(text) as Record<string, unknown>, () => ({}));
  for (const [questionId, value] of Object.entries(raw)) {
    const explanation = parseExplanation(value, bank, questionId);
    if (explanation) saved.set(questionId, explanation);
  }
  return saved;
}

const reuse = new Map(await Promise.all(getAvailableBanks().map(async (bank) => [bank.slug, await savedExplanations(bank.slug)] as const)));
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

let wanted = 0, got = 0;
const started = Date.now();
const banks = await Promise.all(getAvailableBanks().map(async (bank) => {
  const index = JSON.parse(await readFile(join(process.cwd(), "public", freeAssetIndexPath(bank.slug)), "utf8")) as FreeAssetIndex;
  const jobs = Object.entries(index.questions)
    .filter(([questionId, entry]) => isPreviewQuestion(bank.slug, questionId) && isFreePublicAssetUrl(entry.explanation?.urls[0]))
    .map(([questionId, entry]) => ({ bank: bank.slug, questionId, url: entry.explanation!.urls[0] }));
  const saved = reuse.get(bank.slug)!;
  // Only questions the index lists today: a saved explanation of anything else is dropped.
  const results = new Map(jobs.flatMap(({ questionId }) => (saved.has(questionId) ? [[questionId, saved.get(questionId)!] as const] : [])));
  return { slug: bank.slug, jobs, results };
}));
const queue = banks.flatMap(({ jobs, results }) => jobs.filter((job) => !results.has(job.questionId)).map((job) => ({ ...job, results })));
let next = 0;
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
  while (next < queue.length) {
    const job = queue[next++];
    const explanation = await fetchOne(job.url, job.bank, job.questionId);
    if (explanation) job.results.set(job.questionId, explanation);
  }
}));
for (const { slug, jobs, results } of banks) {
  wanted += jobs.length;
  got += results.size;
  // In index order, so the file doesn't depend on which download finished first.
  const ordered = Object.fromEntries(jobs.flatMap(({ questionId }) => results.has(questionId) ? [[questionId, results.get(questionId)!]] : []));
  await writeFile(join(OUT, `${slug}.json`), JSON.stringify(ordered));
  console.log(`${slug}: ${results.size}/${jobs.length} free explanations`);
}
console.log(`free explanations: ${got}/${wanted} (${queue.length} to download) in ${((Date.now() - started) / 1000).toFixed(1)}s`);
if (wanted && (wanted - got) / wanted > MAX_LOSS) throw new Error(`Only ${got} of ${wanted} free explanations downloaded; refusing to build pages without them`);
